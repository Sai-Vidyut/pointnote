import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Word } from "../types.ts";

const run = promisify(execFile);
const TIMEOUT_MS = 5 * 60 * 1000;

export interface WhisperOptions {
  whisperPath: string;
  modelPath: string;
  signal: AbortSignal;
}

/** Runs whisper.cpp on one WAV file. The audio is deleted whether or not it succeeds. */
export async function transcribe(wav: Buffer, { whisperPath, modelPath, signal }: WhisperOptions): Promise<Word[]> {
  const directory = await mkdtemp(join(tmpdir(), "pointnote-"));
  try {
    const input = join(directory, "audio.wav");
    const output = join(directory, "words");
    await writeFile(input, wav, { mode: 0o600 });
    // One word per segment gives a time for every word. No shell is involved.
    const args = ["-m", modelPath, "-f", input, "-of", output, "-oj", "-ml", "1", "-sow", "-sns", "-np", "-l", "en"];
    await run(whisperPath, args, { timeout: TIMEOUT_MS, signal });
    return parseWords(JSON.parse(await readFile(`${output}.json`, "utf8")));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

interface WhisperOutput {
  transcription: { text: string; offsets: { from: number; to: number } }[];
}

export function parseWords(output: WhisperOutput): Word[] {
  return output.transcription
    .map(({ text, offsets }) => ({ text: text.trim(), startMs: offsets.from, endMs: offsets.to }))
    .filter(({ text }) => text !== "" && !/^\[.*\]$/.test(text)); // drops markers such as [BLANK_AUDIO]
}
