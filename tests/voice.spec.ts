import { expect, test } from "@playwright/test";
import { recordButton, start, stop } from "./page.ts";

test("remarks and clicks share one clock", async ({ page }) => {
  // Replaces the microphone with one that beeps at the moment #pay is clicked.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      const output = context.createMediaStreamDestination();
      const gain = new GainNode(context, { gain: 0 });
      const tone = new OscillatorNode(context, { frequency: 440 });
      tone.connect(gain).connect(output);
      tone.start();
      document.querySelector("#pay")!.addEventListener("click", () => {
        gain.gain.setValueAtTime(0.8, context.currentTime);
        gain.gain.setValueAtTime(0, context.currentTime + 0.2);
      });
      return output.stream;
    };
  });
  await page.goto("/");
  await start(page);
  for (const wait of [700, 1200, 1400]) {
    await page.waitForTimeout(wait);
    await page.locator("#pay").click();
  }
  await page.waitForTimeout(500);
  const { events, remarks } = await stop(page);

  const clicks = events.filter((e) => e.type === "click").map((e) => e.startMs);
  expect(remarks).toHaveLength(3);
  const gaps = remarks!.map((remark, i) => remark.startMs - clicks[i]!);
  console.log("beep minus click, ms:", gaps);
  for (const gap of gaps) expect(Math.abs(gap)).toBeLessThan(150);
  await expect(page.locator("#said")).toHaveText("You said: beep beep beep");
});

test("a blocked microphone is explained and leaves the button usable", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("", "NotAllowedError"));
  });
  await page.goto("/");
  await recordButton(page).click();
  await expect(page.getByRole("status")).toContainText("Microphone access is blocked");
  await expect(recordButton(page)).toHaveAttribute("aria-disabled", "false");
});

test("keeps the clicks when transcription fails", async ({ page }) => {
  await page.route("**/transcribe", (route) => route.abort());
  await page.goto("/");
  await start(page);
  await page.locator("#pay").click();
  const session = await stop(page);
  expect(session.remarks).toBeNull();
  expect(session.events.some((e) => e.type === "click")).toBe(true);
  await expect(page.getByRole("status")).toContainText("Can't reach the Pointnote server");
});
