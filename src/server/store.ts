import { randomBytes } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Task } from "../types.ts";

const ID = /^[a-z0-9]+-[0-9]{3}-[a-f0-9]{8}$/;

/**
 * Tasks waiting for Claude Code, one file each. The page's server adds them and the MCP server,
 * a separate process, removes them, so neither can overwrite the other's changes.
 */
export class TaskStore {
  private readonly directory: string;

  constructor(directory: string) {
    this.directory = directory;
  }

  async add(tasks: Omit<Task, "id">[]): Promise<Task[]> {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    // Ids sort in the order the remarks were made.
    const batch = Date.now().toString(36);
    const added = tasks.map((task, i) => ({
      id: `${batch}-${String(i).padStart(3, "0")}-${randomBytes(4).toString("hex")}`,
      ...task,
    }));
    for (const task of added) {
      const path = join(this.directory, task.id);
      await writeFile(`${path}.tmp`, JSON.stringify(task, null, 2), { mode: 0o600 });
      await rename(`${path}.tmp`, `${path}.json`);
    }
    return added;
  }

  async list(): Promise<Task[]> {
    const names = await readdir(this.directory).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    const files = names.filter((name) => name.endsWith(".json")).sort();
    return Promise.all(files.map(async (name) => JSON.parse(await readFile(join(this.directory, name), "utf8"))));
  }

  /** Returns false when there is no such task. */
  async complete(id: string): Promise<boolean> {
    // Also keeps an id such as "../token" from reaching other files.
    if (!ID.test(id)) return false;
    return rm(join(this.directory, `${id}.json`)).then(
      () => true,
      (error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return false;
        throw error;
      },
    );
  }
}
