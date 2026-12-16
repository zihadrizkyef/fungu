/**
 * Sisi node modul claude-agent: mencari binary `claude` milik user. Tidak membaca berkas login,
 * tidak memasang apa pun. Dipakai `claude-agent-service` di Host dan (C2) runtime model Claude Agent
 * yang butuh path absolut untuk `pathToClaudeCodeExecutable`.
 */
import { access, constants } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { CLAUDE_AGENT_BINARY_ENV } from "./contract.js";

async function isRunnableFile(path: string, platform: NodeJS.Platform): Promise<boolean> {
  try {
    // Windows tidak punya bit eksekusi; cukup berkasnya ada.
    await access(path, platform === "win32" ? constants.F_OK : constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function pathDirs(env: NodeJS.ProcessEnv): string[] {
  // Windows menyimpan variabelnya sebagai `Path`; nama dicocokkan case-insensitive.
  const key = Object.keys(env).find((name) => name.toUpperCase() === "PATH");
  return (key ? (env[key] ?? "") : "").split(delimiter).filter((dir) => dir !== "");
}

/**
 * Path absolut binary `claude`: `FUNGU_CLAUDE_BIN` bila diisi (harus ada, kalau tidak `null`),
 * selain itu pencarian di `PATH`. Windows hanya `claude.exe` (shim `.cmd` tidak bisa di-spawn
 * tanpa shell, sama seperti jalur `claude-cli`). `null` = tidak ditemukan.
 */
export async function resolveClaudeExecutable(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): Promise<string | null> {
  const override = env[CLAUDE_AGENT_BINARY_ENV]?.trim();
  if (override) return (await isRunnableFile(override, platform)) ? override : null;
  const name = platform === "win32" ? "claude.exe" : "claude";
  for (const dir of pathDirs(env)) {
    const candidate = join(dir, name);
    if (await isRunnableFile(candidate, platform)) return candidate;
  }
  return null;
}
