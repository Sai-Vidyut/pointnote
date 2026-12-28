import { expect, test } from "@playwright/test";
import { matchRemarks } from "../src/server/match.ts";
import type { ElementTarget, PointerRecord, Remark } from "../src/types.ts";

const rect = { x: 0, y: 0, width: 100, height: 44 };
const element = (label: string, tag = "button"): ElementTarget => ({ selector: `${tag}[${label}]`, tag, role: null, label, rect });
const hover = (startMs: number, endMs: number, target: ElementTarget): PointerRecord => ({ type: "hover", startMs, endMs, path: "/", target });
const click = (startMs: number, target: ElementTarget): PointerRecord => ({ type: "click", startMs, path: "/", target });
const say = (startMs: number, endMs: number, text: string): Remark => ({ startMs, endMs, text });

const remove = element("Remove");
const coupon = element("Apply coupon");
const pay = element("Pay now");
const address = element("Address", "input");
const password = element("Account password", "input");
const gift = element("This is a gift", "input");
const heading = element("Your basket", "h2");
const section = element("Your basket Coffee beans Remove", "section");
const orders = element("Orders", "a");

// Pointer times from a real recording of someone talking through the demo.
const real = [
  hover(514, 5727, remove),
  hover(6096, 11477, coupon),
  hover(11777, 15882, pay),
  hover(16299, 20461, address),
  hover(20695, 22464, password),
];

const cases: [name: string, events: PointerRecord[], remark: Remark, expected: ElementTarget | null][] = [
  ["real: pointing throughout", real, say(170, 2400, "This button needs more padding."), remove],
  ["real: moves to the target mid-sentence", real, say(5240, 7360, "The navbar z-index is wrong."), coupon],
  ["real: speech starts on the previous element", real, say(10880, 12640, "Make this a flexbox."), pay],
  ["real: short pause between targets", real, say(15360, 17760, "This API call should be async."), address],
  ["points first, speaks after moving away", [hover(0, 1500, pay), hover(3300, 4000, orders)], say(1700, 3000, "Too small."), pay],
  ["moves on early, but named the element", [hover(0, 900, coupon), hover(1000, 2400, pay)], say(200, 2400, "Apply coupon should be hidden by default."), coupon],
  ["clicks one element while drifting over another", [hover(0, 1100, address), click(1500, gift), hover(1200, 1900, gift)], say(0, 2000, "This should be ticked already."), gift],
  ["crosses a section on the way to its heading", [hover(0, 1100, section), hover(1100, 2000, heading)], say(0, 2000, "Make this bolder."), heading],
  ["says what kind of thing it is", [hover(0, 1100, orders), hover(1100, 2000, pay)], say(0, 2000, "This link goes to the wrong page."), orders],
  ["points at nothing", [hover(0, 1000, pay)], say(9000, 10000, "The whole page feels slow."), null],
];

test("matches at least 8 of 10 remarks", () => {
  const wrong = cases.filter(([, events, remark, expected]) => matchRemarks({ events, remarks: [remark] })[0]!.target !== expected);
  console.log(`matched ${cases.length - wrong.length} of ${cases.length}`, wrong.map(([name]) => name));
  expect(cases.length - wrong.length).toBeGreaterThanOrEqual(8);
});

test("offers the runner-up only when it is close", () => {
  const [close] = matchRemarks({ events: [hover(0, 1000, pay), hover(1000, 1900, coupon)], remarks: [say(0, 2000, "Move this.")] });
  expect([close!.target, close!.alternatives]).toEqual([pay, [coupon]]);
  const [clear] = matchRemarks({ events: [hover(0, 1800, pay), hover(1800, 2000, coupon)], remarks: [say(0, 2000, "Move this.")] });
  expect([clear!.target, clear!.alternatives]).toEqual([pay, []]);
});

test("keeps elements on different pages apart", () => {
  const events = [{ ...hover(0, 1000, pay), path: "/a" }, { ...hover(1000, 3000, pay), path: "/b" }];
  expect(matchRemarks({ events, remarks: [say(1200, 2800, "Here.")] })[0]!.path).toBe("/b");
  expect(matchRemarks({ events: [], remarks: [say(0, 1, "Hi.")] })[0]).toMatchObject({ target: null, path: "/" });
});
