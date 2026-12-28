import type { Remark, Session, Task } from "./types.ts";

export interface Api {
  transcribe(wav: Blob): Promise<Remark[]>;
  /** Matches remarks to elements and stores the result for Claude Code. */
  saveSession(session: Session): Promise<Task[]>;
}

/** Errors whose message is written for the user. */
export class PointnoteError extends Error {}

export function createApi(server: string, token: string): Api {
  async function post(path: string, type: string, body: BodyInit) {
    let response: Response;
    try {
      response = await fetch(new URL(path, server), {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": type },
        body,
      });
    } catch {
      throw new PointnoteError("Can't reach the Pointnote server. Is it still running?");
    }
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new PointnoteError(result?.error ?? "The Pointnote server returned an error.");
    return result;
  }
  return {
    transcribe: async (wav) => (await post("/transcribe", "audio/wav", wav)).remarks,
    saveSession: async (session) => (await post("/sessions", "application/json", JSON.stringify(session))).tasks,
  };
}
