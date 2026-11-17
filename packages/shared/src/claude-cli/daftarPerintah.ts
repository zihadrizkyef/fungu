/**
 * Menu `/` dari balasan `initialize` CLI (T-215, port dari legacy `daftar-perintah.ts`).
 * Fungu tidak memindai folder skill/plugin sendiri: CLI yang membaca folder kerja chat.
 * Murni tanpa proses/berkas supaya mudah dites dengan fixture nyata.
 */
import { ID_PERMINTAAN_INISIALISASI } from "./daftarModel.js";
import type { PerintahClaudeCli } from "./contract.js";

/** Perintah bawaan yang masuk akal dipanggil dari pesan biasa (mode `-p`). */
export const PERINTAH_BAWAAN_BOLEH: readonly string[] = [
  "compact",
  "context",
  "cost",
  "init",
  "review",
  "security-review",
];

const adaTeks = (nilai: unknown): nilai is string => typeof nilai === "string" && nilai.length > 0;

/** Isi balasan `initialize` (bagian dalam `control_response`), atau `null`. */
function isiInisialisasi(baris: string): Record<string, unknown> | null {
  let data: unknown;
  try {
    data = JSON.parse(baris);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  if ((data as { type?: unknown }).type !== "control_response") return null;
  const luar = (data as { response?: unknown }).response;
  if (typeof luar !== "object" || luar === null) return null;
  if ((luar as { request_id?: unknown }).request_id !== ID_PERMINTAAN_INISIALISASI) return null;
  const isi = (luar as { response?: unknown }).response;
  return typeof isi === "object" && isi !== null ? (isi as Record<string, unknown>) : null;
}

function perintahDariIsi(isi: Record<string, unknown>): PerintahClaudeCli[] | null {
  const mentah = isi.commands;
  if (!Array.isArray(mentah)) return null;
  const hasil: PerintahClaudeCli[] = [];
  const dipakai = new Set<string>();
  for (const entri of mentah) {
    if (typeof entri !== "object" || entri === null) continue;
    const item = entri as Record<string, unknown>;
    if (!adaTeks(item.name) || dipakai.has(item.name)) continue;
    const bawaan = item.builtin === true;
    if (bawaan && !PERINTAH_BAWAAN_BOLEH.includes(item.name)) continue;
    dipakai.add(item.name);
    const titik = item.name.indexOf(":");
    hasil.push({
      nama: item.name,
      deskripsi: adaTeks(item.description) ? item.description : "",
      petunjuk: adaTeks(item.argumentHint) ? item.argumentHint : "",
      grup: bawaan ? "perintah" : titik > 0 ? "plugin" : "skill",
      asal: bawaan ? "bawaan" : titik > 0 ? item.name.slice(0, titik) : "",
    });
  }
  return hasil;
}

/** Baris keluaran CLI → daftar perintah; baris lain → `null`. */
export function uraiBarisPerintahClaude(baris: string): PerintahClaudeCli[] | null {
  const isi = isiInisialisasi(baris);
  return isi === null ? null : perintahDariIsi(isi);
}
