/** whisper.cpp expects 16 kHz mono. */
const SAMPLE_RATE = 16_000;

export interface AudioCapture {
  /** Stops the microphone and returns the recording as a WAV file. */
  stop(): Promise<Blob>;
}

/** Resolves once audio is being captured, so the caller can start its own clock at that moment. */
export async function captureAudio(onInterrupted: () => void): Promise<AudioCapture> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
  const release = () => stream.getTracks().forEach((track) => track.stop());
  try {
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.addEventListener("dataavailable", (event) => chunks.push(event.data));
    // The microphone was unplugged or permission was withdrawn.
    stream.getAudioTracks()[0]?.addEventListener("ended", onInterrupted);

    const started = once(recorder, "start");
    recorder.start();
    await started;

    return {
      async stop() {
        // An interrupted recorder has already stopped and delivered its data.
        if (recorder.state !== "inactive") {
          const stopped = once(recorder, "stop");
          recorder.stop();
          await stopped;
        }
        release();
        return toWav(new Blob(chunks, { type: recorder.mimeType }));
      },
    };
  } catch (error) {
    release();
    throw error;
  }
}

function once(target: EventTarget, type: string): Promise<void> {
  return new Promise((resolve) => target.addEventListener(type, () => resolve(), { once: true }));
}

/** The browser decodes and resamples, so nobody has to install ffmpeg. */
async function toWav(recording: Blob): Promise<Blob> {
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const audio = await context.decodeAudioData(await recording.arrayBuffer());
  return encodeWav(audio.getChannelData(0));
}

function encodeWav(samples: Float32Array): Blob {
  const header = new DataView(new ArrayBuffer(44));
  const ascii = (offset: number, text: string) =>
    [...text].forEach((char, i) => header.setUint8(offset + i, char.charCodeAt(0)));
  const bytes = samples.length * 2;
  ascii(0, "RIFF");
  header.setUint32(4, 36 + bytes, true);
  ascii(8, "WAVEfmt ");
  header.setUint32(16, 16, true); // format block size
  header.setUint16(20, 1, true); // PCM
  header.setUint16(22, 1, true); // mono
  header.setUint32(24, SAMPLE_RATE, true);
  header.setUint32(28, SAMPLE_RATE * 2, true); // bytes per second
  header.setUint16(32, 2, true); // bytes per sample
  header.setUint16(34, 16, true); // bits per sample
  ascii(36, "data");
  header.setUint32(40, bytes, true);

  const body = new DataView(new ArrayBuffer(bytes));
  samples.forEach((sample, i) => body.setInt16(i * 2, Math.max(-1, Math.min(1, sample)) * 0x7fff, true));
  return new Blob([header, body], { type: "audio/wav" });
}
