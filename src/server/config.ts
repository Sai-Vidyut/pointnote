import { randomBytes } from "node:crypto";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { MODELS, type ModelName } from "./model.ts";

const HOME = process.env.POINTNOTE_HOME ?? join(homedir(), ".pointnote");

export const config = {
  port: Number(process.env.POINTNOTE_PORT ?? 4747),
  whisperPath: process.env.POINTNOTE_WHISPER ?? "whisper-cli",
  tokenPath: join(HOME, "token"),
  tasksPath: join(HOME, "tasks"),
};

export const exists = (path: string) => access(path).then(() => true, () => false);

export const modelPath = (name: ModelName) => join(HOME, "models", `ggml-${name}.bin`);

/** The model you chose, or else the most accurate one installed. */
export async function findModel(): Promise<string> {
  const chosen = process.env.POINTNOTE_MODEL;
  const candidates = chosen ? [chosen] : (Object.keys(MODELS) as ModelName[]).map(modelPath);
  for (const path of candidates) if (await exists(path)) return path;
  throw new Error(chosen ? `No speech model at ${chosen}.` : "The speech model is missing. Run: pointnote setup");
}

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
