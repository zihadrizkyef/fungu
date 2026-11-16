/**
 * Layanan RPC `claude-cli-service` untuk Pengaturan → Model (T-207).
 * Membungkus deteksi binary/login (T-206) dan login (`claude auth login`). Tidak membaca token.
 */
import type { KondisiClaudeCli } from "@zcode/shared/claude-cli";
import { deteksiClaudeCli, type OpsiDeteksi } from "./claudeCliDeteksi.js";
import { PengelolaLoginClaude, type OpsiLogin } from "./claudeCliLogin.js";
import type { ClaudeCliView, IClaudeCliService } from "./contract.js";

export type OpsiClaudeCliService = OpsiLogin & OpsiDeteksi;

export function createClaudeCliService(
  opsi: OpsiClaudeCliService = {},
): IClaudeCliService & { dispose(): void } {
  const pengelola = new PengelolaLoginClaude(opsi);
  const listeners = new Set<(view: ClaudeCliView) => void>();
  let kondisi: KondisiClaudeCli | null = null;
  let periksaBerjalan: Promise<KondisiClaudeCli> | null = null;
  let loginBerjalan = false;
  let disposed = false;

  const lihat = (): ClaudeCliView => ({
    kondisi,
    loginBerjalan,
    tautanLogin: pengelola.tautan(),
  });

  const emit = (): void => {
    if (disposed) return;
    const view = lihat();
    for (const listener of listeners) listener(view);
  };

  // Pemeriksaan yang bersamaan memakai satu pemanggilan yang sama.
  const periksaUlang = (): Promise<KondisiClaudeCli> => {
    if (!periksaBerjalan) {
      periksaBerjalan = deteksiClaudeCli(opsi)
        .then((hasil) => {
          kondisi = hasil;
          return hasil;
        })
        .finally(() => {
          periksaBerjalan = null;
        });
    }
    return periksaBerjalan;
  };

  const getView = async (): Promise<ClaudeCliView> => {
    if (disposed) throw new Error("ClaudeCliService sudah dibuang");
    await periksaUlang();
    return lihat();
  };

  const mulaiLogin = async (): Promise<ClaudeCliView> => {
    if (disposed) throw new Error("ClaudeCliService sudah dibuang");
    if (!loginBerjalan) {
      // Tandai dulu: pemanggilan kedua yang masuk selagi menunggu tautan tidak membuat login baru.
      loginBerjalan = true;
      const { hasil } = await pengelola.mulai();
      emit();
      // Login selesai (berhasil, gagal, atau batal): periksa ulang status lalu beri tahu UI.
      void hasil.then(async () => {
        loginBerjalan = false;
        await periksaUlang().catch(() => undefined);
        emit();
      });
    }
    return lihat();
  };

  const batalLogin = async (): Promise<ClaudeCliView> => {
    if (disposed) throw new Error("ClaudeCliService sudah dibuang");
    pengelola.batal();
    loginBerjalan = false;
    return lihat();
  };

  return {
    onDidChange: (listener) => {
      listeners.add(listener);
      return { dispose: () => listeners.delete(listener) };
    },
    getView,
    mulaiLogin,
    batalLogin,
    dispose() {
      if (disposed) return;
      disposed = true;
      pengelola.batal();
      listeners.clear();
    },
  };
}
