#!/usr/bin/env node
// Cek berkas patch Fungu terhadap daftar di docs/FORK.md.
// Pakai: node scripts/check-fork-patch-files.mjs [--list] [--base <ref>]
// --list: cetak pola berkas patch (dipakai saat menyelesaikan konflik merge).
// Default: bandingkan HEAD dengan pangkal upstream, lalu laporkan berkas kode
// Fungu yang belum tercatat di daftar patch (keluar dengan kode 1 bila ada).

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const git = (...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }).trim();

function parseArgs(argv) {
  const options = { list: false, base: "" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--list") options.list = true;
    else if (arg === "--base") options.base = argv[++i] ?? "";
    else if (arg === "--help") {
      console.log("Pakai: node scripts/check-fork-patch-files.mjs [--list] [--base <ref>]");
      process.exit(0);
    } else throw new Error(`Argumen tidak dikenal: ${arg}`);
  }
  if (!options.base && !options.list) options.base = git("merge-base", "HEAD", "upstream/main");
  if (options.base && !/^[\w./^~-]+$/u.test(options.base))
    throw new Error(`Ref tidak valid: ${options.base}`);
  return options;
}

function expandBraces(token) {
  const match = /\{([^{}]+)\}/u.exec(token);
  if (!match) return [token];
  return match[1]
    .split(",")
    .flatMap((option) =>
      expandBraces(
        token.slice(0, match.index) + option + token.slice(match.index + match[0].length),
      ),
    );
}

function readPatchPatterns() {
  const lines = readFileSync(resolve(root, "docs/FORK.md"), "utf8").split(/\r?\n/u);
  const start = lines.findIndex((line) => line.startsWith("## Daftar berkas patch Fungu"));
  if (start < 0) throw new Error("docs/FORK.md tidak punya bagian 'Daftar berkas patch Fungu'");
  const end = lines.findIndex((line, index) => index > start && /^##\s/u.test(line));
  const body = end < 0 ? lines.slice(start + 1) : lines.slice(start + 1, end);
  const patterns = new Set();
  for (const line of body) {
    if (!line.startsWith("|")) continue;
    const cell = line.split("|")[1] ?? "";
    for (const match of cell.matchAll(/`([^`]+)`/gu)) {
      for (const expanded of expandBraces(match[1])) {
        const pattern = expanded.replace(/…/gu, "*").trim();
        if (pattern) patterns.add(pattern);
      }
    }
  }
  return [...patterns].sort();
}

function toMatcher(pattern) {
  const body = pattern
    .split("*")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"))
    .join(".*");
  return new RegExp(`(?:^|/)[^/]*${body}$`, "u");
}

function scopedFiles(base) {
  const upstreamRoot = new Set(git("ls-tree", "--name-only", "upstream/main").split(/\r?\n/u));
  return git("diff", "--name-only", `${base}..HEAD`, "--")
    .split(/\r?\n/u)
    .filter(
      (file) =>
        file &&
        (/^(?:apps|packages)\//u.test(file) || (!file.includes("/") && upstreamRoot.has(file))),
    );
}

try {
  const options = parseArgs(process.argv.slice(2));
  const patterns = readPatchPatterns();
  if (options.list) {
    console.log(patterns.join("\n"));
  } else {
    const matchers = patterns.map(toMatcher);
    const scoped = scopedFiles(options.base);
    const uncovered = scoped.filter((file) => !matchers.some((matcher) => matcher.test(file)));
    console.log(
      `Pangkal: ${options.base} · pola patch: ${patterns.length} · berkas kode Fungu: ${scoped.length}`,
    );
    if (uncovered.length) {
      console.log("Berkas kode Fungu yang belum tercatat di docs/FORK.md:");
      for (const file of uncovered) console.log(`  ${file}`);
      process.exitCode = 1;
    } else {
      console.log("Semua berkas kode Fungu sudah tercatat di daftar patch.");
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
