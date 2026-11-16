/**
 * Daftar perintah Claude CLI untuk menu `/` (T-215). Disimpan di registry kecil di sisi UI
 * supaya `useSlashCommands` bisa menggabungkannya dengan perintah ZCode tanpa menimpa store
 * workspace (satu workspace bisa punya beberapa chat dengan provider berbeda).
 */
import type { ZCodeSlashCommand } from "@zcode/shared";

let daftar: ZCodeSlashCommand[] = [];
const pendengar = new Set<() => void>();

export function aturPerintahClaude(perintah: ZCodeSlashCommand[]): void {
  daftar = perintah;
  for (const cb of pendengar) cb();
}

export function bacaPerintahClaude(): ZCodeSlashCommand[] {
  return daftar;
}

export function langgananPerintahClaude(cb: () => void): () => void {
  pendengar.add(cb);
  return () => pendengar.delete(cb);
}
