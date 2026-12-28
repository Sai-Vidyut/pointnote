import { createHash } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { type Server, createServer, request as httpRequest } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { splitSpeech } from "../src/server/speech.ts";
import { createPointnoteServer } from "../src/server/http.ts";
import { downloadModel } from "../src/server/model.ts";
import { readText, transcribe } from "../src/server/whisper.ts";
import type { Remark } from "../src/types.ts";

const TOKEN = "t".repeat(43);
const WAV = Buffer.from("RIFF----WAVE");
const good = { authorization: `Bearer ${TOKEN}`, "content-type": "audio/wav", origin: "http://localhost:3000" };

let server: Server;
let work: (wav: Buffer) => Promise<Remark[]>;

const listen = (s: Server) =>
  new Promise<string>((resolve) =>
    s.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)));

/** fetch() refuses to set Host and Origin, so tests use a plain request. */
function post(url: string, headers: Record<string, string>, body = WAV, path = "/transcribe") {
  return new Promise<{ status: number; body: string; cors?: string }>((resolve, reject) => {
    const req = httpRequest(url + path, { method: "POST", headers }, (res) => {
      let text = "";
      res.on("data", (d) => (text += d));
      res.on("end", () => resolve({ status: res.statusCode!, body: text, cors: res.headers["access-control-allow-origin"] }));
    });
    req.on("error", reject);
    req.end(body);
  });
}

let url: string;
test.beforeEach(async () => {
  work = async () => [{ text: "hi", startMs: 0, endMs: 100 }];
  server = createPointnoteServer({ token: TOKEN, script: "", transcribe: (wav) => work(wav), saveSession: async () => [] });
  url = await listen(server);
});
test.afterEach(() => server.close());

test("accepts a local page that has the token", async () => {
  const response = await post(url, good);
  expect(response).toMatchObject({ status: 200, cors: "http://localhost:3000" });
  expect(JSON.parse(response.body).remarks).toHaveLength(1);
});

for (const [name, headers, status] of [
  ["no token", { ...good, authorization: "" }, 401],
  ["a wrong token", { ...good, authorization: `Bearer ${"x".repeat(43)}` }, 401],
  ["another website", { ...good, origin: "https://evil.example" }, 403],
  ["a lookalike origin", { ...good, origin: "http://localhost.evil.example" }, 403],
  ["a sandboxed page", { ...good, origin: "null" }, 403],
  ["a rebound domain", { ...good, host: "evil.example" }, 403],
  ["the wrong content type", { ...good, "content-type": "text/plain" }, 415],
] as const) {
  test(`refuses ${name}`, async () => {
    work = () => Promise.reject(new Error("must not run"));
    expect((await post(url, headers)).status).toBe(status);
  });
}

test("refuses files that are not WAV or are too large", async () => {
  expect((await post(url, good, Buffer.from("nope"))).status).toBe(400);
  expect((await post(url, { ...good, "content-length": String(21 * 1024 * 1024) }, Buffer.alloc(0)).catch(() => ({ status: 413 }))).status).toBe(413);
});

test("accepts only well-formed sessions, from a page with the token", async () => {
  const json = { ...good, "content-type": "application/json" };
  const send = async (session: unknown, headers: Record<string, string> = json) =>
    (await post(url, headers, Buffer.from(JSON.stringify(session)), "/sessions")).status;
  const remark = { text: "Hi", startMs: 0, endMs: 1 };
  expect(await send({ events: [], remarks: [remark] })).toBe(200);
  expect(await send({ events: [], remarks: [{ ...remark, text: "x".repeat(5001) }] })).toBe(400);
  expect(await send({ events: [{ type: "click" }], remarks: [] })).toBe(400);
  expect((await post(url, json, Buffer.from("{"), "/sessions")).status).toBe(400);
  expect(await send({ events: [], remarks: [] }, { ...json, authorization: "" })).toBe(401);
  expect(await send({ events: [], remarks: [] }, { ...json, origin: "https://evil.example" })).toBe(403);
});

test("runs one transcription at a time and recovers after a failure without leaking details", async () => {
  let fail!: (error: Error) => void;
  const running = new Promise<void>((entered) => {
    work = () => new Promise((_, reject) => { fail = reject; entered(); });
  });
  const first = post(url, good);
  await running;
  expect((await post(url, good)).status).toBe(429);
  fail(new Error("/Users/me/private/path"));
  const failed = await first;
  expect(failed.status).toBe(500);
  expect(failed.body).not.toContain("private");
  work = async () => [];
  expect((await post(url, good)).status).toBe(200);
});

/** Builds a recording from [milliseconds, loudness] parts, on top of steady background noise. */
function recording(parts: [ms: number, level: number][], noise = 30): Buffer {
  const samples = parts.flatMap(([ms, level]) =>
    Array.from({ length: ms * 16 }, (_, i) => level * Math.sin(i / 6) + noise * Math.sin(i * 1.7)));
  const wav = Buffer.alloc(44 + samples.length * 2);
  wav.write("RIFF", 0, "latin1");
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36, "latin1");
  samples.forEach((sample, i) => wav.writeInt16LE(Math.round(sample), 44 + i * 2));
  return wav;
}
const times = (wav: Buffer) => splitSpeech(wav).map(({ startMs, endMs }) => [startMs, endMs]);

test("cuts speech at pauses, but not between words", () => {
  const wav = recording([[1000, 0], [600, 5000], [300, 0], [500, 5000], [1500, 0], [800, 3000], [500, 0]]);
  expect(times(wav)).toEqual([[1000, 2400], [3900, 4700]]);
});

test("copes with quiet speech, background noise, mouse clicks and no pauses at all", () => {
  expect(times(recording([[1000, 0], [600, 400], [1000, 0]]))).toEqual([[1000, 1600]]);
  expect(times(recording([[1000, 0], [600, 6000], [1000, 0]], 400))).toEqual([[1000, 1600]]);
  expect(times(recording([[1000, 0], [40, 8000], [1000, 0]]))).toEqual([]);
  expect(times(recording([[3000, 0]]))).toEqual([]);
  expect(times(recording([[3000, 5000]]))).toEqual([[0, 3000]]);
});

test("refuses audio in another format", () => {
  const wav = recording([[1000, 5000]]);
  wav.writeUInt32LE(48000, 24);
  expect(() => splitSpeech(wav)).toThrow("16 kHz");
  expect(() => splitSpeech(Buffer.from("RIFF"))).toThrow("16 kHz");
});

test("deletes the audio even when whisper.cpp fails", async () => {
  const leftovers = () => readdirSync(tmpdir()).filter((name) => name.startsWith("pointnote-"));
  const before = leftovers();
  const whisperPath = fileURLToPath(new URL("fake-whisper.mjs", import.meta.url));
  const options = { whisperPath, modelPath: "", signal: new AbortController().signal };
  const wav = recording([[500, 0], [600, 5000], [1000, 0], [600, 5000]]);
  expect(await transcribe(wav, options)).toHaveLength(2);
  process.env.FAKE_WHISPER_FAILS = "1";
  try {
    await expect(transcribe(wav, options)).rejects.toThrow("asked to fail");
  } finally {
    delete process.env.FAKE_WHISPER_FAILS;
  }
  expect(leftovers()).toEqual(before);
});

test("joins text and drops non-speech markers", () => {
  expect(readText({ transcription: [{ text: " [BLANK_AUDIO]" }, { text: " Fix this." }, { text: " And that." }] })).toBe("Fix this. And that.");
});

test("installs a model only when its checksum matches", async ({}, info) => {
  const files = createServer((_, response) => response.end("model"));
  const source = await listen(files);
  const sha1 = createHash("sha1").update("model").digest("hex");
  const path = info.outputPath("models/model.bin");
  await expect(downloadModel({ url: source, sha1: "0" }, path)).rejects.toThrow("checksum");
  expect([existsSync(path), existsSync(`${path}.part`)]).toEqual([false, false]);
  await downloadModel({ url: source, sha1 }, path);
  expect(existsSync(path)).toBe(true);
  files.close();
});
