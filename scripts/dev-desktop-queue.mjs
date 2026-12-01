// Fungu: satu Fungu Dev saja dalam satu waktu (docs/fungu/identitas-dan-isolasi.md).
// Alasan: `pnpm dev:desktop` memakai port Vite 5174 dengan strictPort, profil Electron
// `%APPDATA%\Fungu Dev`, dan data root `~/.fungu-dev`. Dua instance sekaligus: instance kedua
// mati di langkah Vite (port dipakai) dan `concurrently -k` mematikan seluruh proses dev,
// sementara data root yang sama membuat sesi/proyek saling mengotori.
// Skrip ini memegang lock per-user supaya agen/terminal mengantri, bukan menabrak.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const lockFile =
  process.env.FUNGU_DEV_LOCK_FILE?.trim() || join(homedir(), ".fungu-dev", "dev-instance.lock");
// Port harus sama dengan packages/desktop/vite.config.ts (port 5174, strictPort).
const VITE_PORT = 5174;
const pollIntervalMs = 5_000;
const announceIntervalMs = 30_000;
// Lock tanpa proses hidup, atau lebih tua dari ini, dianggap basi (mis. TaskStop membunuh
// wrapper tanpa sempat melepas lock).
const staleLockMaxAgeMs = 12 * 60 * 60 * 1_000;
const waitTimeoutMs = Number.parseInt(process.env.FUNGU_DEV_QUEUE_WAIT_MS ?? "", 10);
const waitForever = waitTimeoutMs === 0;
const effectiveWaitMs = Number.isFinite(waitTimeoutMs) ? waitTimeoutMs : 2 * 60 * 60 * 1_000;
const checkOnly = process.argv.includes("--check");

function probeHttpUrl(url) {
  return new Promise((resolveProbe) => {
    const req = request(url, { method: "HEAD", timeout: 1_000 }, (res) => {
      res.resume();
      resolveProbe(true);
    });
    req.on("timeout", () => {
      req.destroy(new Error("timeout"));
    });
    req.on("error", () => {
      resolveProbe(false);
    });
    req.end();
  });
}

async function isViteDevServerListening() {
  const urls = [
    `http://localhost:${VITE_PORT}`,
    `http://127.0.0.1:${VITE_PORT}`,
    `http://[::1]:${VITE_PORT}`,
  ];
  for (const url of urls) {
    if (await probeHttpUrl(url)) {
      return true;
    }
  }
  return false;
}

function isProcessAlive(pid) {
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

function readLock() {
  if (!existsSync(lockFile)) {
    return null;
  }
  try {
    return JSON.parse(readFileSync(lockFile, "utf8"));
  } catch {
    return { corrupt: true };
  }
}

function isStale(lock) {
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
  return Date.now() - startedAt > staleLockMaxAgeMs;
}

function describeHolder(lock) {
  if (!lock || lock.corrupt) {
    return "instance manual tanpa lock (bukan dari dev:desktop:queue)";
  }
  return `pid ${lock.pid} · ${lock.worktree ?? "worktree tidak tercatat"} · sejak ${lock.startedAt}`;
}

function tryAcquire() {
  mkdirSync(dirname(lockFile), { recursive: true });
  const payload = JSON.stringify(
    {
      pid: process.pid,
      worktree: repoRoot,
      startedAt: new Date().toISOString(),
      host: process.env.COMPUTERNAME ?? process.env.HOSTNAME ?? "unknown",
    },
    null,
    2,
  );
  try {
    // flag "wx": hanya satu proses yang boleh membuat berkas ini.
    writeFileSync(lockFile, payload, { flag: "wx" });
    return true;
  } catch (error) {
    if (error?.code === "EEXIST") {
      return false;
    }
    throw error;
  }
}

function releaseLock() {
  const lock = readLock();
  if (!lock || lock.pid !== process.pid) {
    return;
  }
  rmSync(lockFile, { force: true });
}

async function acquireLock() {
  const deadline = waitForever ? Number.POSITIVE_INFINITY : Date.now() + effectiveWaitMs;
  let lastAnnounceAt = 0;
  for (;;) {
    const lock = readLock();
    const portBusy = await isViteDevServerListening();

    if (!portBusy && tryAcquire()) {
      return true;
    }

    if (lock && isStale(lock)) {
      // Pemilik lama sudah mati / terlalu tua: klaim ulang. Kalau ada instance manual yang
      // tidak memakai lock tapi masih memegang port, putaran berikutnya tetap menunggu.
      rmSync(lockFile, { force: true });
      continue;
    }

    const now = Date.now();
    if (now - lastAnnounceAt >= announceIntervalMs || lastAnnounceAt === 0) {
      lastAnnounceAt = now;
      console.log(`[dev-queue] Fungu Dev sedang dipakai: ${describeHolder(lock)}. Menunggu...`);
      console.log(
        `[dev-queue] Lock: ${lockFile}. Uji harus dari worktree pemilik perubahan; hentikan dev lama dulu.`,
      );
    }

    if (now >= deadline) {
      const waitLabel =
        effectiveWaitMs < 60_000
          ? `${Math.round(effectiveWaitMs / 1_000)} detik`
          : `${Math.round(effectiveWaitMs / 60_000)} menit`;
      console.error(
        `[dev-queue] Batas tunggu ${waitLabel} habis; Fungu Dev masih dipakai (${describeHolder(lock)}).`,
      );
      return false;
    }
    await sleep(pollIntervalMs);
  }
}

function forwardSignalToChild(child, signal) {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  if (process.platform === "win32") {
    // Windows 不会把信号传给整棵进程树；taskkill /T 才能收掉 concurrently/Electron/Host。
    spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    });
    return;
  }
  child.kill(signal);
}

if (!(await acquireLock())) {
  process.exit(1);
}
if (checkOnly) {
  console.log(`[dev-queue] Lock tersedia dan bisa diambil: ${lockFile}`);
  releaseLock();
  process.exit(0);
}

console.log(`[dev-queue] Lock dipegang. Worktree: ${repoRoot}`);
console.log(
  `[dev-queue] Data root bersama: ~/.fungu-dev (lihat docs/fungu/identitas-dan-isolasi.md)`,
);

const child = spawn(
  process.execPath,
  [resolve(repoRoot, "scripts/dev-desktop-env.mjs"), "production"],
  {
    cwd: repoRoot,
    stdio: "inherit",
    env: process.env,
  },
);

let released = false;
function releaseOnce() {
  if (released) {
    return;
  }
  released = true;
  releaseLock();
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.once(signal, () => {
    forwardSignalToChild(child, signal);
  });
}
process.on("exit", releaseOnce);

child.on("error", (error) => {
  console.error(`[dev-queue] Gagal menjalankan Fungu Dev: ${error.message}`);
  releaseOnce();
  process.exit(1);
});

child.on("close", (code, signal) => {
  releaseOnce();
  process.exit(code ?? (signal ? 1 : 0));
});
