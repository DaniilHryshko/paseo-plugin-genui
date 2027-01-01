import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

function paseoHome(): string {
  const configured = process.env.PASEO_HOME?.trim();
  return configured ? path.resolve(configured) : path.join(os.homedir(), ".paseo");
}

/**
 * The folder of a chat in a workspace without a project, from Paseo's own database.
 *
 * Paseo hides such chats from clients that did not ask for them on connecting, and the client a
 * plugin is given never does, so `agents.ref(id).refresh()` answers "no agent" for a chat that is
 * open on screen. Only chats without a project are looked up: a denial for any other reason stands.
 */
export async function projectlessCwd(agentId: string): Promise<string | null> {
  const file = path.join(paseoHome(), "paseo.db");
  if (!existsSync(file)) return null;
  try {
    const { DatabaseSync } = await import("node:sqlite");
    const database = new DatabaseSync(file, { readOnly: true });
    try {
      database.exec("PRAGMA busy_timeout = 500");
      const row = database
        .prepare(
          `SELECT agents.cwd AS cwd FROM agents
           JOIN workspaces ON workspaces.workspace_id = agents.workspace_id
           WHERE agents.id = ? AND agents.internal = 0 AND workspaces.project_id IS NULL`,
        )
        .get(agentId);
      return typeof row?.cwd === "string" && row.cwd !== "" ? row.cwd : null;
    } finally {
      database.close();
    }
  } catch (error) {
    console.error(`[genui] could not read the chat's folder from paseo.db: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}
