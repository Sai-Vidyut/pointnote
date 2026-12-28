import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rename, rm } from "node:fs/promises";
import { dirname } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const SOURCE = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main";

/** English models, most accurate first. Checksums are from whisper.cpp's models/README.md. */
export const MODELS = {
  "small.en": { url: `${SOURCE}/ggml-small.en.bin`, sha1: "db8a495a91d927739e50b3fc1cc4c6b8f6c2d022", size: "466 MB" },
  "base.en": { url: `${SOURCE}/ggml-base.en.bin`, sha1: "137c40403d78fd54d454da0f9bd998f78703390c", size: "142 MB" },
};
export type ModelName = keyof typeof MODELS;

/** Moves the file into place only after its checksum matches, so a broken download is never used. */
export async function downloadModel(source: { url: string; sha1: string }, path: string): Promise<void> {
  const response = await fetch(source.url);
  if (!response.ok || !response.body) throw new Error(`Model download failed (HTTP ${response.status}).`);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const partial = `${path}.part`;
  const hash = createHash("sha1");
  try {
    await pipeline(
      Readable.from(response.body),
      async function* (chunks: AsyncIterable<Buffer>) {
        for await (const chunk of chunks) {
          hash.update(chunk);
          yield chunk;
        }
      },
      createWriteStream(partial),
    );
    if (hash.digest("hex") !== source.sha1) throw new Error("Model checksum does not match. Nothing was installed.");
    await rename(partial, path);
  } finally {
    await rm(partial, { force: true });
  }
}
