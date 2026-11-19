#!/usr/bin/env node
// Fungu pre-push: picks how much to check from what is being pushed (AGENTS.md "Dua jalur kerja").
//   docs  – only docs/, design/ or *.md changed      → clean worktree + stale doc phrases
//   cepat – default (no "(T-123)" commit)            → clean worktree + lint changed files
//                                                       + architecture:check --changed
//   penuh – any "(T-123)" commit, a merge commit, or FUNGU_PUSH_FULL=1
//                                                     → upstream `pnpm run verify:pre-push`
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const ZERO = /^0+$/;
const LINTABLE = /\.(?:[cm]?[jt]sx?)$/;
const DOC_ONLY = (file) => /^(?:docs|design)\//.test(file) || file.endsWith(".md");
const TASK_ID = /\(T-\d+[^)]*\)/;

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const lines = (text) => text.split(/\r?\n/).filter(Boolean);

// Node scripts run with the current node binary (no shell); a string command goes through the shell.
function run(label, command) {
  console.log(`[fungu pre-push] ${label}`);
  const result =
    typeof command === "string"
      ? spawnSync(command, { stdio: "inherit", shell: true })
      : spawnSync(process.execPath, command, { stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`[fungu pre-push] Gagal di: ${label}`);
    process.exit(result.status ?? 1);
  }
}

// Commits about to be pushed: everything reachable from the pushed sha that no remote has yet.
function pushedCommits(stdin) {
  const shas = new Set();
  for (const line of lines(stdin)) {
    const [, localSha, , remoteSha] = line.trim().split(/\s+/);
    if (!localSha || ZERO.test(localSha)) continue;
    const range =
      remoteSha && !ZERO.test(remoteSha) && hasCommit(remoteSha)
        ? [`${remoteSha}..${localSha}`]
        : [localSha, "--not", "--remotes"];
    for (const sha of lines(git("rev-list", ...range))) shas.add(sha);
  }
  return [...shas];
}

function hasCommit(sha) {
  try {
    git("cat-file", "-e", `${sha}^{commit}`);
    return true;
  } catch {
    return false;
  }
}

function chooseMode(commits) {
  if (process.env.FUNGU_PUSH_FULL === "1") return { mode: "penuh", why: "FUNGU_PUSH_FULL=1" };
  for (const sha of commits) {
    if (lines(git("rev-list", "--parents", "-n", "1", sha))[0].split(" ").length > 2)
      return { mode: "penuh", why: `merge commit ${sha.slice(0, 8)}` };
    if (TASK_ID.test(git("log", "-1", "--format=%s", sha)))
      return { mode: "penuh", why: `commit task ${sha.slice(0, 8)}` };
  }
  return null;
}

const changedFiles = (commits) => [
  ...new Set(
    commits.flatMap((sha) => lines(git("diff-tree", "--no-commit-id", "--name-only", "-r", sha))),
  ),
];

function checkCleanWorktree() {
  const dirty = git("status", "--porcelain=v1", "--untracked-files=all");
  if (!dirty) return;
  console.error(
    "[fungu pre-push] Worktree belum bersih. Commit, simpan, atau hapus berkas ini dulu:\n" + dirty,
  );
  process.exit(1);
}

const stdin = process.env.ZCODE_PRE_PUSH_STDIN ?? "";
const commits = pushedCommits(stdin);
const full = chooseMode(commits);

if (full) {
  console.log(`[fungu pre-push] Mode penuh (${full.why}).`);
  run("verify:pre-push (upstream)", "pnpm run verify:pre-push");
  process.exit(0);
}

checkCleanWorktree();
const files = changedFiles(commits);

if (files.length > 0 && files.every(DOC_ONLY)) {
  console.log(`[fungu pre-push] Mode docs (${files.length} berkas).`);
  run("docs:stale-phrases:check", ["scripts/check-stale-doc-phrases.mjs"]);
  process.exit(0);
}

console.log(
  `[fungu pre-push] Mode cepat (${commits.length} commit, ${files.length} berkas). ` +
    "Pemeriksaan lengkap: commit ber-(T-xxx) atau FUNGU_PUSH_FULL=1.",
);
const lintFiles = files.filter((file) => LINTABLE.test(file) && existsSync(file));
for (let i = 0; i < lintFiles.length; i += 80) {
  run(`oxlint (${lintFiles.length} berkas)`, [
    "node_modules/oxlint/bin/oxlint",
    ...lintFiles.slice(i, i + 80),
  ]);
}
run("architecture:check --changed", [
  "scripts/architecture/architecture-check.mjs",
  "check",
  "--changed",
]);
