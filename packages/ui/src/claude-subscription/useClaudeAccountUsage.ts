import { useCallback, useEffect, useRef, useState } from "react";
import type { ClaudeQuotaSnapshot } from "@zcode/shared/claude-cli";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { logger } from "@/logger.js";

/** Jeda polling kuota akun saat jendela terlihat dan fokus (docs/fungu/kuota-claude-akun.md § 8). */
export const CLAUDE_ACCOUNT_USAGE_POLL_MS = 5 * 60 * 1000;

/** Jendela yang tidak terlihat atau tidak fokus tidak memicu polling. */
function isWindowLive(): boolean {
  return document.visibilityState === "visible" && document.hasFocus();
}

/**
 * Jeda minimum setelah refresh manual selesai (sukses atau gagal). Klik beruntun saat proses
 * masih jalan sudah digabung ke promise yang sama (aturan 13 kuota-claude-akun.md); cooldown ini
 * mencegah klik cepat berikutnya membuka proses `claude` baru untuk nilai yang baru saja diambil.
 */
const MANUAL_REFRESH_COOLDOWN_MS = 1_000;

/**
 * Kuota langganan Claude level akun. Hook ini hanya proyeksi baca: fakta kuota dimiliki
 * `claudeCliService.getUsage()` di Host lokal, yang sudah men-throttle dan single-flight.
 * Hasil `quota: null` dari service tidak menghapus nilai yang sudah ada di state.
 *
 * `enabled` dinyatakan pemanggil lewat provider aktif (capability `quota` atau Claude Agent).
 * Sakelar Claude (CLI atau Agent) dibaca dari AppSettings di sini (single owner); tidak disimpan ulang.
 */
export function useClaudeAccountUsage(enabled: boolean): {
  quota: ClaudeQuotaSnapshot | null;
  /** Dipanggil saat popover dibuka; dibatasi throttle service. */
  refresh: () => void;
  /** Tombol refresh manual: melewati throttle, coalesce saat masih jalan, cooldown sesudahnya. */
  refreshNow: () => void;
  /** `true` selama refresh manual berjalan; dipakai spinner + `disabled` tombol. */
  refreshing: boolean;
} {
  const services = useBaseWorkspaceServices();
  const { settings } = useSettings({ services });
  const claudeCliService = services.claudeCliService;
  // Kuota adalah fakta akun yang sama untuk dua jalur Claude (Claude CLI dan Claude Agent), tapi
  // tiap jalur punya sakelar sendiri. Hanya membaca sakelar CLI membuat popup Claude Agent tidak
  // pernah aktif saat sakelar CLI mati. `enabled` dari pemanggil sudah menyaring provider aktif.
  const switchOn =
    settings?.claudeSubscriptionEnabled === true || settings?.claudeAgentEnabled === true;
  const active = enabled && switchOn && Boolean(claudeCliService);

  const [quota, setQuota] = useState<ClaudeQuotaSnapshot | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Promise refresh manual yang masih jalan; klik lain selama ini memakai promise yang sama.
  const manualRefreshRef = useRef<Promise<void> | null>(null);
  const manualDoneAtRef = useRef(0);
  // Hasil panggilan yang tiba setelah unmount diabaikan, tidak menyentuh state.
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchUsage = useCallback(
    async (refreshNow: boolean) => {
      if (!claudeCliService) return;
      try {
        const usage = await claudeCliService.getUsage({ refresh: refreshNow });
        if (!mountedRef.current) return;
        // Null dari service = belum pernah berhasil atau gagal tanpa nilai lama; jangan menimpa.
        if (usage.quota) setQuota(usage.quota);
      } catch (cause) {
        logger.warn("[claude-subscription] account usage check failed", { error: String(cause) });
      }
    },
    [claudeCliService],
  );

  // Satu panggilan saat aktif, lalu polling selama jendela terlihat dan fokus.
  useEffect(() => {
    if (!active) return;
    void fetchUsage(false);
    const timer = setInterval(() => {
      if (isWindowLive()) void fetchUsage(false);
    }, CLAUDE_ACCOUNT_USAGE_POLL_MS);
    return () => clearInterval(timer);
  }, [active, fetchUsage]);

  const refresh = useCallback(() => {
    if (active) void fetchUsage(false);
  }, [active, fetchUsage]);

  const refreshNow = useCallback(() => {
    if (!active) return;
    // Spam klik selama request manual berjalan: gabung ke promise yang sama, jangan spawn proses baru.
    if (manualRefreshRef.current) return;
    // Cooldown sesudah request selesai (aturan 13): nilai baru saja diambil, klik berikutnya
    // dalam 1 detik tidak perlu membuka proses `claude` lagi.
    if (Date.now() - manualDoneAtRef.current < MANUAL_REFRESH_COOLDOWN_MS) return;
    setRefreshing(true);
    const task = fetchUsage(true).finally(() => {
      manualRefreshRef.current = null;
      manualDoneAtRef.current = Date.now();
      if (mountedRef.current) setRefreshing(false);
    });
    manualRefreshRef.current = task;
  }, [active, fetchUsage]);

  return { quota: active ? quota : null, refresh, refreshNow, refreshing };
}
