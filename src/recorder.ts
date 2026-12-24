import { describe, isBackground, meaningfulElement } from "./describe.ts";
import type { ElementTarget, HoverEvent, PointerRecord, Recording } from "./types.ts";

/** Shorter hovers are the pointer passing through, and shorter gaps are it slipping off for a moment. */
const DWELL_MS = 200;

interface OpenHover {
  element: Element;
  startMs: number;
  path: string;
  /** Filled in once the pointer has stayed for DWELL_MS. */
  target: ElementTarget | null;
  timer: number;
}

/** Records what the pointer rests on and clicks. It never blocks the page's own handlers. */
export class Recorder {
  private readonly ignored: Element;
  private startedAt: Date | null = null;
  private origin = 0;
  private events: PointerRecord[] = [];
  private hover: OpenHover | null = null;
  private lastHover: { element: Element; record: HoverEvent } | null = null;
  private listeners: AbortController | null = null;

  /** @param ignored Pointnote's own UI, which must not show up in the session. */
  constructor(ignored: Element) {
    this.ignored = ignored;
  }

  get isRecording(): boolean {
    return this.startedAt !== null;
  }

  start(): void {
    if (this.isRecording) return;
    this.startedAt = new Date();
    this.origin = performance.now();
    this.events = [];
    this.lastHover = null;
    this.listeners = new AbortController();
    // Capture on window runs before any stopPropagation() in the app.
    const options = { capture: true, passive: true, signal: this.listeners.signal };
    window.addEventListener("click", (event) => this.onClick(event), options);
    window.addEventListener("pointerover", (event) => this.onPointerOver(event), options);
    window.addEventListener("pointerout", (event) => {
      if (event.relatedTarget === null) this.closeHover();
    }, options);
  }

  stop(): Recording {
    if (!this.startedAt) throw new Error("Pointnote is not recording");
    this.closeHover();
    this.listeners?.abort();
    const session: Recording = {
      version: 1,
      startedAt: this.startedAt.toISOString(),
      durationMs: this.now(),
      // Hovers are stored when they end, so restore start order.
      events: this.events.sort((a, b) => a.startMs - b.startMs),
    };
    this.startedAt = null;
    return session;
  }

  private now(): number {
    return Math.round(performance.now() - this.origin);
  }

  private onClick(event: MouseEvent): void {
    const element = this.elementFrom(event);
    if (!element) return;
    // The browser sends a second click to a label's control. Keep only that one.
    const label = (event.target as Element).closest("label");
    if (label?.control === element && !element.contains(event.target as Element)) return;
    this.events.push({ type: "click", startMs: this.now(), path: location.pathname, target: describe(element) });
  }

  private onPointerOver(event: PointerEvent): void {
    const element = this.elementFrom(event);
    if (element && element === this.hover?.element) return;
    this.closeHover();
    if (!element) return;
    const hover: OpenHover = {
      element,
      startMs: this.now(),
      path: location.pathname,
      target: null,
      timer: window.setTimeout(() => {
        if (element.isConnected && !isBackground(element)) hover.target = describe(element);
      }, DWELL_MS),
    };
    this.hover = hover;
  }

  private closeHover(): void {
    if (!this.hover) return;
    const { element, startMs, path, target, timer } = this.hover;
    clearTimeout(timer);
    this.hover = null;
    if (!target) return;
    const last = this.lastHover;
    if (last?.element === element && startMs - last.record.endMs < DWELL_MS) {
      last.record.endMs = this.now();
      return;
    }
    const record: HoverEvent = { type: "hover", startMs, endMs: this.now(), path, target };
    this.events.push(record);
    this.lastHover = { element, record };
  }

  private elementFrom(event: Event): Element | null {
    if (!(event.target instanceof Element) || event.target === this.ignored) return null;
    return meaningfulElement(event.target);
  }
}
