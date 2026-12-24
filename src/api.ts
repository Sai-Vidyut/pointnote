import type { Remark } from "./types.ts";

export type Transcribe = (wav: Blob) => Promise<Remark[]>;

/** Errors whose message is written for the user. */
export class PointnoteError extends Error {}

export function createTranscribe(server: string, token: string): Transcribe {
  return async (wav) => {
    let response: Response;
    try {
      response = await fetch(new URL("/transcribe", server), {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "audio/wav" },
        body: wav,
      });
    } catch {
      throw new PointnoteError("Can't reach the Pointnote server. Is it still running?");
    }
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new PointnoteError(body?.error ?? "Transcription failed.");
    return body.remarks;
  };
}
