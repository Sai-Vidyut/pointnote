import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

const HOME = process.env.POINTNOTE_HOME ?? join(homedir(), ".pointnote");

export const config = {
  port: Number(process.env.POINTNOTE_PORT ?? 4747),
  whisperPath: process.env.POINTNOTE_WHISPER ?? "whisper-cli",
  modelPath: process.env.POINTNOTE_MODEL ?? join(HOME, "models", "ggml-base.en.bin"),
  tokenPath: join(HOME, "token"),
};

/** Kept between runs so the script tag in your app keeps working. Readable only by you. */
export async function loadToken(path: string): Promise<string> {
  try {
    const token = (await readFile(path, "utf8")).trim();
    if (token.length >= 32) return token;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const token = randomBytes(32).toString("base64url");
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, token, { mode: 0o600 });
  return token;
}
