/** What the user was pointing at. Never contains anything typed into the page. */
export interface ElementTarget {
  /** CSS selector that matched exactly this element when it was captured. */
  selector: string;
  tag: string;
  role: string | null;
  /** Short human-readable name, or null when there is none or it is private. */
  label: string | null;
  /** Viewport position and size in CSS pixels. */
  rect: { x: number; y: number; width: number; height: number };
}

interface BaseEvent {
  /** Milliseconds since recording started. */
  startMs: number;
  /** Page path without the query string or hash, which can hold tokens. */
  path: string;
  target: ElementTarget;
}

export interface ClickEvent extends BaseEvent {
  type: "click";
}

export interface HoverEvent extends BaseEvent {
  type: "hover";
  endMs: number;
}

export type PointerRecord = ClickEvent | HoverEvent;

/** Something said between two pauses, on the same clock as the pointer events. */
export interface Remark {
  text: string;
  startMs: number;
  endMs: number;
}

export interface Session {
  version: 1;
  startedAt: string;
  durationMs: number;
  events: PointerRecord[];
  /** Null when transcription failed. Empty when nothing was said. */
  remarks: Remark[] | null;
}

/** The pointer half of a session, before speech is added. */
export type Recording = Omit<Session, "remarks">;

/** One remark, and the element it is most likely about. */
export interface Task {
  id: string;
  remark: string;
  /** Null when the pointer was not on anything around that time. */
  target: ElementTarget | null;
  /** Other elements it could be about, best first. Empty when the match is clear. */
  alternatives: ElementTarget[];
  /** Address of the page, without query string or hash. */
  page: string;
}
