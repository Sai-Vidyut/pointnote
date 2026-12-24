#!/usr/bin/env node
// Stands in for whisper-cli: reports the word "beep" wherever the audio gets loud.
import { readFileSync, writeFileSync } from "node:fs";

const arg = (name) => process.argv[process.argv.indexOf(name) + 1];
if (!process.argv.includes("--help")) {
  const wav = readFileSync(arg("-f"));
  if (wav.readUInt16LE(22) !== 1 || wav.readUInt32LE(24) !== 16000) throw new Error("expected 16 kHz mono");
  const transcription = [];
  let quietUntil = 0;
  for (let i = 0; 44 + i * 2 + 1 < wav.length; i++) {
    const ms = i / 16;
    if (Math.abs(wav.readInt16LE(44 + i * 2)) < 3000) continue;
    if (ms >= quietUntil) transcription.push({ text: " beep", offsets: { from: Math.round(ms), to: Math.round(ms) + 100 } });
    quietUntil = ms + 100;
  }
  writeFileSync(`${arg("-of")}.json`, JSON.stringify({ transcription }));
}
