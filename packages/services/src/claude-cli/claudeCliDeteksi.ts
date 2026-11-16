/**
 * Deteksi binary `claude` di PATH, versinya, dan status login langganan (T-206, K-03).
 * Hanya menjalankan `claude --version` dan `claude auth status`. Token tidak pernah dibaca.
 */
import { execFile } from "node:child_process";
import {
  parseStatusLoginClaude,
  parseVersiClaude,
  type KondisiClaudeCli,
  type StatusLoginClaude,
} from "@zcode/shared/claude-cli";

/** Batas waktu satu perintah `claude` (ms). */
export const BATAS_PERINTAH_MS = 10_000;

/** Hasil satu perintah. `stdout` tetap terisi walau perintah keluar dengan kode galat. */
export interface HasilJalan {
  stdout: string;
  /** Binary tidak ditemukan (ENOENT). */
  tidakAda: boolean;
  /** Perintah berjalan tapi keluar dengan galat. */
  gagal: boolean;
}

export type FungsiJalan = (perintah: string, args: string[]) => Promise<HasilJalan>;

/** Jalankan perintah tanpa shell (aman dari penafsiran karakter khusus). */
export const jalanClaudeAsli: FungsiJalan = (perintah, args) =>
  new Promise((selesai) => {
    execFile(perintah, args, { windowsHide: true, timeout: BATAS_PERINTAH_MS }, (galat, stdout) => {
      selesai({
        stdout: String(stdout ?? ""),
        tidakAda: galat !== null && (galat as NodeJS.ErrnoException).code === "ENOENT",
        gagal: galat !== null,
      });
    });
  });

export interface OpsiDeteksi {
  jalan?: FungsiJalan;
  /** Waktu acuan (ms) untuk menilai kedaluwarsa login. Default: sekarang. */
  sekarang?: number;
}

/** Lokasi `claude` di PATH (`where` di Windows, `which` di sistem lain). `null` bila tidak ada. */
export async function cariLokasiClaude(
  jalan: FungsiJalan = jalanClaudeAsli,
): Promise<string | null> {
  const hasil = await jalan(process.platform === "win32" ? "where" : "which", ["claude"]);
  if (hasil.tidakAda || hasil.gagal) return null;
  const baris = hasil.stdout
    .split(/\r?\n/)
    .map((teks) => teks.trim())
    .find((teks) => teks !== "");
  return baris ?? null;
}

/** Status login dari `claude auth status`. Galat menjalankan perintah = tidak diketahui. */
export async function bacaStatusLoginClaude(opsi: OpsiDeteksi = {}): Promise<StatusLoginClaude> {
  const hasil = await (opsi.jalan ?? jalanClaudeAsli)("claude", ["auth", "status"]);
  if (hasil.tidakAda) return { status: "tidak-diketahui" };
  // Keluaran tetap dibaca walau kode keluarnya galat (CLI menulis JSON saat belum login).
  return parseStatusLoginClaude(hasil.stdout, opsi.sekarang);
}

/** Cek lengkap: binary ada atau tidak, lokasi, versi, dan status login. */
export async function deteksiClaudeCli(opsi: OpsiDeteksi = {}): Promise<KondisiClaudeCli> {
  const jalan = opsi.jalan ?? jalanClaudeAsli;
  const versi = await jalan("claude", ["--version"]);
  if (versi.tidakAda) return { ada: false, alasan: "tidak-ditemukan" };
  if (versi.gagal) return { ada: false, alasan: "gagal-jalan" };

  const lokasi = await cariLokasiClaude(jalan);
  const login = await bacaStatusLoginClaude({ ...opsi, jalan });
  return { ada: true, lokasi, versi: parseVersiClaude(versi.stdout), login };
}
