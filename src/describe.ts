import type { ElementTarget } from "./types.ts";

const INTERACTIVE =
  "button, a[href], input, select, textarea, summary, label, [role=button], [role=link], [role=tab], [role=menuitem]";
/** Text inside these is user data or private, so it is never read. */
const UNREADABLE =
  "input, textarea, select, script, style, [contenteditable]:not([contenteditable=false]), [data-pointnote-private]";
const MAX_LABEL = 80;

/** Pointing at an icon inside a button means the button, and at a field's label means the field. */
export function meaningfulElement(element: Element): Element {
  const interactive = element.closest(INTERACTIVE);
  if (interactive instanceof HTMLLabelElement && interactive.control) return interactive.control;
  return interactive ?? element;
}

/** Empty space around the content, where the pointer rests without pointing at anything. */
export function isBackground(element: Element): boolean {
  if (element.matches(INTERACTIVE)) return false;
  const { width, height } = element.getBoundingClientRect();
  return width * height > (window.innerWidth * window.innerHeight) / 2;
}

export function describe(element: Element): ElementTarget {
  const { x, y, width, height } = element.getBoundingClientRect();
  return {
    selector: selectorFor(element),
    tag: element.tagName.toLowerCase(),
    role: element.getAttribute("role"),
    label: labelFor(element),
    rect: { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) },
  };
}

function labelFor(element: Element): string | null {
  if (element.closest("[data-pointnote-private]")) return null;
  const formLabel = (element as Partial<HTMLInputElement>).labels?.[0];
  const candidates = [
    element.getAttribute("aria-label"),
    formLabel && readableText(formLabel),
    element.getAttribute("alt"),
    element.getAttribute("placeholder"),
    element.getAttribute("title"),
    readableText(element),
  ];
  for (const candidate of candidates) {
    const text = candidate?.replace(/\s+/g, " ").trim();
    if (text) return text.slice(0, MAX_LABEL);
  }
  return null;
}

/** Reads text nodes one by one so a large container stops early. */
function readableText(root: Element): string {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let text = "";
  while (text.length < MAX_LABEL && walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.parentElement?.closest(UNREADABLE)) text += `${(node.nodeValue ?? "").trim()} `;
  }
  return text;
}

function selectorFor(element: Element): string {
  const steps: string[] = [];
  for (let node: Element | null = element; node; node = node.parentElement) {
    const anchor = anchorFor(node);
    steps.unshift(anchor ?? positionalStep(node));
    if (anchor) break;
  }
  return steps.join(" > ");
}

/** An id or test id that is stable across reloads and unique on the page. */
function anchorFor(element: Element): string | null {
  const testId = element.getAttribute("data-testid");
  const candidates = [
    testId && `[data-testid="${CSS.escape(testId)}"]`,
    element.id && !isGeneratedId(element.id) && `#${CSS.escape(element.id)}`,
  ];
  for (const selector of candidates) {
    if (selector && document.querySelectorAll(selector).length === 1) return selector;
  }
  return null;
}

/** React useId, Radix and similar ids change between renders. */
function isGeneratedId(id: string): boolean {
  return /^(:r|«r|_r_|radix-|headlessui-)/.test(id) || /\d{5,}/.test(id);
}

function positionalStep(element: Element): string {
  const name = CSS.escape(element.localName);
  const siblings = [...(element.parentElement?.children ?? [])].filter((s) => s.localName === element.localName);
  return siblings.length > 1 ? `${name}:nth-of-type(${siblings.indexOf(element) + 1})` : name;
}
