import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { ZCODE_PRODUCT_FLAVOR } from "@zcode/shared";
import { setDataBaseDir } from "@zcode/services/node";
import { isElectronAppPackaged } from "./desktopElectronApp.js";

export function resolveBootstrapSettingsFile(homePath: string = homedir()): string {
  return join(homePath, ".zcode", "v2", "setting.json");
}

export function extractBootstrapDataBaseDir(rawValue: unknown): string | null {
  if (!rawValue || typeof rawValue !== "object") {
    return null;
  }

  const dataBaseDir = (rawValue as { dataBaseDir?: unknown }).dataBaseDir;
  if (typeof dataBaseDir !== "string") {
    return null;
  }

  const trimmed = dataBaseDir.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readBootstrapDataBaseDirFromDisk(settingsFile: string): string | null {
  if (!existsSync(settingsFile)) {
    return null;
  }

  try {
    const raw = readFileSync(settingsFile, "utf-8");
    return extractBootstrapDataBaseDir(JSON.parse(raw));
  } catch {
    return null;
  }
}

/**
 * Fungu (K-89): packaged Fungu keeps its data under `~/.fungu` instead of ZCode's `~/.zcode`,
 * so neither app can corrupt the other's tasks, settings or sessions. `ZCODE_DATA_BASE_DIR`
 * (dev scripts, e2e) and the in-app data-directory setting still win.
 */
export function resolveDefaultDataBaseDir(): string | null {
  if (!isElectronAppPackaged() || ZCODE_PRODUCT_FLAVOR !== "fungu") {
    return null;
  }
  if (process.env.ZCODE_DATA_BASE_DIR?.trim()) {
    return null;
  }
  // Same home resolution as services/paths.ts, so both sides agree on the root.
  const home = process.env.HOME?.trim() || homedir();
  return join(home, ".fungu");
}

export function applyEarlyDataBaseDirBootstrap(): string | null {
  const defaultDataBaseDir = resolveDefaultDataBaseDir();
  const settingsFile = defaultDataBaseDir
    ? join(defaultDataBaseDir, ".zcode", "v2", "setting.json")
    : resolveBootstrapSettingsFile();
  const dataBaseDir = readBootstrapDataBaseDirFromDisk(settingsFile);
  if (dataBaseDir) {
    // 启动早期就把 dataBaseDir 注入进来，避免 logger / crashReporter 先按默认 HOME 建目录，
    // 导致后续再切换到自定义目录时，日志和 crash dump 落在两套路径里。
    setDataBaseDir(dataBaseDir);
    return dataBaseDir;
  }
  if (defaultDataBaseDir) {
    // No saved setting yet: land on the Fungu root before any service creates ~/.zcode.
    setDataBaseDir(defaultDataBaseDir);
    return defaultDataBaseDir;
  }
  return null;
}
