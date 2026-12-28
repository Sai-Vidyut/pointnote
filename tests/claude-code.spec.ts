import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { expect, test } from "@playwright/test";
import { TaskStore } from "../src/server/store.ts";
import { recordButton, start } from "./page.ts";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

async function connect(home: string): Promise<Client> {
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [path("../dist/cli.js"), "mcp"],
    env: { POINTNOTE_HOME: home },
  }));
  return client;
}
const textOf = (result: unknown) => (result as { content: { text: string }[] }).content[0]!.text;

test("a remark in the browser becomes a task Claude Code can read and complete", async ({ page }) => {
  // The microphone makes a sound while #pay is clicked. The stand-in transcribes it as "beep".
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      const output = context.createMediaStreamDestination();
      const gain = new GainNode(context, { gain: 0 });
      const tone = new OscillatorNode(context);
      tone.connect(gain).connect(output);
      tone.start();
      document.querySelector("#pay")!.addEventListener("click", () => {
        gain.gain.setValueAtTime(0.8, context.currentTime);
        gain.gain.setValueAtTime(0, context.currentTime + 0.3);
      });
      return output.stream;
    };
  });
  await page.goto("/");
  await start(page);
  await page.waitForTimeout(500);
  await page.locator("#pay").click();
  await page.waitForTimeout(800);
  await recordButton(page).click();
  await expect(page.getByRole("status")).toContainText("1 task ready");
  await expect(page.getByRole("listitem").filter({ hasText: "beep" })).toContainText("Pay now (button)");

  const client = await connect(path("../test-results/home"));
  const listed = textOf(await client.callTool({ name: "list_tasks" }));
  const [task] = JSON.parse(listed.slice(listed.indexOf("\n\n["))).slice(-1);
  expect(task).toMatchObject({ remark: "beep", target: { selector: "#pay" }, page: "http://127.0.0.1:4748/" });
  expect(textOf(await client.callTool({ name: "complete_task", arguments: { id: task.id } }))).toBe("Done.");
  expect(textOf(await client.callTool({ name: "list_tasks" }))).not.toContain(task.id);
  await client.close();

  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByRole("button", { name: "Dismiss" })).toBeHidden();
});

test("tasks stay in order and an id cannot reach other files", async ({}, info) => {
  const store = new TaskStore(info.outputPath("tasks"));
  expect(await store.list()).toEqual([]);
  const task = { target: null, alternatives: [], page: "http://localhost/" };
  const added = await store.add(["one", "two", "three"].map((remark) => ({ ...task, remark })));
  expect((await store.list()).map(({ remark }) => remark)).toEqual(["one", "two", "three"]);
  for (const id of ["../token", "", added[0]!.id + "/..", "zzz-000-00000000"]) expect(await store.complete(id)).toBe(false);
  expect(await store.complete(added[1]!.id)).toBe(true);
  expect(await store.complete(added[1]!.id)).toBe(false);
  expect((await store.list()).map(({ remark }) => remark)).toEqual(["one", "three"]);
});
