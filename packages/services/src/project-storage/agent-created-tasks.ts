import type { DatabaseSync } from "node:sqlite";

/**
 * Fungu (docs/project-focus.md): chat yang dibuat agent atas permintaan user (tool
 * CreateSession). Penandanya resi pembuatan milik App Control; pemanggil jenis klien
 * (`<server>:client:<id>`) tidak dihitung.
 */
export function readAgentCreatedTasks(db: DatabaseSync): Set<string> {
  return new Set(
    db
      .prepare(
        "SELECT workspace_key,session_id FROM session_creation_commands WHERE command_id LIKE 'app-control-%' AND client_id NOT LIKE '%:client:%'",
      )
      .all()
      .map((row) => JSON.stringify([row.workspace_key, row.session_id])),
  );
}
