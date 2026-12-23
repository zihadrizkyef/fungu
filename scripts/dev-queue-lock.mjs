// Fungu: aturan lock Fungu Dev yang dipakai scripts/dev-desktop-queue.mjs.
// Dipisah dari skrip utama supaya aturan "basi", hapus-lock komparatif, dan parsing mode
// bisa diuji tanpa menjalankan dev. Lihat docs/fungu/dev-queue.md.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

// Lock tanpa proses hidup, atau lebih tua dari ini, dianggap basi (mis. TaskStop membunuh
// wrapper tanpa sempat melepas lock).
export const DEFAULT_STALE_LOCK_MAX_AGE_MS = 12 * 60 * 60 * 1_000;

const QUEUE_FLAG_MODES = ["check", "status", "stop"];

export function resolveLockFile(env = process.env) {
  return env.FUNGU_DEV_LOCK_FILE?.trim() || join(homedir(), ".fungu-dev", "dev-instance.lock");
}

export function parseQueueArgs(argv = process.argv.slice(2)) {
  const flags = new Set(argv.filter((arg) => arg.startsWith("--")));
  const requested = QUEUE_FLAG_MODES.filter((mode) => flags.has(`--${mode}`));
  if (requested.length > 1) {
    throw new Error(
      `Pilih salah satu mode: ${requested.map((mode) => `--${mode}`).join(", ")}`,
    );
  }
  return { mode: requested[0] ?? "run", force: flags.has("--force"), argv };
}

export function readLockFile(lockFile) {
  if (!existsSync(lockFile)) {
    return null;
  }
  try {
    const parsed = JSON.parse(readFileSync(lockFile, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { corrupt: true };
    }
    return parsed;
  } catch {
    return { corrupt: true };
  }
}

export function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM = proses ada tapi bukan milik kita; tetap dianggap hidup.
    return error?.code === "EPERM";
  }
}

export function isStaleLock(lock, maxAgeMs = DEFAULT_STALE_LOCK_MAX_AGE_MS) {
  if (!lock || lock.corrupt) {
    return true;
  }
  if (!isProcessAlive(lock.pid)) {
    return true;
  }
  const startedAt = Date.parse(lock.startedAt ?? "");
  if (!Number.isFinite(startedAt)) {
    return true;
  }
  return Date.now() - startedAt > maxAgeMs;
}

function normalizePath(value) {
  return String(value ?? "")
    .toLowerCase()
    .replaceAll("\\", "/");
}

// Sebelum membunuh PID dari lock, pastikan prosesnya memang wrapper antrean yang menulis lock itu,
// bukan proses lain yang memakai ulang PID-nya.
// Bug: `pnpm dev:desktop:queue` menjalankan `node scripts/dev-desktop-queue.mjs` (path relatif),
// jadi worktree tidak pernah ada di command line dan --stop selalu menolak. Buktinya kini waktu
// mulai: penulis lock sudah hidup saat lock ditulis, sedangkan PID pakai ulang lahir sesudahnya.
export function isQueueOwnerProcess(lock, { commandLine, startedAtMs }) {
  const normalized = normalizePath(commandLine);
  if (!normalized.includes("dev-desktop-queue.mjs")) {
    return false;
  }
  const root = normalizePath(lock.worktree);
  if (root !== "" && normalized.includes(root)) {
    return true;
  }
  const lockedAtMs = Date.parse(lock.startedAt ?? "");
  return (
    Number.isFinite(startedAtMs) && Number.isFinite(lockedAtMs) && startedAtMs <= lockedAtMs
  );
}

export function tryCreateLockFile(lockFile, payload) {
  mkdirSync(dirname(lockFile), { recursive: true });
  try {
    // Flag "wx": hanya satu proses yang boleh membuat berkas ini.
    writeFileSync(lockFile, JSON.stringify(payload, null, 2), { flag: "wx" });
    return true;
  } catch (error) {
    if (error?.code === "EEXIST") {
      return false;
    }
    throw error;
  }
}

function sameLockOwner(current, expected) {
  if (!current || !expected) {
    return false;
  }
  if (current.corrupt || expected.corrupt) {
    return Boolean(current.corrupt && expected.corrupt);
  }
  return current.pid === expected.pid && current.startedAt === expected.startedAt;
}

// Hapus lock hanya bila isinya masih sama dengan yang sudah dibaca pemanggil. Tanpa
// pembandingan ini, dua penunggu yang sama-sama melihat lock basi bisa menghapus lock baru
// milik pemenang race `wx`.
export function removeLockFileIfMatches(lockFile, expected) {
  const current = readLockFile(lockFile);
  if (!current) {
    return true;
  }
  if (!sameLockOwner(current, expected)) {
    return false;
  }
  rmSync(lockFile, { force: true });
  return true;
}
