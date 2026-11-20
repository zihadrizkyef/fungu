import { app } from "electron";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

// Fungu: remember the last folder picked in the folder selector dialog.
function stateFilePath(): string {
  return join(app.getPath("userData"), "last-selected-directory.json");
}

/**
 * Location for the next dialog. `showOpenDialog` opens *inside* defaultPath, so return
 * the parent of the last pick to show sibling folders instead of diving into the pick.
 */
export function readLastSelectedDirectory(): string | undefined {
  try {
    const parsed = JSON.parse(readFileSync(stateFilePath(), "utf8")) as { path?: unknown };
    if (typeof parsed.path !== "string" || !existsSync(parsed.path)) return undefined;
    return dirname(parsed.path) || parsed.path;
  } catch {
    // No file or bad JSON: fall back to the default location.
  }
  return undefined;
}

/** Save the picked folder itself; read() turns it into the parent used as defaultPath. */
export function rememberSelectedDirectory(paths: readonly string[]): void {
  const first = paths[0];
  if (!first) return;
  try {
    writeFileSync(stateFilePath(), JSON.stringify({ path: first }), "utf8");
  } catch {
    // Non-critical: ignore write errors.
  }
}
