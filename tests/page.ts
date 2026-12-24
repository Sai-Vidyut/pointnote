import { expect, type Page } from "@playwright/test";
import type { Session } from "../src/types.ts";

export const recordButton = (page: Page) => page.getByRole("button", { name: "Record walkthrough" });

export async function start(page: Page): Promise<void> {
  await recordButton(page).click();
  await expect(recordButton(page)).toHaveAttribute("aria-pressed", "true");
}

export async function stop(page: Page): Promise<Session> {
  const session = page.evaluate(
    () => new Promise((resolve) =>
      window.addEventListener("pointnote:session", (e) => resolve((e as CustomEvent).detail), { once: true })),
  );
  await recordButton(page).click();
  return (await session) as Session;
}
