import { expect, test, type Locator } from "@playwright/test";
import { start, stop } from "./page.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await start(page);
});

test("logs 10 clicks in order, each pointing at the exact element", async ({ page }) => {
  const targets: Locator[] = [
    page.getByRole("link", { name: "Shop", exact: true }),
    page.locator("#orders-link"),
    page.locator("li").nth(0).getByRole("button"),
    page.locator("li").nth(1).getByRole("button"),
    page.locator("li").nth(2).getByRole("button"),
    page.locator("[name=address]"),
    page.locator("[name=gift]"),
    page.getByTestId("apply-coupon"),
    page.locator("#pay"),
    page.getByRole("heading", { name: "Checkout" }),
  ];
  for (const target of targets) await target.click();
  const clicks = (await stop(page)).events.filter((e) => e.type === "click");

  expect(clicks).toHaveLength(10);
  for (const [i, click] of clicks.entries()) {
    const matches = page.locator(`css=${click.target.selector}`);
    await expect(matches).toHaveCount(1);
    const same = await matches.evaluate((a, b) => a === b, await targets[i]!.elementHandle());
    expect(same, `click ${i + 1}: ${click.target.selector}`).toBe(true);
  }
  expect(clicks[4]!.target.label).toBe("Remove rye bread");
});

test("logs a rest as a hover with a time span, and ignores passing over", async ({ page }) => {
  await page.locator("#pay").hover();
  await page.waitForTimeout(500);
  await page.getByTestId("apply-coupon").hover();
  await page.locator("h1").hover();
  await page.waitForTimeout(400);
  const hovers = (await stop(page)).events.filter((e) => e.type === "hover");

  expect(hovers.map((h) => h.target.label)).toEqual(["Pay now", "Checkout"]);
  expect(hovers[0]!.endMs - hovers[0]!.startMs).toBeGreaterThanOrEqual(400);
  expect(hovers[1]!.startMs).toBeGreaterThanOrEqual(hovers[0]!.endMs);
});

test("ignores empty space, and joins a hover the pointer briefly slipped off", async ({ page }) => {
  await page.mouse.move(600, 790); // page background
  await page.waitForTimeout(400);
  const pay = page.locator("#pay");
  await pay.hover();
  await page.waitForTimeout(350);
  const box = (await pay.boundingBox())!;
  await page.mouse.move(box.x + box.width + 40, box.y + 10);
  await page.waitForTimeout(50);
  await pay.hover();
  await page.waitForTimeout(350);
  const hovers = (await stop(page)).events.filter((e) => e.type === "hover");
  expect(hovers.map((h) => h.target.label)).toEqual(["Pay now"]);
});

test("a field and its label are one target", async ({ page }) => {
  await page.getByText("Address", { exact: true }).hover();
  await page.waitForTimeout(350);
  await page.locator("[name=address]").hover();
  await page.waitForTimeout(350);
  const hovers = (await stop(page)).events.filter((e) => e.type === "hover");
  expect(hovers.map((h) => [h.target.tag, h.target.label])).toEqual([["input", "Address"]]);
});

test("a label click is logged once, on its control", async ({ page }) => {
  await page.getByText("This is a gift").click();
  await expect(page.locator("[name=gift]")).toBeChecked();
  const clicks = (await stop(page)).events.filter((e) => e.type === "click");
  expect(clicks.map((c) => [c.target.tag, c.target.label])).toEqual([["input", "This is a gift"]]);
});

test("never captures typed values, private regions or URL secrets", async ({ page }) => {
  await page.evaluate(() => history.replaceState(null, "", "/?token=url-secret#hash-secret"));
  await page.locator("[name=address]").fill("typed-secret");
  await page.locator("[name=address]").click();
  await page.locator("[name=password]").fill("password-secret");
  await page.locator("[name=password]").click();
  await page.locator("#account").click();
  const session = await stop(page);

  expect(session.events.filter((e) => e.type === "click")).toHaveLength(3);
  expect(JSON.stringify(session)).not.toMatch(/secret|sam@example/);
});

test("leaves out its own button and starts clean each time", async ({ page }) => {
  await page.locator("#pay").click();
  const first = await stop(page);
  await page.locator("#orders-link").click(); // not recording
  await start(page);
  const second = await stop(page);

  expect(JSON.stringify(first)).not.toContain("pointnote");
  expect(second.events).toEqual([]);
});
