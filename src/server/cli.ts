#!/usr/bin/env node
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { config, exists, findModel, loadToken, modelPath } from "./config.ts";
import { createPointnoteServer } from "./http.ts";
import { matchRemarks } from "./match.ts";
import { createMcpServer } from "./mcp.ts";
import { MODELS, type ModelName, downloadModel } from "./model.ts";
import { TaskStore } from "./store.ts";
import { transcribe } from "./whisper.ts";

const HELP = `Usage: pointnote [command]

  (none)               Start the local server and print the script tag for your app
  demo                 Start it with a demo page
  setup [small.en]     Download the speech model (small.en is larger and more accurate)
  mcp                  Serve your tasks to Claude Code (Claude Code runs this itself)
  transcribe <file>    Print what is said in a 16 kHz mono WAV file`;

async function setup(name = "base.en"): Promise<void> {
  if (!Object.hasOwn(MODELS, name)) throw new Error(`Unknown model "${name}". Use: ${Object.keys(MODELS).join(", ")}`);
  const model = name as ModelName;
  await checkWhisper();
  if (!(await exists(modelPath(model)))) {
    console.log(`Downloading the ${model} speech model (${MODELS[model].size})...`);
    await downloadModel(MODELS[model], modelPath(model));
  }
  console.log(`Ready, with the ${model} speech model.`);
}

async function transcribeFile(path: string): Promise<void> {
  const options = { whisperPath: config.whisperPath, modelPath: await findModel(), signal: new AbortController().signal };
  const remarks = await transcribe(await readFile(path), options);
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
  const model = await findModel();
  // Paths are relative to dist/cli.js, where this file ends up.
  const read = (path: string) => readFile(new URL(path, import.meta.url), "utf8");
  const token = await loadToken(config.tokenPath);
  const store = new TaskStore(config.tasksPath);
  const shutdown = new AbortController();
  const server = createPointnoteServer({
    token,
    script: await read("pointnote.js"),
    demo: withDemo ? await read("../demo/index.html") : undefined,
    transcribe: (wav) => transcribe(wav, { whisperPath: config.whisperPath, modelPath: model, signal: shutdown.signal }),
    saveSession: (session, origin) =>
      store.add(matchRemarks(session).map(({ path, ...match }) => ({ ...match, page: origin + path }))),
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

const [command, argument] = process.argv.slice(2);
switch (command) {
  case undefined:
  case "demo":
    serve(command === "demo").catch(fail);
    break;
  case "setup":
    setup(argument).catch(fail);
    break;
  case "mcp":
    // Standard output carries the protocol, so nothing else may be printed there.
    void serveStdio(() => createMcpServer(new TaskStore(config.tasksPath)));
    break;
  case "transcribe":
    if (argument) transcribeFile(argument).catch(fail);
    else fail(HELP);
    break;
  case "help":
  case "--help":
    console.log(HELP);
    break;
  default:
    fail(HELP);
}
