/**
 * Pemakaian standar: cek kondisi `claude`, lalu mulai login bila belum.
 * Tautan hanya dibaca untuk tombol "Salin tautan"; token tidak pernah disentuh.
 */
import { PengelolaLoginClaude, deteksiClaudeCli } from "./index.js";

export async function exampleCekDanLoginClaude(pengelola: PengelolaLoginClaude) {
  const kondisi = await deteksiClaudeCli();
  if (!kondisi.ada) return { kondisi, tautan: null };
  if (kondisi.login.status === "sudah-login") return { kondisi, tautan: null };
  const { tautan } = await pengelola.mulai();
  return { kondisi, tautan };
}
