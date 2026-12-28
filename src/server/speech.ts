/** The format the browser script sends. */
const SAMPLE_RATE = 16_000;
const HEADER_BYTES = 44;
const FRAME_MS = 20;
const FRAME_SAMPLES = (SAMPLE_RATE * FRAME_MS) / 1000;

/** A silence this long separates two remarks. */
const PAUSE_MS = 700;
/** Shorter sounds are mouse clicks and bumps. */
const MIN_SPEECH_MS = 160;
/** Kept around each clip so quiet first and last sounds are not cut off. */
const PADDING_MS = 200;
/** Loudness below this (of 32767) is never speech. */
const SILENCE = 100;

export interface SpeechClip {
  startMs: number;
  endMs: number;
  wav: Buffer;
}

/** Cuts a recording at its pauses. Times come from the audio itself, not from whisper.cpp's estimates. */
export function splitSpeech(wav: Buffer): SpeechClip[] {
  const isExpected =
    wav.length >= HEADER_BYTES &&
    wav.toString("latin1", 36, 40) === "data" &&
    wav.readUInt16LE(22) === 1 &&
    wav.readUInt32LE(24) === SAMPLE_RATE &&
    wav.readUInt16LE(34) === 16;
  if (!isExpected) throw new Error("Expected a plain 16 kHz mono 16-bit WAV file.");
  const samples = wav.subarray(HEADER_BYTES);
  const levels = frameLevels(samples);
  const limit = speechLevel(levels);

  const runs: { first: number; last: number; loud: number }[] = [];
  levels.forEach((level, i) => {
    if (level < limit) return;
    const run = runs.at(-1);
    if (run && (i - run.last) * FRAME_MS <= PAUSE_MS) {
      run.last = i;
      run.loud++;
    } else runs.push({ first: i, last: i, loud: 1 });
  });

  return runs
    .filter(({ loud }) => loud * FRAME_MS >= MIN_SPEECH_MS)
    .map(({ first, last }) => {
      const startMs = first * FRAME_MS;
      const endMs = (last + 1) * FRAME_MS;
      const from = Math.max(0, startMs - PADDING_MS) * (SAMPLE_RATE / 1000) * 2;
      const to = (endMs + PADDING_MS) * (SAMPLE_RATE / 1000) * 2;
      return { startMs, endMs, wav: withHeader(wav, samples.subarray(from, to)) };
    });
}

/** Average loudness (RMS) of each 20 ms of audio. */
function frameLevels(samples: Buffer): number[] {
  const levels: number[] = [];
  const total = Math.floor(samples.length / 2);
  for (let start = 0; start < total; start += FRAME_SAMPLES) {
    const end = Math.min(start + FRAME_SAMPLES, total);
    let sum = 0;
    for (let i = start; i < end; i++) sum += samples.readInt16LE(i * 2) ** 2;
    levels.push(Math.sqrt(sum / (end - start)));
  }
  return levels;
}

/**
 * Set above the room's background noise, but never above a fraction of the loudest speech.
 * In a noisy room this errs towards too few cuts, which loses timing but no words.
 */
function speechLevel(levels: number[]): number {
  const sorted = [...levels].sort((a, b) => a - b);
  const at = (share: number) => sorted[Math.floor(share * (sorted.length - 1))] ?? 0;
  return Math.max(SILENCE, Math.min(at(0.2) * 3, at(0.95) * 0.15));
}

function withHeader(source: Buffer, samples: Buffer): Buffer {
  const header = Buffer.from(source.subarray(0, HEADER_BYTES));
  header.writeUInt32LE(36 + samples.length, 4);
  header.writeUInt32LE(samples.length, 40);
  return Buffer.concat([header, samples]);
}
