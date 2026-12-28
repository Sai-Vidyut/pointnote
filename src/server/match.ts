import type { ElementTarget, Remark, Session, Task } from "../types.ts";

/** People often point just before they speak, or move on just before they finish. */
const NEARBY_MS = 1500;

/** How much each clue counts, compared with pointing at one element for the whole remark (1). */
const CLICKED = 0.5;
const NAMED = 0.4;
const KIND = 0.3;
const ONLY_NEARBY = 0.2;
/** Resting on a section usually means crossing it on the way to something inside. */
const CONTAINER = 0.5;

/** An alternative is worth mentioning when it scores at least this share of the best match. */
const CLOSE_CALL = 0.6;
const MAX_ALTERNATIVES = 2;

/** Words people use for a kind of element. */
const KINDS: Record<string, string> = {
  button: "button",
  a: "link",
  input: "field input box checkbox",
  textarea: "field input box",
  select: "dropdown menu select",
  img: "image picture photo logo icon",
  svg: "icon logo chart",
  h1: "heading title",
  h2: "heading title",
  h3: "heading title",
  nav: "navbar navigation menu",
};
const CONTAINERS = new Set(["article", "aside", "div", "footer", "form", "header", "li", "main", "nav", "section", "ul"]);

export type Match = Pick<Task, "remark" | "target" | "alternatives"> & { path: string };

/** Links every remark to the element the pointer says it is about. */
export function matchRemarks({ events, remarks }: Pick<Session, "events" | "remarks">): Match[] {
  return (remarks ?? []).map((remark) => {
    const [best, ...others] = rank(remark, events);
    return {
      remark: remark.text,
      target: best?.target ?? null,
      alternatives: others
        .filter(({ score }) => best && score >= best.score * CLOSE_CALL)
        .slice(0, MAX_ALTERNATIVES)
        .map(({ target }) => target),
      path: best?.path ?? events.findLast((event) => event.startMs <= remark.endMs)?.path ?? events[0]?.path ?? "/",
    };
  });
}

interface Candidate {
  target: ElementTarget;
  path: string;
  score: number;
}

function rank(remark: Remark, events: Session["events"]): Candidate[] {
  const length = Math.max(1, remark.endMs - remark.startMs);
  const candidates = new Map<string, Candidate>();

  for (const event of events) {
    const endMs = event.type === "hover" ? event.endMs : event.startMs;
    const gap = Math.max(event.startMs - remark.endMs, remark.startMs - endMs, 0);
    if (gap > NEARBY_MS) continue;
    const overlap = Math.min(endMs, remark.endMs) - Math.max(event.startMs, remark.startMs);
    const pointing = overlap > 0 ? overlap / length : ONLY_NEARBY * (1 - gap / NEARBY_MS);

    const key = `${event.path} ${event.target.selector}`;
    const candidate = candidates.get(key) ?? { target: event.target, path: event.path, score: clues(remark.text, event.target) };
    candidate.score += event.type === "click" ? CLICKED * (1 - gap / NEARBY_MS) : pointing;
    candidates.set(key, candidate);
  }

  for (const candidate of candidates.values()) {
    if (CONTAINERS.has(candidate.target.tag)) candidate.score *= CONTAINER;
  }
  return [...candidates.values()].sort((a, b) => b.score - a.score);
}

/** Extra score when the remark says the element's name, or what kind of thing it is. */
function clues(text: string, { tag, label }: ElementTarget): number {
  const spoken = new Set(wordsIn(text));
  const name = wordsIn(label ?? "").slice(0, 6);
  const named = name.length === 0 ? 0 : name.filter((word) => spoken.has(word)).length / name.length;
  const kind = wordsIn(KINDS[tag] ?? "").some((word) => spoken.has(word));
  return NAMED * named + (kind ? KIND : 0);
}

function wordsIn(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}
