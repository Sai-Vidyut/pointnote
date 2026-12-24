import { createTranscribe } from "./api.ts";
import { mount } from "./ui.ts";

/** Fired on window with the finished Session in `detail`. */
const SESSION_EVENT = "pointnote:session";

// Only available while the script first runs, so read it now.
const script = document.currentScript as HTMLScriptElement | null;

function init(): void {
  if (document.querySelector("pointnote-recorder")) return;
  const token = script?.dataset.token;
  if (!script || !token) {
    console.error("Pointnote: add the script tag exactly as the server printed it, including data-token.");
    return;
  }
  mount(createTranscribe(script.src, token), (session) =>
    window.dispatchEvent(new CustomEvent(SESSION_EVENT, { detail: session })),
  );
}

if (document.body) init();
else document.addEventListener("DOMContentLoaded", init, { once: true });
