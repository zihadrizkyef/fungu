import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { ZCODE_PRODUCT_FLAVOR } from "@zcode/shared";
import { setDataBaseDir } from "@zcode/services/node";
import { ZCODE_CREDENTIALS_FILE_ENV } from "@zcode/shared/credential-security";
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

/** Fungu: data root installer Fungu. Terpisah dari ~/.zcode milik ZCode asli. */
const FUNGU_INSTALLED_DATA_DIR_NAME = ".fungu";
/** Fungu: data root Fungu Dev (`pnpm dev:desktop`). Terpisah dari Fungu terpasang. */
const FUNGU_DEV_DATA_DIR_NAME = ".fungu-dev";

function samePath(a: string, b: string): boolean {
  const left = resolve(a);
  const right = resolve(b);
  return process.platform === "win32"
    ? left.toLowerCase() === right.toLowerCase()
    : left === right;
}

/**
 * Fungu: data root bawaan per aplikasi (docs/fungu/identitas-dan-isolasi.md).
 * - Installer Fungu → `~/.fungu`; Fungu Dev → `~/.fungu-dev`; flavor ZCode → null (perilaku upstream).
 * - `ZCODE_DATA_BASE_DIR` eksplisit (e2e, skrip) tetap menang, kecuali Fungu Dev mewarisi root milik
 *   Fungu terpasang: itu terjadi saat dev dijalankan dari agent/terminal Fungu terpasang, dan memakainya
 *   berarti dev menulis ke data kerja harian user. Nilai itu dibuang.
 */
export function resolveFunguDefaultDataBaseDir(options: {
  packaged: boolean;
  flavor: string;
  home: string;
  env: Record<string, string | undefined>;
}): { dataBaseDir: string | null; dropInheritedEnv: boolean } {
  const installedRoot = join(options.home, FUNGU_INSTALLED_DATA_DIR_NAME);
  const inherited = options.env.ZCODE_DATA_BASE_DIR?.trim();
  if (options.packaged) {
    if (options.flavor !== "fungu" || inherited) {
      return { dataBaseDir: null, dropInheritedEnv: false };
    }
    return { dataBaseDir: installedRoot, dropInheritedEnv: false };
  }
  if (inherited && !samePath(inherited, installedRoot)) {
    return { dataBaseDir: null, dropInheritedEnv: false };
  }
  return {
    dataBaseDir: join(options.home, FUNGU_DEV_DATA_DIR_NAME),
    dropInheritedEnv: Boolean(inherited),
  };
}

export function applyEarlyDataBaseDirBootstrap(): string | null {
  // Bug 原因（评审 CR-01）：ZCODE_CREDENTIALS_FILE 是 Source Server Core 的进程装配，凭据路径解析
  // 会优先采用它。Desktop 从设置了该变量的 shell / launchctl 环境启动时，Main cipher、Host 凭据服务
  // 与 Agent 会整体改用外部指定的凭据库（例如 Server 自有库）。Desktop 不是该变量的合法来源，
  // 在任何凭据读写方创建、Host fork 之前删除一次，Main、Host 与 Agent 都只用 Desktop 数据根。
  delete process.env[ZCODE_CREDENTIALS_FILE_ENV];
  const funguDefault = resolveFunguDefaultDataBaseDir({
    packaged: isElectronAppPackaged(),
    flavor: ZCODE_PRODUCT_FLAVOR,
    // 与 services/paths.ts 的默认 HOME 解析一致。
    home: process.env.HOME?.trim() || homedir(),
    env: process.env,
  });
  if (funguDefault.dropInheritedEnv) {
    delete process.env.ZCODE_DATA_BASE_DIR;
  }
  const settingsFile = funguDefault.dataBaseDir
    ? join(funguDefault.dataBaseDir, ".zcode", "v2", "setting.json")
    : resolveBootstrapSettingsFile();
  // Fungu: Host menulis penunjuk folder data ke berkas yang sama dengan yang dibaca di sini,
  // bukan ke ~/.zcode milik ZCode asli (docs/fungu/identitas-dan-isolasi.md).
  const pointerRoot =
    funguDefault.dataBaseDir ??
    (ZCODE_PRODUCT_FLAVOR === "fungu" ? process.env.ZCODE_DATA_BASE_DIR?.trim() : undefined);
  if (pointerRoot) {
    process.env.FUNGU_DATA_POINTER_FILE = join(pointerRoot, ".zcode", "v2", "setting.json");
  } else {
    delete process.env.FUNGU_DATA_POINTER_FILE;
  }
  const dataBaseDir = readBootstrapDataBaseDirFromDisk(settingsFile) ?? funguDefault.dataBaseDir;
  if (dataBaseDir) {
    // 启动早期就把 dataBaseDir 注入进来，避免 logger / crashReporter 先按默认 HOME 建目录，
    // 导致后续再切换到自定义目录时，日志和 crash dump 落在两套路径里。
    setDataBaseDir(dataBaseDir);
  }
  return dataBaseDir;
}
