// Fungu: rilis installer ke GitHub Releases supaya auto-update Fungu menemukan versi baru.
// Pakai: `pnpm fungu:release` (build + buat release) atau `pnpm fungu:release --dry-run` (build + validasi).
// Lihat docs/fungu/pembaruan-otomatis.md.
import { spawn } from "node:child_process";
import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { nextFunguVersion } from "./fungu-version.mjs";
import { quoteArgsForWindowsShell } from "./spawn-command.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = join(repoRoot, "packages", "desktop", "dist");
const dryRun = process.argv.includes("--dry-run");
const skipBuild = process.argv.includes("--skip-build");
const versionFlagIndex = process.argv.indexOf("--version");
const requestedVersion =
  versionFlagIndex >= 0 ? (process.argv[versionFlagIndex + 1] ?? "").trim() : "";

function run(command, args, env = {}) {
  return new Promise((resolveRun, rejectRun) => {
    // shell:true 只按空格拼接参数（Node DEP0190）；`--title Fungu 4.0.2` 会被拆成
    // `Fungu` + `4.0.2`，gh 把后半个当 asset 通配符并报 "no matches found for `4.0.2`"。
    // 原因与修复同 scripts/dev-desktop-env.mjs：Windows 下先按 cmd.exe 规则补引号。
    const spawnArgs =
      process.platform === "win32" ? quoteArgsForWindowsShell(args) : args;
    const child = spawn(command, spawnArgs, {
      cwd: repoRoot,
      env: { ...process.env, ...env },
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    child.on("error", rejectRun);
    child.on("exit", (code) =>
      code === 0
        ? resolveRun()
        : rejectRun(new Error(`${command} ${args.join(" ")} exited with ${code}`)),
    );
  });
}

function runCapture(command, args) {
  return new Promise((resolveRun, rejectRun) => {
    const spawnArgs =
      process.platform === "win32" ? quoteArgsForWindowsShell(args) : args;
    const child = spawn(command, spawnArgs, {
      cwd: repoRoot,
      stdio: ["ignore", "pipe", "pipe"],
      shell: process.platform === "win32",
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", rejectRun);
    child.on("exit", (code) =>
      code === 0
        ? resolveRun(stdout)
        : rejectRun(new Error(`${command} ${args.join(" ")} exited with ${code}: ${stderr}`)),
    );
  });
}

async function readYamlVersion(filePath) {
  const text = await readFile(filePath, "utf8");
  const match = text.match(/^version:\s*(\S+)\s*$/m);
  return match?.[1] ?? null;
}

async function findArtifact(prefix, suffix) {
  const names = (await readdir(distDir)).filter(
    (name) => name.startsWith(prefix) && name.endsWith(suffix),
  );
  const withTime = await Promise.all(
    names.map(async (name) => ({ name, time: (await stat(join(distDir, name))).mtimeMs })),
  );
  withTime.sort((a, b) => b.time - a.time);
  return withTime[0] ? join(distDir, withTime[0].name) : null;
}

if (process.platform !== "win32") {
  console.error("fungu-release: saat ini hanya untuk rilis Windows.");
  process.exit(1);
}

// tar milik Git Bash membaca "D:/..." sebagai host remote ("Cannot connect to D: resolve failed"),
// jadi tar.exe bawaan Windows (System32) harus didahulukan di PATH saat build.
const system32 = join(process.env.SystemRoot || "C:\\Windows", "System32");
const pathKey = Object.keys(process.env).find((key) => key.toLowerCase() === "path") ?? "PATH";

const rootPackage = JSON.parse(await readFile(join(repoRoot, "package.json"), "utf8"));
const rootPackageLockPath = join(repoRoot, "package-lock.json");

if (requestedVersion) {
  // `auto`: level semver dihitung dari commit sejak tag rilis versi sekarang.
  const nextVersion =
    requestedVersion === "auto"
      ? nextFunguVersion(
          rootPackage.version,
          (
            await runCapture("git", ["log", `v${rootPackage.version}..HEAD`, "-z", "--format=%B"])
          ).split("\0"),
        )
      : requestedVersion;
  // Versi dipakai build-meta (extraMetadata.version) dan dicek test engineering lewat package-lock.
  if (!/^\d+\.\d+\.\d+$/.test(nextVersion)) {
    console.error(`fungu-release: --version harus semver stabil, mis. 4.0.1 (sekarang "${nextVersion}")`);
    process.exit(1);
  }
  rootPackage.version = nextVersion;
  await writeFile(
    join(repoRoot, "package.json"),
    `${JSON.stringify(rootPackage, null, 2)}\n`,
    "utf8",
  );
  const packageLock = JSON.parse(await readFile(rootPackageLockPath, "utf8"));
  packageLock.version = nextVersion;
  if (packageLock.packages?.[""]) packageLock.packages[""].version = nextVersion;
  await writeFile(rootPackageLockPath, `${JSON.stringify(packageLock, null, 2)}\n`, "utf8");
  console.log(`fungu-release: versi root diubah ke ${nextVersion}.`);
  console.log("Langkah berikutnya: commit + push, lalu jalankan `pnpm fungu:release`.");
  process.exit(0);
}

const version = String(rootPackage.version ?? "").trim();
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(
    `fungu-release: versi root package.json harus semver stabil (sekarang "${version}"). ` +
      "Naikkan versi sebelum rilis.",
  );
  process.exit(1);
}

if (!skipBuild) {
  await run("pnpm", ["bundle:desktop", "--os", "win", "--arch", "x64"], {
    FUNGU_PRODUCT_IDENTITY: "1",
    ZCODE_ENV: "production",
    // Wajib agar build memuat alur auto-update (build-time capability).
    ZCODE_AUTO_UPDATE: "1",
    // Build agent lewat cache turbo; isi "pnpm" untuk build penuh tanpa cache.
    ZCODE_DESKTOP_AGENT_BUILD_MODE: process.env.ZCODE_DESKTOP_AGENT_BUILD_MODE ?? "turbo",
    [pathKey]: `${system32};${process.env[pathKey] ?? ""}`,
  });
}

const installer = await findArtifact(`Fungu-${version}-`, ".exe");
const blockmap = installer ? `${installer}.blockmap` : null;
const latestYml = join(distDir, "latest.yml");

if (!installer) {
  console.error(`fungu-release: installer Fungu-${version}-*.exe tidak ditemukan di ${distDir}`);
  process.exit(1);
}
for (const required of [blockmap, latestYml]) {
  try {
    await stat(required);
  } catch {
    console.error(`fungu-release: aset wajib tidak ditemukan: ${required}`);
    process.exit(1);
  }
}

const manifestVersion = await readYamlVersion(latestYml);
if (manifestVersion !== version) {
  console.error(
    `fungu-release: latest.yml versi "${manifestVersion}" tidak cocok dengan package.json "${version}". ` +
      "Hapus dist/ lalu build ulang (build-meta bisa memakai metadata lama).",
  );
  process.exit(1);
}

const assets = [installer, blockmap, latestYml];
console.log(`fungu-release: versi ${version}`);
for (const asset of assets) console.log(`  - ${asset}`);

if (dryRun) {
  console.log("fungu-release: dry-run selesai, GitHub tidak disentuh.");
  process.exit(0);
}

const tag = `v${version}`;

// GitHub membuat tag di HEAD origin; pastikan sumber rilis bersih dan sudah ter-push.
const status = await runCapture("git", ["status", "--porcelain"]);
if (status.trim()) {
  console.error("fungu-release: worktree kotor. Commit + push dulu sebelum membuat release.");
  process.exit(1);
}
const head = (await runCapture("git", ["rev-parse", "HEAD"])).trim();
const originMain = (await runCapture("git", ["rev-parse", "origin/main"])).trim();
if (head !== originMain) {
  console.error(
    `fungu-release: HEAD (${head.slice(0, 8)}) belum sama dengan origin/main (${originMain.slice(0, 8)}). ` +
      "Push dulu agar tag rilis menunjuk kode yang benar.",
  );
  process.exit(1);
}

// Repo git ini punya remote `upstream` (zai-org/ZCode); tanpa `--repo`, gh memilih upstream
// dan rilis mendarat di repo yang salah (gejalanya: "workflow scope may be required").
// Owner/nama repo diambil dari remote origin supaya selalu repo Fungu.
const originUrl = (await runCapture("git", ["remote", "get-url", "origin"])).trim();
const repoMatch = originUrl.match(/github\.com[:/]+([^/]+)\/([^/]+?)(?:\.git)?$/);
if (!repoMatch) {
  console.error(`fungu-release: tidak bisa menebak repo GitHub dari origin "${originUrl}".`);
  process.exit(1);
}
const repoSlug = `${repoMatch[1]}/${repoMatch[2]}`;

try {
  await run("gh", [
    "release",
    "create",
    tag,
    ...assets,
    "--repo",
    repoSlug,
    "--title",
    `Fungu ${version}`,
    "--generate-notes",
  ]);
} catch (error) {
  console.error(
    `fungu-release: gagal membuat release ${tag} di ${repoSlug}. ` +
      "Pastikan `gh auth status` berhasil, tag belum ada, dan commit versi sudah di-push ke origin.",
  );
  throw error;
}
console.log(`fungu-release: release ${tag} dibuat dan aset diunggah.`);
