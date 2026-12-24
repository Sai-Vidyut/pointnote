#!/usr/bin/env node
// Stands in for whisper-cli: every clip it is given "says" beep.
import { readFileSync, writeFileSync } from "node:fs";

const { argv } = process;
argv.forEach((arg, i) => {
  if (arg !== "-f") return;
  const path = argv[i + 1];
  if (readFileSync(path).toString("latin1", 0, 4) !== "RIFF") throw new Error("expected WAV");
  if (process.env.FAKE_WHISPER_FAILS) throw new Error("asked to fail");
  writeFileSync(`${path}.json`, JSON.stringify({ transcription: [{ text: " beep" }] }));
});
