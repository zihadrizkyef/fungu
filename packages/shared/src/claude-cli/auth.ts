/**
 * Pembacaan keluaran `claude --version`, `claude auth status`, dan `claude auth login`.
 * Murni: tidak ada proses atau berkas. Hanya field yang dibutuhkan yang dibaca; token dan
 * data akun (email, org) sengaja tidak pernah masuk ke hasil (K-03).
 */
import type { StatusLoginClaude } from "./contract.js";

/** Ambil nomor versi dari keluaran `claude --version` (mis. "2.1.325 (Claude Code)"). */
export function parseVersiClaude(keluaran: string): string | null {
  const cocok = /\b(\d+\.\d+\.\d+)\b/.exec(keluaran);
  return cocok?.[1] ?? null;
}

/**
 * Baca keluaran JSON `claude auth status`. Hanya `loggedIn` dan `loginExpiresAt` yang dipakai.
 * `sekarang` (ms) dipakai untuk menilai kedaluwarsa; default waktu saat ini.
 */
export function parseStatusLoginClaude(
  keluaran: string,
  sekarang: number = Date.now(),
): StatusLoginClaude {
  let mentah: unknown;
  try {
    mentah = JSON.parse(keluaran);
  } catch {
    return { status: "tidak-diketahui" };
  }
  if (typeof mentah !== "object" || mentah === null || Array.isArray(mentah)) {
    return { status: "tidak-diketahui" };
  }
  const objek = mentah as Record<string, unknown>;
  if (objek.loggedIn === false) return { status: "belum-login" };
  if (objek.loggedIn !== true) return { status: "tidak-diketahui" };

  const waktu = typeof objek.loginExpiresAt === "string" ? Date.parse(objek.loginExpiresAt) : NaN;
  if (Number.isNaN(waktu)) return { status: "sudah-login", kedaluwarsaPada: null };
  const kedaluwarsaPada = new Date(waktu).toISOString();
  if (waktu <= sekarang) return { status: "kedaluwarsa", kedaluwarsaPada };
  return { status: "sudah-login", kedaluwarsaPada };
}

/** Tautan sign-in dari keluaran `claude auth login` (dicetak bila browser tidak terbuka sendiri). */
export function tautanLoginClaude(keluaran: string): string | null {
  const cocok = /https:\/\/[^\s"'<>]+/.exec(keluaran);
  return cocok ? cocok[0] : null;
}
