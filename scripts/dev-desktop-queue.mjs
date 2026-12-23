// Fungu: satu Fungu Dev saja dalam satu waktu (docs/fungu/identitas-dan-isolasi.md).
// Alasan: `pnpm dev:desktop` memakai port Vite 5174 dengan strictPort, profil Electron
// `%APPDATA%\Fungu Dev`, dan data root `~/.fungu-dev`. Dua instance sekaligus: instance kedua
// mati di langkah Vite (port dipakai) dan `concurrently -k` mematikan seluruh proses dev,
// sementara data root yang sama membuat sesi/proyek saling mengotori.
// Skrip ini memegang lock per-user supaya agen/terminal mengantri, bukan menabrak.
// Mode: (default) antre lalu jalankan dev, --check probe sekali, --status lihat pemegang,
// --stop hentikan dev beserta pohon prosesnya. Kontrak agen: docs/fungu/dev-queue.md.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { request } from "node:http";
import { dirname, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_STALE_LOCK_MAX_AGE_MS,
  isProcessAlive,
  isQueueOwnerProcess,
  isStaleLock,
  parseQueueArgs,
  readLockFile,
  removeLockFileIfMatches,
  resolveLockFile,
  tryCreateLockFile,
} from "./dev-queue-lock.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const lockFile = resolveLockFile();
// Port harus sama dengan packages/desktop/vite.config.ts (port 5174, strictPort).
const VITE_PORT = 5174;
const pollIntervalMs = 5_000;
const announceIntervalMs = 30_000;
const staleLockMaxAgeMs = DEFAULT_STALE_LOCK_MAX_AGE_MS;
const waitTimeoutMs = Number.parseInt(process.env.FUNGU_DEV_QUEUE_WAIT_MS ?? "", 10);
const waitForever = waitTimeoutMs === 0;
const effectiveWaitMs = Number.isFinite(waitTimeoutMs) ? waitTimeoutMs : 2 * 60 * 60 * 1_000;
const stopWaitMs = 20_000;

function currentHost() {
  return process.env.COMPUTERNAME ?? process.env.HOSTNAME ?? "unknown";
}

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

function normalizePath(value) {
  return String(value ?? "")
    .toLowerCase()
    .replaceAll("\\", "/");
}

// Cari PID yang mendengarkan port Vite. Dipakai hanya untuk laporan/--force; instans normal
// dicatat di lock.
function findPortOwnerPid() {
  try {
    if (process.platform === "win32") {
      const output = execFileSync("netstat", ["-ano", "-p", "TCP"], {
        encoding: "utf8",
        timeout: 10_000,
        windowsHide: true,
      });
      for (const line of output.split(/\r?\n/u)) {
        const parts = line.trim().split(/\s+/u);
        if (parts.length < 5 || parts[0] !== "TCP" || parts[3] !== "LISTENING") {
          continue;
        }
        if (parts[1].endsWith(`:${VITE_PORT}`)) {
          const pid = Number.parseInt(parts[4], 10);
          if (Number.isInteger(pid)) {
            return pid;
          }
        }
      }
      return null;
    }
    const output = execFileSync("lsof", ["-ti", `tcp:${VITE_PORT}`, "-sTCP:LISTEN"], {
      encoding: "utf8",
      timeout: 10_000,
    });
    const pid = Number.parseInt(output.trim().split(/\r?\n/u)[0] ?? "", 10);
    return Number.isInteger(pid) ? pid : null;
  } catch {
    return null;
  }
}

function getProcessCommandLine(pid) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return "";
  }
  try {
    if (process.platform === "win32") {
      const output = execFileSync(
        "powershell",
        [
          "-NoLogo",
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`,
        ],
        { encoding: "utf8", timeout: 10_000, windowsHide: true },
      );
      return output.trim();
    }
    return execFileSync("ps", ["-o", "command=", "-p", String(pid)], {
      encoding: "utf8",
      timeout: 10_000,
    }).trim();
  } catch {
    return "";
  }
}

// Waktu mulai proses (epoch ms); null bila tidak terbaca, sehingga --stop menolak.
function getProcessStartedAtMs(pid) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return null;
  }
  try {
    const output =
      process.platform === "win32"
        ? execFileSync(
            "powershell",
            [
              "-NoLogo",
              "-NoProfile",
              "-NonInteractive",
              "-Command",
              `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CreationDate.ToUniversalTime().ToString("o")`,
            ],
            { encoding: "utf8", timeout: 10_000, windowsHide: true },
          )
        : execFileSync("ps", ["-o", "lstart=", "-p", String(pid)], {
            encoding: "utf8",
            timeout: 10_000,
            env: { ...process.env, LC_ALL: "C" },
          });
    const startedAtMs = Date.parse(output.trim());
    return Number.isFinite(startedAtMs) ? startedAtMs : null;
  } catch {
    return null;
  }
}

// Instans manual (tanpa lock) hanya boleh dihentikan dengan --force bila prosesnya jelas dev
// Fungu: hidup di pohon folder Fungu dan menjalankan Vite/dev desktop.
function isFunguDevServerCommandLine(commandLine) {
  const normalized = normalizePath(commandLine);
  const inFunguTree =
    normalized.includes("/fungu/") ||
    normalized.includes("/fungu-worktrees/") ||
    normalized.endsWith("/fungu");
  const isDevServer =
    normalized.includes("vite") ||
    normalized.includes("dev.mjs") ||
    normalized.includes("dev-desktop-env.mjs");
  return inFunguTree && isDevServer;
}

function killProcessTree(pid, signal = "SIGTERM") {
  if (process.platform === "win32") {
    // Windows tidak meneruskan sinyal ke seluruh pohon; taskkill /T yang menutup
    // concurrently/Electron/Host.
    spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    });
    return;
  }
  try {
    process.kill(-pid, signal);
  } catch {
    try {
      process.kill(pid, signal);
    } catch {
      // Proses sudah berhenti.
    }
  }
}

async function waitForPortFree(timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!(await isViteDevServerListening())) {
      return true;
    }
    await sleep(500);
  }
  return !(await isViteDevServerListening());
}

function readLock() {
  return readLockFile(lockFile);
}

function isStale(lock) {
  return isStaleLock(lock, staleLockMaxAgeMs);
}

function formatDuration(ms) {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) {
    return `${Math.max(1, Math.round(ms / 1_000))} detik`;
  }
  if (minutes < 60) {
    return `${minutes} menit`;
  }
  return `${Math.floor(minutes / 60)} jam ${minutes % 60} menit`;
}

function describeHolder(lock) {
  if (!lock || lock.corrupt) {
    return "instance manual tanpa lock (bukan dari dev:desktop:queue)";
  }
  const startedAt = Date.parse(lock.startedAt ?? "");
  const held = Number.isFinite(startedAt)
    ? `, ${formatDuration(Date.now() - startedAt)}`
    : "";
  return `pid ${lock.pid} · ${lock.worktree ?? "worktree tidak tercatat"} · sejak ${
    lock.startedAt ?? "?"
  }${held}`;
}

function tryAcquire() {
  return tryCreateLockFile(lockFile, {
    pid: process.pid,
    worktree: repoRoot,
    startedAt: new Date().toISOString(),
    host: currentHost(),
  });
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
      // Pemilik lama sudah mati / terlalu tua: klaim ulang. Hapus hanya bila isi lock masih
      // sama dengan yang dibaca, supaya penunggu lain yang menang race `wx` tidak kehilangan
      // lock barunya. Kalau ada instance manual tanpa lock yang masih memegang port, putaran
      // berikutnya tetap menunggu.
      removeLockFileIfMatches(lockFile, lock);
      continue;
    }

    const now = Date.now();
    if (now - lastAnnounceAt >= announceIntervalMs || lastAnnounceAt === 0) {
      lastAnnounceAt = now;
      console.log(`[dev-queue] Fungu Dev sedang dipakai: ${describeHolder(lock)}. Menunggu...`);
      console.log(`[dev-queue] Lock: ${lockFile}`);
      console.log(
        "[dev-queue] Bebaskan dengan `pnpm dev:desktop:stop` di worktree pemilik, lalu ulangi. " +
          "Penunggu tidak membunuh dev secara otomatis.",
      );
    }

    if (now >= deadline) {
      const waitLabel =
        effectiveWaitMs < 60_000
          ? `${Math.round(effectiveWaitMs / 1_000)} detik`
          : `${Math.round(effectiveWaitMs / 60_000)} menit`;
      console.error(
        `[dev-queue] Batas tunggu ${waitLabel} habis; Fungu Dev masih dipakai (${describeHolder(
          lock,
        )}).`,
      );
      console.error("[dev-queue] Hentikan pemilik lama dengan `pnpm dev:desktop:stop`.");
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

function printStatus(lock, portBusy, ownerPid) {
  console.log(`[dev-queue] Lock: ${lockFile}`);
  if (!lock) {
    console.log("[dev-queue] Pemilik: tidak ada lock");
  } else if (lock.corrupt) {
    console.log("[dev-queue] Pemilik: lock rusak (akan dianggap basi)");
  } else {
    const alive = isProcessAlive(lock.pid);
    console.log(`[dev-queue] Pemilik: ${describeHolder(lock)} · ${alive ? "proses hidup" : "proses sudah mati (lock basi)"}`);
    if (lock.host) {
      console.log(`[dev-queue] Host: ${lock.host}`);
    }
  }
  if (!portBusy) {
    console.log(`[dev-queue] Port ${VITE_PORT}: bebas`);
  } else {
    const commandLine = ownerPid ? getProcessCommandLine(ownerPid) : "";
    const detail = commandLine ? ` · ${commandLine.slice(0, 160)}` : "";
    console.log(
      `[dev-queue] Port ${VITE_PORT}: dipakai${ownerPid ? ` oleh pid ${ownerPid}` : ""}${detail}`,
    );
  }
  console.log("[dev-queue] Hentikan dengan: pnpm dev:desktop:stop");
}

async function runStatus() {
  const lock = readLock();
  const portBusy = await isViteDevServerListening();
  printStatus(lock, portBusy, portBusy ? findPortOwnerPid() : null);
  return 0;
}

async function runCheck() {
  const lock = readLock();
  const portBusy = await isViteDevServerListening();
  if (!portBusy && (!lock || isStale(lock))) {
    console.log(`[dev-queue] Lock tersedia dan bisa diambil: ${lockFile}`);
    return 0;
  }
  console.log(`[dev-queue] Fungu Dev sedang dipakai: ${describeHolder(lock)}`);
  if (portBusy) {
    console.log(`[dev-queue] Port ${VITE_PORT} juga sedang dipakai.`);
  }
  return 1;
}

async function runStop(force) {
  const lock = readLock();
  if (lock && !lock.corrupt && isProcessAlive(lock.pid)) {
    if (lock.host && lock.host !== currentHost()) {
      console.error(
        `[dev-queue] Lock milik host ${lock.host}, bukan ${currentHost()}; tidak dihentikan dari sini.`,
      );
      return 1;
    }
    const commandLine = getProcessCommandLine(lock.pid);
    const startedAtMs = getProcessStartedAtMs(lock.pid);
    if (!isQueueOwnerProcess(lock, { commandLine, startedAtMs })) {
      console.error(
        `[dev-queue] pid ${lock.pid} tidak terverifikasi sebagai dev-desktop-queue.mjs dari ` +
          `${lock.worktree ?? "worktree tidak tercatat"}${commandLine ? ` (command: ${commandLine.slice(0, 160)})` : ""}.`,
      );
      console.error("[dev-queue] Tidak ada proses yang dihentikan. Periksa dengan --status.");
      return 1;
    }
    console.log(
      `[dev-queue] Menghentikan Fungu Dev (pid ${lock.pid} · ${
        lock.worktree ?? "worktree tidak tercatat"
      })...`,
    );
    killProcessTree(lock.pid);
    const freed = await waitForPortFree(stopWaitMs);
    removeLockFileIfMatches(lockFile, lock);
    if (!freed) {
      console.error(`[dev-queue] Port ${VITE_PORT} masih dipakai setelah proses dihentikan.`);
      return 1;
    }
    console.log("[dev-queue] Fungu Dev berhenti dan lock dilepas.");
    return 0;
  }

  if (lock) {
    const removed = removeLockFileIfMatches(lockFile, lock);
    console.log(
      removed
        ? "[dev-queue] Lock basi/rusak dihapus."
        : "[dev-queue] Lock berubah saat akan dihapus; cek ulang dengan --status.",
    );
  }

  if (!(await isViteDevServerListening())) {
    console.log("[dev-queue] Tidak ada Fungu Dev berjalan.");
    return 0;
  }

  const ownerPid = findPortOwnerPid();
  const commandLine = ownerPid ? getProcessCommandLine(ownerPid) : "";
  if (force && ownerPid && isFunguDevServerCommandLine(commandLine)) {
    console.log(`[dev-queue] Menghentikan instance manual tanpa lock (pid ${ownerPid})...`);
    killProcessTree(ownerPid);
    if (!(await waitForPortFree(stopWaitMs))) {
      console.error(`[dev-queue] Port ${VITE_PORT} masih dipakai setelah proses dihentikan.`);
      return 1;
    }
    console.log("[dev-queue] Port bebas.");
    return 0;
  }

  console.error(
    `[dev-queue] Port ${VITE_PORT} dipakai tanpa lock${
      ownerPid ? ` (pid ${ownerPid})` : ""
    }; tidak dihentikan otomatis.`,
  );
  console.error(
    "[dev-queue] Tutup jendela Fungu Dev / hentikan task dev-nya, lalu ulangi. " +
      "Pakai --force hanya bila yakin proses itu dev Fungu dari repo ini.",
  );
  return 1;
}

let options;
try {
  options = parseQueueArgs(process.argv.slice(2));
} catch (error) {
  console.error(`[dev-queue] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
}

if (options.mode === "status") {
  process.exit(await runStatus());
}
if (options.mode === "check") {
  process.exit(await runCheck());
}
if (options.mode === "stop") {
  process.exit(await runStop(options.force));
}

if (!(await acquireLock())) {
  process.exit(1);
}

console.log(`[dev-queue] Lock dipegang. Worktree: ${repoRoot}`);
console.log(
  `[dev-queue] Data root bersama: ~/.fungu-dev (lihat docs/fungu/identitas-dan-isolasi.md)`,
);
console.log("[dev-queue] Setelah selesai uji: pnpm dev:desktop:stop.");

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
