import { type Api, PointnoteError } from "./api.ts";
import { type AudioCapture, captureAudio } from "./audio.ts";
import { Recorder } from "./recorder.ts";
import type { Remark, Session, Task } from "./types.ts";

/** Keeps the upload under the server's size limit. */
const MAX_RECORDING_MS = 10 * 60 * 1000;

const STYLES = `
  :host { all: initial; position: fixed; right: 1rem; bottom: 1rem; z-index: 2147483647;
    display: grid; justify-items: end; gap: .5rem; font: 500 14px/1.4 system-ui, sans-serif; }
  button, section { border: 1px solid #fff3; border-radius: 6px; background: #1b1b1b; color: #fff; }
  button {
    display: flex; align-items: center; gap: .6rem; min-height: 44px; padding: 0 1rem;
    font: inherit; font-variant-numeric: tabular-nums; cursor: pointer;
  }
  button:hover { background: #303030; }
  button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; box-shadow: 0 0 0 8px #1b1b1b; }
  button[aria-disabled=true] { cursor: progress; }
  i { width: 10px; height: 10px; border-radius: 50%; background: #ff3347; }
  button[aria-pressed=true] i { border-radius: 1px; }
  button[aria-disabled=true] i { background: #8a8a8a; }
  section { box-sizing: border-box; width: min(22rem, calc(100vw - 2rem)); max-height: 50vh; overflow: auto; padding: .75rem 1rem; }
  section[hidden] { display: none; }
  p { margin: 0; }
  ol { margin: .75rem 0; padding: 0; list-style: none; font-weight: 400; }
  li { padding: .6rem 0; border-top: 1px solid #fff3; overflow-wrap: anywhere; }
  small { display: block; color: #c4c4c4; font-size: 13px; }
`;

type State = "idle" | "starting" | "recording" | "transcribing";

/** Adds the record button to the page. */
export function mount(api: Api, onSession: (session: Session) => void): void {
  const host = document.createElement("pointnote-recorder");
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLES;
  const panel = document.createElement("section");
  panel.hidden = true;
  const message = document.createElement("p");
  message.setAttribute("role", "status");
  const list = document.createElement("ol");
  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.textContent = "Dismiss";
  panel.append(message, list, dismiss);
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", "Record walkthrough");
  const text = document.createElement("span");
  button.append(document.createElement("i"), text);
  root.append(style, panel, button);

  const recorder = new Recorder(host);
  let state: State = "idle";
  let audio: AudioCapture | null = null;
  let startedAt = 0;
  let ticker = 0;
  let limit = 0;

  const render = () => {
    const seconds = Math.floor((performance.now() - startedAt) / 1000);
    const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    text.textContent = {
      idle: "Record walkthrough",
      starting: "Waiting for microphone",
      recording: `Stop recording ${clock}`,
      transcribing: "Transcribing",
    }[state];
    button.setAttribute("aria-pressed", String(state === "recording"));
    button.setAttribute("aria-disabled", String(state === "starting" || state === "transcribing"));
  };
  const setState = (next: State, note = "", tasks: Task[] = []) => {
    state = next;
    message.textContent = note;
    list.replaceChildren(...tasks.map(taskItem));
    list.hidden = tasks.length === 0;
    panel.hidden = note === "";
    render();
  };

  const start = async () => {
    setState("starting");
    try {
      audio = await captureAudio(() => void finish());
    } catch (error) {
      setState("idle", microphoneMessage(error));
      return;
    }
    // Started straight after the audio so remarks and clicks share one clock.
    recorder.start();
    startedAt = performance.now();
    ticker = window.setInterval(render, 1000);
    limit = window.setTimeout(() => void finish(), MAX_RECORDING_MS);
    setState("recording");
  };

  const finish = async () => {
    if (state !== "recording" || !audio) return;
    clearInterval(ticker);
    clearTimeout(limit);
    const recording = recorder.stop();
    setState("transcribing");
    let remarks: Remark[] | null = null;
    let tasks: Task[] = [];
    let note = "";
    try {
      remarks = await api.transcribe(await audio.stop());
      if (remarks.length === 0) note = "No speech heard. Check that the right microphone is selected.";
      else {
        tasks = await api.saveSession({ ...recording, remarks });
        const count = tasks.length === 1 ? "1 task" : `${tasks.length} tasks`;
        note = `${count} ready. In Claude Code, run /pointnote:fix or say "do my Pointnote tasks".`;
      }
    } catch (error) {
      note = error instanceof PointnoteError ? error.message : "The audio could not be processed.";
    }
    audio = null;
    setState("idle", note, tasks);
    onSession({ ...recording, remarks });
  };

  button.addEventListener("click", () => {
    if (state === "idle") void start();
    else if (state === "recording") void finish();
  });
  dismiss.addEventListener("click", () => {
    panel.hidden = true;
    button.focus();
  });
  render();
  document.body.append(host);
}

function taskItem({ remark, target }: Task): HTMLLIElement {
  const item = document.createElement("li");
  const about = document.createElement("small");
  about.textContent = target ? `${target.label ?? "Unnamed"} (${target.tag})` : "No element matched";
  item.append(remark, about);
  return item;
}

function microphoneMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "Microphone access is blocked. Allow it in your browser's site settings.";
  if (name === "NotFoundError") return "No microphone found.";
  return "The microphone could not be started. Another app may be using it.";
}
