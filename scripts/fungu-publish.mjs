// Fungu: publish rilis terbaru tanpa jendela terminal (docs/fungu/pembaruan-otomatis.md §Publish lewat agen).
// Pakai: `pnpm fungu:publish` (mulai lalu tunggu hasil), `--status` (cek saja), `--dry-run` (build tanpa publish).
import { spawn } from "node:child_process";
import { mkdir, open, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { HEARTBEAT_INTERVAL_MS, isPublishRunning } from "./fungu-publish-status.mjs";

const scriptPath = fileURLToPath(import.meta.url);
const releaseScript = join(dirname(scriptPath), "fungu-rilis-sekali-klik.ps1");
const root = join(homedir(), "Documents", "Claude", "Fungu-worktrees");
const logPath = join(root, "_rilis.log");
const statusPath = join(root, "_rilis-status.json");
const dryRun = process.argv.includes("--dry-run");
const buildModeFlag = "--agent-build-mode=";

function isPidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function readStatus() {
  try {
    return JSON.parse(await readFile(statusPath, "utf8"));
  } catch {
    return null;
  }
}

async function writeStatus(status) {
  const temporaryPath = `${statusPath}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(status, null, 2)}\n`, "utf8");
  await rename(temporaryPath, statusPath);
}

const isRunning = (status) => isPublishRunning(status, { now: Date.now(), isPidAlive });

async function printLogTail(lineCount) {
  const text = await readFile(logPath, "utf8").catch(() => "");
  console.log(text.trimEnd().split(/\r?\n/).slice(-lineCount).join("\n"));
}

// Proses latar: menjalankan skrip rilis, menulis log lengkap, lalu mencatat hasilnya.
async function runWorker() {
  const buildModeArg = process.argv.find((arg) => arg.startsWith(buildModeFlag));
  if (buildModeArg) {
    process.env.ZCODE_DESKTOP_AGENT_BUILD_MODE = buildModeArg.slice(buildModeFlag.length);
  }
  const log = await open(logPath, "w");
  const status = { state: "running", pid: process.pid, dryRun, startedAt: Date.now() };
  const beat = () => writeStatus({ ...status, heartbeatAt: Date.now() });
  await beat();
  let pendingBeat = Promise.resolve();
  const timer = setInterval(() => {
    // Heartbeat yang gagal sekali (mis. berkas sedang dibaca) tidak boleh mematikan rilis.
    pendingBeat = pendingBeat.then(beat).catch(() => {});
  }, HEARTBEAT_INTERVAL_MS);

  const args = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", releaseScript, "-NoTranscript"];
  if (dryRun) args.push("-DryRun");
  const exitCode = await new Promise((resolveExit) => {
    const child = spawn("powershell.exe", args, {
      stdio: ["ignore", log.fd, log.fd],
      windowsHide: true,
    });
    child.on("error", async (error) => {
      await log.write(`${error.message}\n`);
      resolveExit(1);
    });
    child.on("exit", (code) => resolveExit(code ?? 1));
  });

  clearInterval(timer);
  await pendingBeat;
  await log.close();
  await writeStatus({
    ...status,
    state: exitCode === 0 ? "success" : "failed",
    exitCode,
    finishedAt: Date.now(),
  });
}

// Lewat WMI supaya prosesnya bukan anak sesi agen (tidak ikut mati saat sesi berganti) dan
// konsolnya dibuat dengan SW_HIDE; semua proses build mewarisi konsol tersembunyi itu.
async function startWorker() {
  const commandLine = [process.execPath, scriptPath].map((part) => `"${part}"`);
  commandLine.push("--worker");
  if (dryRun) commandLine.push("--dry-run");
  // Proses WMI tidak mewarisi env pemanggil, jadi mode build diteruskan sebagai argumen.
  const buildMode = process.env.ZCODE_DESKTOP_AGENT_BUILD_MODE;
  if (buildMode === "pnpm" || buildMode === "turbo") commandLine.push(`${buildModeFlag}${buildMode}`);
  const command = [
    "$ErrorActionPreference = 'Stop'",
    "$startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }",
    "$result = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $env:FUNGU_PUBLISH_COMMAND; ProcessStartupInformation = $startup }",
    "if ($result.ReturnValue -ne 0) { throw \"Win32_Process.Create gagal: $($result.ReturnValue)\" }",
  ].join("; ");
  await new Promise((resolveStart, rejectStart) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-Command", command], {
      env: { ...process.env, FUNGU_PUBLISH_COMMAND: commandLine.join(" ") },
      stdio: ["ignore", "inherit", "inherit"],
      windowsHide: true,
    });
    child.on("error", rejectStart);
    child.on("exit", (code) =>
      code === 0 ? resolveStart() : rejectStart(new Error(`gagal memulai proses latar (${code})`)),
    );
  });
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (await readStatus()) return;
    await delay(500);
  }
  throw new Error("proses latar tidak melapor dalam 30 detik");
}

async function report(status) {
  if (isRunning(status)) {
    const minutes = Math.round((Date.now() - status.startedAt) / 60_000);
    console.log(`fungu-publish: masih berjalan (${minutes} menit). Log: ${logPath}`);
    return;
  }
  if (status?.state === "success") {
    await printLogTail(3);
    console.log("fungu-publish: selesai.");
    return;
  }
  if (!status) {
    console.log("fungu-publish: belum pernah dijalankan.");
    return;
  }
  await printLogTail(40);
  const reason = status.state === "failed" ? `exit ${status.exitCode}` : "proses berhenti mendadak";
  console.error(`fungu-publish: GAGAL (${reason}). Log: ${logPath}`);
  process.exitCode = 1;
}

if (process.platform !== "win32") {
  console.error("fungu-publish: saat ini hanya untuk rilis Windows.");
  process.exitCode = 1;
} else if (process.argv.includes("--worker")) {
  await runWorker();
} else if (process.argv.includes("--status")) {
  await report(await readStatus());
} else {
  await mkdir(root, { recursive: true });
  if (isRunning(await readStatus())) {
    console.log("fungu-publish: rilis sudah berjalan; menunggu hasilnya.");
  } else {
    await rm(statusPath, { force: true });
    await startWorker();
    console.log(`fungu-publish: berjalan di latar tanpa jendela. Log: ${logPath}`);
  }
  while (isRunning(await readStatus())) await delay(3_000);
  await report(await readStatus());
}
