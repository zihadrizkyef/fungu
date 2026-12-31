// Fungu: sidik jari isi dependensi yang di-patch, untuk kunci cache turbo.
// Cache turbo dipakai bersama semua git worktree, sedangkan node_modules tiap worktree bisa berbeda:
// pnpm pernah meninggalkan paket tanpa patch walaupun lockfile-nya sama. Tanpa sidik jari ini, hasil
// build dari worktree seperti itu bisa terambil saat rilis. Lihat docs/fungu/percepat-build.md.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const PATCHED_FILE_RE = /^\+\+\+ b\/(.+?)\r?$/gm;

export async function fingerprintPatchedDependencies(repoRoot) {
  const { pnpm } = JSON.parse(await readFile(join(repoRoot, "package.json"), "utf8"));
  const hash = createHash("sha256");
  for (const [spec, patchPath] of Object.entries(pnpm?.patchedDependencies ?? {}).sort()) {
    const packageName = spec.slice(0, spec.lastIndexOf("@"));
    const patch = await readFile(join(repoRoot, patchPath), "utf8");
    for (const [, filePath] of patch.matchAll(PATCHED_FILE_RE)) {
      const installedPath = join(repoRoot, "node_modules", packageName, filePath);
      const content = await readFile(installedPath).catch((error) => {
        if (error.code === "ENOENT") return "missing";
        throw error;
      });
      hash.update(`${spec}\0${filePath}\0`).update(content).update("\0");
    }
  }
  return hash.digest("hex");
}
