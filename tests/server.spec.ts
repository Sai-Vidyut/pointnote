import { createHash } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { type Server, createServer, request as httpRequest } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { createPointnoteServer } from "../src/server/http.ts";
import { downloadModel } from "../src/server/model.ts";
import { parseWords, transcribe } from "../src/server/whisper.ts";
import type { Word } from "../src/types.ts";

const TOKEN = "t".repeat(43);
const WAV = Buffer.from("RIFF----WAVE");
const good = { authorization: `Bearer ${TOKEN}`, "content-type": "audio/wav", origin: "http://localhost:3000" };

let server: Server;
let work: (wav: Buffer) => Promise<Word[]>;

const listen = (s: Server) =>
  new Promise<string>((resolve) =>
    s.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)));

/** fetch() refuses to set Host and Origin, so tests use a plain request. */
function post(url: string, headers: Record<string, string>, body = WAV) {
  return new Promise<{ status: number; body: string; cors?: string }>((resolve, reject) => {
    const req = httpRequest(`${url}/transcribe`, { method: "POST", headers }, (res) => {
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
  server = createPointnoteServer({ token: TOKEN, script: "", transcribe: (wav) => work(wav) });
  url = await listen(server);
});
test.afterEach(() => server.close());

test("accepts a local page that has the token", async () => {
  const response = await post(url, good);
  expect(response).toMatchObject({ status: 200, cors: "http://localhost:3000" });
  expect(JSON.parse(response.body).words).toHaveLength(1);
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

test("deletes the audio even when whisper.cpp fails", async () => {
  const leftovers = () => readdirSync(tmpdir()).filter((name) => name.startsWith("pointnote-"));
  const before = leftovers();
  const whisperPath = fileURLToPath(new URL("fake-whisper.mjs", import.meta.url));
  await expect(transcribe(Buffer.from("broken"), { whisperPath, modelPath: "", signal: new AbortController().signal })).rejects.toThrow();
  expect(leftovers()).toEqual(before);
});

test("reads word times and drops non-speech markers", () => {
  const segment = (text: string, from: number, to: number) => ({ text, offsets: { from, to } });
  expect(parseWords({ transcription: [segment("", 0, 0), segment(" [BLANK_AUDIO]", 0, 90), segment(" button,", 90, 400)] }))
    .toEqual([{ text: "button,", startMs: 90, endMs: 400 }]);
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
