import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { agentStorageDir, loadAgentFile, resolveAgentCwd } from "./data-source";
import { readProjectChanges, readProjectCommits, readProjectEnvironments, readProjectPullRequest } from "./project";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");

let home: string;
let folder: string;
let run = 0;
const was = process.env.PASEO_HOME;

/** A fresh id per test: answers are cached by agent. */
const id = (name: string) => `test-${process.pid}-${run}-${name}`;

beforeEach(() => {
  run += 1;
  home = mkdtempSync(join(tmpdir(), "genui-home-"));
  folder = join(home, "workspaces", "wks_1");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "note.txt"), "from the chat's folder");
  process.env.PASEO_HOME = home;
  const database = new DatabaseSync(join(home, "paseo.db"));
  database.exec(`
    CREATE TABLE workspaces (workspace_id TEXT PRIMARY KEY, project_id TEXT);
    CREATE TABLE agents (id TEXT PRIMARY KEY, cwd TEXT NOT NULL, workspace_id TEXT, internal INTEGER NOT NULL DEFAULT 0);
    INSERT INTO workspaces VALUES ('wks_1', NULL), ('wks_2', 'proj');
  `);
  const insert = database.prepare("INSERT INTO agents VALUES (?, ?, ?, ?)");
  insert.run(id("open"), folder, "wks_1", 0);
  insert.run(id("hidden"), folder, "wks_1", 1);
  insert.run(id("project"), folder, "wks_2", 0);
  database.close();
});

afterEach(() => {
  if (was === undefined) delete process.env.PASEO_HOME;
  else process.env.PASEO_HOME = was;
  for (const name of ["open", "hidden", "project", "gone", "late"]) {
    rmSync(agentStorageDir(id(name)), { recursive: true, force: true });
  }
  rmSync(home, { recursive: true, force: true });
});

/** Paseo's answer for a chat it hides from plugins. */
const denying = {
  agents: { ref: () => ({ current: () => null, refresh: async () => null }), list: async () => ({ entries: [] }) },
  workspaces: { list: async () => ({ entries: [{ id: "someone-else", projectId: "proj" }] }) },
} as never;

describe("a chat in a workspace without a project", () => {
  it("loads a file by relative path", async () => {
    expect(await loadAgentFile(denying, id("open"), "note.txt")).toMatchObject({ ok: true, value: "from the chat's folder" });
  });

  it("finds the folder when the lookup throws", async () => {
    const failing = { agents: { ref: () => ({ current: () => null, refresh: async () => Promise.reject(new Error("closed")) }) } } as never;
    expect(await resolveAgentCwd(failing, id("open"))).toBe(folder);
  });

  it("keeps Paseo's denial for hidden agents and chats of a project", async () => {
    expect(await resolveAgentCwd(denying, id("hidden"))).toBeNull();
    expect(await resolveAgentCwd(denying, id("project"))).toBeNull();
  });
});

describe("a chat whose folder is unknown", () => {
  it("says so instead of reporting a missing file", async () => {
    const loaded = await loadAgentFile(denying, id("gone"), "note.txt");
    expect(loaded).toMatchObject({ ok: false, error: expect.stringContaining("could not tell which folder") });
  });

  it("asks again next time instead of remembering the miss", async () => {
    expect(await resolveAgentCwd(denying, id("late"))).toBeNull();
    const found = { agents: { ref: () => ({ current: () => ({ cwd: folder }) }) } } as never;
    expect(await resolveAgentCwd(found, id("late"))).toBe(folder);
  });

  it("never shows sample git data or another project's worktrees", async () => {
    const expected = { ok: false, reason: "no-environment" };
    expect(await readProjectChanges(denying, id("gone"), null, null)).toMatchObject(expected);
    expect(await readProjectCommits(denying, id("gone"))).toMatchObject(expected);
    expect(await readProjectPullRequest(denying, id("gone"))).toMatchObject(expected);
    expect(await readProjectEnvironments(denying, id("gone"), false)).toMatchObject(expected);
  });
});
