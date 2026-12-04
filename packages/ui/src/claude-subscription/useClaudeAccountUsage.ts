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
 * Kuota langganan Claude level akun. Hook ini hanya proyeksi baca: fakta kuota dimiliki
 * `claudeCliService.getUsage()` di Host lokal, yang sudah men-throttle dan single-flight.
 * Hasil `quota: null` dari service tidak menghapus nilai yang sudah ada di state.
 *
 * `enabled` dinyatakan pemanggil lewat capability `quota` provider aktif. Sakelar langganan
 * dibaca dari AppSettings di sini (single owner); tidak disimpan ulang.
 */
export function useClaudeAccountUsage(enabled: boolean): {
  quota: ClaudeQuotaSnapshot | null;
  /** Dipanggil saat popover dibuka; dibatasi throttle service. */
  refresh: () => void;
} {
  const services = useBaseWorkspaceServices();
  const { settings } = useSettings({ services });
  const claudeCliService = services.claudeCliService;
  const switchOn = settings?.claudeSubscriptionEnabled === true;
  const active = enabled && switchOn && Boolean(claudeCliService);

  const [quota, setQuota] = useState<ClaudeQuotaSnapshot | null>(null);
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

  return { quota: active ? quota : null, refresh };
}
