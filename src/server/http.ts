import { timingSafeEqual } from "node:crypto";
import { type IncomingMessage, type Server, type ServerResponse, createServer } from "node:http";
import type { Remark, Task } from "../types.ts";
import { type SessionInput, sessionSchema } from "./session.ts";

/** A little over ten minutes of 16 kHz mono WAV. */
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const MAX_SESSION_BYTES = 5 * 1024 * 1024;
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

export interface ServerOptions {
  token: string;
  /** The built browser script. */
  script: string;
  /** Demo page to serve at "/", if any. */
  demo?: string;
  transcribe: (wav: Buffer) => Promise<Remark[]>;
  /** Turns a session from the page at `origin` into stored tasks. */
  saveSession: (session: SessionInput, origin: string) => Promise<Task[]>;
}

/** An error whose message is safe to show in the browser. */
class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function createPointnoteServer({ token, script, demo, transcribe, saveSession }: ServerOptions): Server {
  let busy = false;

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    // Blocks DNS rebinding, where another site's domain is pointed at this machine.
    if (!isLoopback(`http://${request.headers.host}`)) throw new HttpError(403, "Unknown host.");
    const { origin } = request.headers;
    if (origin !== undefined) {
      if (!isLoopback(origin)) throw new HttpError(403, "Only pages on this computer can use Pointnote.");
      response.setHeader("access-control-allow-origin", origin);
      response.setHeader("vary", "origin");
    }

    const route = `${request.method} ${request.url?.split("?")[0]}`;
    if (route === "OPTIONS /transcribe" || route === "OPTIONS /sessions") {
      response.setHeader("access-control-allow-methods", "POST");
      response.setHeader("access-control-allow-headers", "authorization, content-type");
      response.writeHead(204).end();
    } else if (route === "GET /pointnote.js") {
      send(response, 200, "text/javascript", script);
    } else if (route === "GET /" && demo) {
      send(response, 200, "text/html", demo.replace("__POINTNOTE_TOKEN__", token));
    } else if (route === "POST /transcribe") {
      authorize(request, "audio/wav");
      if (busy) throw new HttpError(429, "Another recording is still being transcribed.");
      busy = true;
      try {
        const wav = await readBody(request, MAX_AUDIO_BYTES);
        if (wav.toString("latin1", 0, 4) !== "RIFF") throw new HttpError(400, "That is not a WAV file.");
        send(response, 200, "application/json", JSON.stringify({ remarks: await transcribe(wav) }));
      } finally {
        busy = false;
      }
    } else if (route === "POST /sessions") {
      authorize(request, "application/json");
      if (origin === undefined) throw new HttpError(400, "Sessions must come from a page.");
      const session = sessionSchema.safeParse(parseJson(await readBody(request, MAX_SESSION_BYTES)));
      if (!session.success) throw new HttpError(400, "That is not a Pointnote session.");
      send(response, 200, "application/json", JSON.stringify({ tasks: await saveSession(session.data, origin) }));
    } else {
      throw new HttpError(404, "Not found.");
    }
  }

  function authorize(request: IncomingMessage, type: string): void {
    if (!hasToken(request, token)) throw new HttpError(401, "Wrong Pointnote token. Copy the script tag again.");
    if (request.headers["content-type"] !== type) throw new HttpError(415, `Expected ${type}.`);
  }

  return createServer((request, response) => {
    response.setHeader("x-content-type-options", "nosniff");
    response.setHeader("cache-control", "no-store");
    handle(request, response).catch((error: unknown) => {
      const known = error instanceof HttpError;
      // Full details stay in the terminal.
      if (!known) console.error("Pointnote:", error);
      if (response.headersSent) return response.destroy();
      // The rest of a refused upload is not read, so the connection cannot be reused.
      response.setHeader("connection", "close");
      const message = known ? error.message : "Something went wrong. See the Pointnote terminal for details.";
      send(response, known ? error.status : 500, "application/json", JSON.stringify({ error: message }));
    });
  });
}

function send(response: ServerResponse, status: number, type: string, body: string): void {
  response.writeHead(status, { "content-type": `${type}; charset=utf-8` }).end(body);
}

function isLoopback(url: string): boolean {
  return URL.canParse(url) && LOOPBACK.has(new URL(url).hostname);
}

function hasToken(request: IncomingMessage, token: string): boolean {
  const given = Buffer.from(request.headers.authorization ?? "");
  const expected = Buffer.from(`Bearer ${token}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function parseJson(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString("utf8"));
  } catch {
    return undefined;
  }
}

async function readBody(request: IncomingMessage, limit: number): Promise<Buffer> {
  const tooLarge = () => new HttpError(413, "That recording is too long. The limit is ten minutes.");
  if (Number(request.headers["content-length"]) > limit) throw tooLarge();
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        request.pause();
        reject(tooLarge());
      } else chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks)));
    request.on("error", reject);
    request.on("close", () => reject(new HttpError(400, "Upload interrupted.")));
  });
}
