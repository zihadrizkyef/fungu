/**
 * Penutup proses idle bersama untuk mesin luar (Fungu, docs/fungu/mesin-luar-agnostik.md,
 * "Penutup proses idle bersama"). Hitungan mundur dimulai setelah giliran selesai; saat timer
 * habis, proses ditutup bila tenang, atau dihitung ulang bila masih ada giliran/antrean.
 * Logika disalin dari `armIdleReap`/`reapIfIdle` Claude (claude-cli-runtime/controller.ts).
 */

export interface IdleReaperDeps {
  /** Batas idle. Produksi 10 menit; hanya tes yang boleh mengubahnya lewat seam controller. */
  timeoutMs: number;
  /** Gate admission milik controller; tugas reap berjalan di dalamnya. */
  serialize: <T>(task: () => Promise<T>) => Promise<T>;
  /** `true` = tidak ada giliran berjalan maupun antrean; proses boleh ditutup. */
  isQuiet: () => boolean;
  /** Selesai saat proses tenang; dipakai untuk menghitung ulang bila belum boleh ditutup. */
  waitQuiesced: () => Promise<unknown>;
  /** Menutup proses. No-op bila tidak ada proses hidup. */
  close: () => Promise<void>;
}

export interface IdleReaper {
  /** Mengulang hitungan dari nol (dipanggil setelah giliran selesai). */
  arm(): void;
  /** Membatalkan hitungan (saat admission dan saat controller ditutup). */
  clear(): void;
}

export function createIdleReaper(deps: IdleReaperDeps): IdleReaper {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clear = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const arm = (): void => {
    clear();
    timer = setTimeout(() => {
      timer = null;
      void deps.serialize(() => reap());
    }, deps.timeoutMs);
    timer.unref?.();
  };

  // Berjalan di dalam gate, jadi admission tidak bisa memakai proses yang sedang ditutup.
  const reap = async (): Promise<void> => {
    if (!deps.isQuiet()) {
      // Giliran (mis. steer yang dimulai CLI sendiri) masih jalan: hitung ulang setelah tenang.
      void deps.waitQuiesced().then(arm, arm);
      return;
    }
    await deps.close();
  };

  return { arm, clear };
}
