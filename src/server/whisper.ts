import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Remark } from "../types.ts";
import { splitSpeech } from "./speech.ts";

const run = promisify(execFile);
const TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Makes whisper.cpp expect web development words. Written as sentences because it copies the
 * style of its prompt: a bare list of words makes it drop full stops.
 */
const VOCABULARY =
  "I am reviewing a web app. The navbar and sidebar use flexbox, and the cards use a grid. " +
  "The dropdown has the wrong z-index. The modal needs less margin and more padding. " +
  "That checkbox, its label and the tooltip look misaligned. The API request is async.";

export interface WhisperOptions {
  whisperPath: string;
  modelPath: string;
  signal: AbortSignal;
}

/** Transcribes each spoken remark separately. The audio is deleted whether or not it succeeds. */
export async function transcribe(wav: Buffer, { whisperPath, modelPath, signal }: WhisperOptions): Promise<Remark[]> {
  const clips = splitSpeech(wav);
  if (clips.length === 0) return [];
  const directory = await mkdtemp(join(tmpdir(), "pointnote-"));
  try {
    const paths = clips.map((_, i) => join(directory, `${i}.wav`));
    await Promise.all(clips.map((clip, i) => writeFile(paths[i]!, clip.wav, { mode: 0o600 })));
    // One run for all clips, so the model is loaded once. No shell is involved.
    const inputs = paths.flatMap((path) => ["-f", path]);
    const args = ["-m", modelPath, ...inputs, "-oj", "-sns", "-np", "-l", "en", "--prompt", VOCABULARY];
    await run(whisperPath, args, { timeout: TIMEOUT_MS, signal });

    const remarks = await Promise.all(
      clips.map(async ({ startMs, endMs }, i) => ({
        text: readText(JSON.parse(await readFile(`${paths[i]}.json`, "utf8"))),
        startMs,
        endMs,
      })),
    );
    return remarks.filter(({ text }) => text !== "");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

interface WhisperOutput {
  transcription: { text: string }[];
}

export function readText(output: WhisperOutput): string {
  return output.transcription
    .map(({ text }) => text.trim())
    .filter((text) => !/^\[.*\]$/.test(text)) // drops markers such as [BLANK_AUDIO]
    .join(" ")
    .trim();
}
