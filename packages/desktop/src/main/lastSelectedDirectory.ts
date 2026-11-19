import { app } from "electron";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

// Fungu: remember the last folder picked in the folder selector dialog.
function stateFilePath(): string {
  return join(app.getPath("userData"), "last-selected-directory.json");
}

/** Last picked folder if it still exists, otherwise undefined (dialog uses its default). */
export function readLastSelectedDirectory(): string | undefined {
  try {
    const parsed = JSON.parse(readFileSync(stateFilePath(), "utf8")) as { path?: unknown };
    if (typeof parsed.path === "string" && existsSync(parsed.path)) return parsed.path;
  } catch {
    // No file or bad JSON: fall back to the default location.
  }
  return undefined;
}

/**
 * Save the picked folder. The dialog opens *inside* defaultPath, so for the next
 * open we want the picked folder itself (its contents visible, ready to go deeper).
 * If the user picked several, remember the parent of the first so siblings show.
 */
export function rememberSelectedDirectory(paths: readonly string[]): void {
  const first = paths[0];
  if (!first) return;
  const target = paths.length > 1 ? dirname(first) : first;
  try {
    writeFileSync(stateFilePath(), JSON.stringify({ path: target }), "utf8");
  } catch {
    // Non-critical: ignore write errors.
  }
}
