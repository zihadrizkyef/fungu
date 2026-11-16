import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  ClaudeCliView,
  DaftarModelClaudeView,
  TampilanClaudeCli,
} from "@zcode/shared/claude-cli";
import { tampilkanStatusClaudeCli } from "@zcode/shared/claude-cli";
import { useServices } from "@/hooks/useServices.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { logger } from "@/logger.js";

/** Nada titik status entri nav "Langganan Claude" (T-228). */
export type NadaClaude = "siap" | "tunggu" | "galat" | "netral";

export interface ClaudeSubscriptionState {
  /** Layanan hanya ada di desktop lokal; tanpa ini entri nav tidak ditampilkan. */
  tersedia: boolean;
  nyala: boolean;
  menyimpan: boolean;
  sibuk: boolean;
  view: ClaudeCliView | null;
  tampilan: TampilanClaudeCli;
  nada: NadaClaude;
  /** Daftar model dari CLI; null = belum dimuat atau aplikasi Claude tidak bisa dijalankan. */
  daftar: DaftarModelClaudeView | null;
  /** `true` bila model tampil di pemilih model composer. Tanpa pilihan tersimpan = semua tampil. */
  modelTampil: (nilai: string) => boolean;
  gantiSakelar: (next: boolean) => Promise<void>;
  aturModelTampil: (nilai: string, tampil: boolean) => Promise<void>;
  periksa: () => Promise<void>;
  mulaiLogin: () => Promise<void>;
  batalLogin: () => Promise<void>;
  salinTautan: () => Promise<void>;
  tautanLogin: string | null;
  salinBerhasil: boolean;
}

function nadaDariTampilan(
  nyala: boolean,
  view: ClaudeCliView | null,
  tampilan: TampilanClaudeCli,
): NadaClaude {
  if (!nyala) return "netral";
  if (!view || tampilan.binary.status === "belum-diperiksa") return "netral";
  if (tampilan.binary.status !== "ada") return "galat";
  if (!tampilan.login || tampilan.login.status === "tidak-diketahui") return "netral";
  return tampilan.login.status === "sudah-login" ? "siap" : "tunggu";
}

/**
 * Keadaan "Langganan Claude" untuk pengaturan (T-207, T-228): sakelar, status `claude` di mesin user,
 * dan daftar model yang boleh tampil di composer (disimpan di AppSettings.claudeVisibleModels).
 * Fungu tidak membaca token; semua login dijalankan aplikasi `claude` milik user.
 */
export function useClaudeSubscription(): ClaudeSubscriptionState {
  const { settings, update } = useSettings();
  const claudeCliService = useServices().claudeCliService;
  const nyala = settings?.claudeSubscriptionEnabled === true;
  const [view, setView] = useState<ClaudeCliView | null>(null);
  const [daftar, setDaftar] = useState<DaftarModelClaudeView | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [salinBerhasil, setSalinBerhasil] = useState(false);

  const periksa = useCallback(async () => {
    if (!claudeCliService) return;
    try {
      const next = await claudeCliService.getView();
      setView(next);
      if (next.kondisi?.ada) {
        setDaftar(await claudeCliService.getDaftarModel(true));
      } else {
        setDaftar(null);
      }
    } catch (cause) {
      logger.warn("[settings] cek Claude CLI gagal", { error: String(cause) });
    }
  }, [claudeCliService]);

  // Status dan daftar model hanya dipakai saat sakelar nyala: mati tidak perlu menjalankan `claude`.
  useEffect(() => {
    if (!nyala || !claudeCliService) {
      setView(null);
      setDaftar(null);
      return;
    }
    void periksa();
    const langganan = claudeCliService.onDidChange((next) => {
      setView(next);
      if (!next.kondisi?.ada) setDaftar(null);
    });
    return () => langganan.dispose();
  }, [nyala, claudeCliService, periksa]);

  const tampilan = useMemo(
    () => tampilkanStatusClaudeCli(view?.kondisi ?? null, view?.loginBerjalan ?? false),
    [view],
  );

  const gantiSakelar = useCallback(
    async (next: boolean) => {
      setMenyimpan(true);
      try {
        await update({ claudeSubscriptionEnabled: next });
      } catch (cause) {
        logger.warn("[settings] simpan langganan Claude gagal", { error: String(cause) });
      } finally {
        setMenyimpan(false);
      }
    },
    [update],
  );

  const pilihanTersimpan = settings?.claudeVisibleModels;
  const modelTampil = useCallback(
    (nilai: string) => (pilihanTersimpan ? pilihanTersimpan.includes(nilai) : true),
    [pilihanTersimpan],
  );

  const aturModelTampil = useCallback(
    async (nilai: string, tampil: boolean) => {
      const semua = daftar?.models.map((model) => model.nilai) ?? [nilai];
      // Belum pernah memilih = semua tampil; perubahan pertama menulis daftar eksplisit.
      const sekarang = pilihanTersimpan ? [...pilihanTersimpan] : semua;
      const next = tampil
        ? [...sekarang.filter((item) => item !== nilai), nilai]
        : sekarang.filter((item) => item !== nilai);
      setMenyimpan(true);
      try {
        await update({ claudeVisibleModels: next });
      } catch (cause) {
        logger.warn("[settings] simpan pilihan model Claude gagal", { error: String(cause) });
      } finally {
        setMenyimpan(false);
      }
    },
    [daftar, pilihanTersimpan, update],
  );

  const mulaiLogin = useCallback(async () => {
    if (!claudeCliService) return;
    setSibuk(true);
    try {
      setView(await claudeCliService.mulaiLogin());
    } catch (cause) {
      logger.warn("[settings] mulai login Claude gagal", { error: String(cause) });
    } finally {
      setSibuk(false);
    }
  }, [claudeCliService]);

  const batalLogin = useCallback(async () => {
    if (!claudeCliService) return;
    try {
      setView(await claudeCliService.batalLogin());
    } catch (cause) {
      logger.warn("[settings] batal login Claude gagal", { error: String(cause) });
    }
  }, [claudeCliService]);

  const tautanLogin = view?.tautanLogin ?? null;
  const salinTautan = useCallback(async () => {
    if (!tautanLogin) return;
    try {
      await navigator.clipboard.writeText(tautanLogin);
      setSalinBerhasil(true);
      setTimeout(() => setSalinBerhasil(false), 2000);
    } catch (cause) {
      logger.warn("[settings] salin tautan Claude gagal", { error: String(cause) });
    }
  }, [tautanLogin]);

  return {
    tersedia: Boolean(claudeCliService),
    nyala,
    menyimpan,
    sibuk,
    view,
    tampilan,
    nada: nadaDariTampilan(nyala, view, tampilan),
    daftar,
    modelTampil,
    gantiSakelar,
    aturModelTampil,
    periksa,
    mulaiLogin,
    batalLogin,
    salinTautan,
    tautanLogin,
    salinBerhasil,
  };
}
