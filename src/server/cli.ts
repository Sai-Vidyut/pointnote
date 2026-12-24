import { execFile } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { config, loadToken } from "./config.ts";
import { createPointnoteServer } from "./http.ts";
import { BASE_EN, downloadModel } from "./model.ts";
import { transcribe } from "./whisper.ts";

const exists = (path: string) => access(path).then(() => true, () => false);

async function setup(): Promise<void> {
  if (await exists(config.modelPath)) {
    console.log(`Speech model already installed: ${config.modelPath}`);
  } else {
    console.log("Downloading the speech model (142 MB)...");
    await downloadModel(BASE_EN, config.modelPath);
    console.log(`Installed: ${config.modelPath}`);
  }
  await checkWhisper();
  console.log("Ready.");
}

/** Transcribes one file from the terminal, to try out a model or a recording. */
async function transcribeFile(path: string): Promise<void> {
  const remarks = await transcribe(await readFile(path), { ...config, signal: new AbortController().signal });
  for (const { startMs, endMs, text } of remarks) {
    console.log(`${(startMs / 1000).toFixed(1)}s to ${(endMs / 1000).toFixed(1)}s  ${text}`);
  }
  if (remarks.length === 0) console.log("No speech heard.");
}

async function checkWhisper(): Promise<void> {
  try {
    await promisify(execFile)(config.whisperPath, ["--help"]);
  } catch {
    throw new Error(
      `Could not run "${config.whisperPath}". Install whisper.cpp (on a Mac: brew install whisper-cpp), ` +
        "or set POINTNOTE_WHISPER to the full path of whisper-cli.",
    );
  }
}

async function serve(withDemo: boolean): Promise<void> {
  await checkWhisper();
  if (!(await exists(config.modelPath))) throw new Error("The speech model is missing. Run: npm run setup");

  const read = (path: string) => readFile(new URL(`../../${path}`, import.meta.url), "utf8");
  const token = await loadToken(config.tokenPath);
  const shutdown = new AbortController();
  const server = createPointnoteServer({
    token,
    script: await read("dist/pointnote.js"),
    demo: withDemo ? await read("demo/index.html") : undefined,
    transcribe: (wav) => transcribe(wav, { ...config, signal: shutdown.signal }),
  });
  server.on("error", (error: NodeJS.ErrnoException) => {
    fail(error.code === "EADDRINUSE" ? new Error(`Port ${config.port} is in use. Set POINTNOTE_PORT.`) : error);
  });
  server.listen(config.port, "127.0.0.1", () => {
    const url = `http://127.0.0.1:${config.port}`;
    if (withDemo) console.log(`Demo: ${url}`);
    else console.log(`Add this to your app, in development only:\n\n<script src="${url}/pointnote.js" data-token="${token}"></script>\n`);
  });

  // Stopping whisper.cpp first lets the temporary audio be deleted before exit.
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      shutdown.abort();
      server.close();
      server.closeIdleConnections();
    });
  }
}

function fail(error: unknown): void {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

const [command, path] = process.argv.slice(2);
if (command === "setup") setup().catch(fail);
else if (command === "transcribe" && path) transcribeFile(path).catch(fail);
else if (command === undefined || command === "--demo") serve(command === "--demo").catch(fail);
else fail(`Unknown command "${command}". Use: setup, transcribe <file.wav>, --demo, or nothing.`);
