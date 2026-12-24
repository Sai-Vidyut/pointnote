import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

const port = 4748;
const url = `http://127.0.0.1:${port}`;
const fakeWhisper = fileURLToPath(new URL("tests/fake-whisper.mjs", import.meta.url));

export default defineConfig({
  testDir: "tests",
  use: {
    baseURL: url,
    viewport: { width: 1200, height: 800 },
    permissions: ["microphone"],
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  },
  webServer: {
    command: "node src/server/cli.ts --demo",
    url,
    env: {
      POINTNOTE_PORT: String(port),
      POINTNOTE_HOME: fileURLToPath(new URL("test-results/home", import.meta.url)),
      POINTNOTE_WHISPER: fakeWhisper,
      POINTNOTE_MODEL: fakeWhisper, // only has to exist
    },
  },
});
