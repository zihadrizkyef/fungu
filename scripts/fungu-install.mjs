// Fungu: build installer Windows dengan identitas Fungu, lalu (opsional) jalankan installernya.
// Pakai: `pnpm fungu:bundle` (build saja) atau `pnpm fungu:install` (build + pasang).
// Lihat docs/fungu/identitas-dan-isolasi.md.
import { spawn } from "node:child_process";
import { readdir, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = join(repoRoot, "packages", "desktop", "dist");
const shouldInstall = process.argv.includes("--install");
const skipBuild = process.argv.includes("--skip-build");

function run(command, args, env) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(command, args, {
      cwd: repoRoot,
      env: { ...process.env, ...env },
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    child.on("error", rejectRun);
    child.on("exit", (code) =>
      code === 0 ? resolveRun() : rejectRun(new Error(`${command} exited with ${code}`)),
    );
  });
}

async function findNewestInstaller() {
  const names = (await readdir(distDir)).filter(
    (name) => name.startsWith("Fungu-") && name.endsWith(".exe"),
  );
  const withTime = await Promise.all(
    names.map(async (name) => ({ name, time: (await stat(join(distDir, name))).mtimeMs })),
  );
  withTime.sort((a, b) => b.time - a.time);
  return withTime[0] ? join(distDir, withTime[0].name) : null;
}

if (process.platform !== "win32") {
  console.error("fungu-install: saat ini hanya untuk Windows.");
  process.exit(1);
}

// tar milik Git Bash membaca "D:/..." sebagai host remote ("Cannot connect to D: resolve failed"),
// jadi tar.exe bawaan Windows (System32) harus didahulukan di PATH saat build.
const system32 = join(process.env.SystemRoot || "C:\\Windows", "System32");
const pathKey = Object.keys(process.env).find((key) => key.toLowerCase() === "path") ?? "PATH";

if (!skipBuild) {
  await run("pnpm", ["bundle:desktop", "--os", "win", "--arch", "x64"], {
    FUNGU_PRODUCT_IDENTITY: "1",
    ZCODE_ENV: "production",
    // Auto-update Fungu butuh flag build ini; feed-nya sudah dibakar dari konstanta flavor fungu.
    ZCODE_AUTO_UPDATE: "1",
    [pathKey]: `${system32};${process.env[pathKey] ?? ""}`,
  });
}

const installer = await findNewestInstaller();
if (!installer) {
  console.error(`fungu-install: installer Fungu-*.exe tidak ditemukan di ${distDir}`);
  process.exit(1);
}
console.log(`fungu-install: installer ${installer}`);

if (shouldInstall) {
  // Mode senyap memasang ke lokasi sebelumnya (atau %LOCALAPPDATA%\Programs\Fungu Desktop).
  await run(`"${installer}"`, ["/S"], {});
  console.log("fungu-install: Fungu terpasang.");
}
