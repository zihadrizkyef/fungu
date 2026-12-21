import { useCallback, useEffect, useRef, useState } from "react";
import type { ClaudeQuotaSnapshot } from "@zcode/shared/claude-cli";
import type { SessionPhase } from "@zcode/shared/zcode-protocol-v4";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { logger } from "@/logger.js";

/** Jeda polling kuota akun saat jendela terlihat dan fokus (docs/fungu/kuota-claude-akun.md § 8). */
export const CLAUDE_ACCOUNT_USAGE_POLL_MS = 5 * 60 * 1000;
const CLAUDE_ACCOUNT_USAGE_POLL_BUSY_MS = 60 * 1000;
const CLAUDE_ACCOUNT_USAGE_POLL_HALF_MS = 2 * 60 * 1000;

/**
 * Jeda polling adaptif (aturan 8 kuota-claude-akun.md). Alasan: dengan jeda tetap 5 menit, angka
 * 70% bisa sudah habis saat pengguna menekan Enter. Saat giliran berjalan atau kuota mendekati
 * batas, ketepatan lebih penting dari biaya satu proses `claude -p /usage`.
 */
export function nextClaudeUsagePollMs(
  quota: ClaudeQuotaSnapshot | null,
  phase: SessionPhase | null,
): number {
  if (phase === "running") return CLAUDE_ACCOUNT_USAGE_POLL_BUSY_MS;
  const used = Math.max(quota?.fiveHour?.usedPercent ?? 0, quota?.sevenDay?.usedPercent ?? 0);
  if (used >= 80) return CLAUDE_ACCOUNT_USAGE_POLL_BUSY_MS;
  if (used >= 50) return CLAUDE_ACCOUNT_USAGE_POLL_HALF_MS;
  return CLAUDE_ACCOUNT_USAGE_POLL_MS;
}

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
 *
 * `sessionPhase` dan `sessionQuotaUpdatedAt` hanya pemicu invalidasi: saat giliran Claude selesai
 * (aturan 8 kuota-claude-akun.md), cache service ditandai basi lalu diambil ulang sekali.
 */
export function useClaudeAccountUsage(
  enabled: boolean,
  sessionPhase: SessionPhase | null = null,
  sessionQuotaUpdatedAt: string | null = null,
): {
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
  // Baseline pemicu giliran selesai (aturan 8). `undefined` = belum ada baseline (aktivasi pertama),
  // sehingga mount/aktivasi pertama tidak memicu invalidasi.
  const prevSessionPhaseRef = useRef<SessionPhase | null | undefined>(undefined);
  const prevSessionQuotaUpdatedAtRef = useRef<string | null | undefined>(undefined);
  const wasActiveRef = useRef(false);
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

  // Satu panggilan saat aktif. Jendela yang kembali fokus/terlihat langsung mengambil ulang: dulu
  // nilai bisa basi puluhan menit karena polling dijeda saat jendela tersembunyi dan tidak ada
  // pengambilan saat kembali (aturan 8). Throttle 30 dtk service mencegah spawn beruntun.
  useEffect(() => {
    if (!active) return;
    void fetchUsage(false);
    const onLive = () => {
      if (isWindowLive()) void fetchUsage(false);
    };
    window.addEventListener("focus", onLive);
    document.addEventListener("visibilitychange", onLive);
    return () => {
      window.removeEventListener("focus", onLive);
      document.removeEventListener("visibilitychange", onLive);
    };
  }, [active, fetchUsage]);

  // Polling adaptif. `pollMs` hanya berubah di batas kategori (running / ≥80% / ≥50%), sehingga
  // timer dipasang ulang dengan jeda baru begitu giliran mulai, tanpa menunggu timer 5 menit lama.
  const pollMs = nextClaudeUsagePollMs(quota, sessionPhase);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      if (isWindowLive()) void fetchUsage(false);
    }, pollMs);
    return () => clearInterval(timer);
  }, [active, fetchUsage, pollMs]);

  // Giliran Claude selesai → cache kuota basi, ambil ulang sekali (aturan 8). Provider `claude-agent`
  // tidak mengisi `usage.claudeQuota`, jadi sinyalnya lewat transisi `phase`; provider Claude CLI
  // juga bisa memberi `rate_limit_event` baru yang terlihat dari perubahan `updatedAt` snapshot.
  useEffect(() => {
    if (!active) {
      // Nonaktif: lupakan baseline agar aktivasi berikutnya tidak dianggap giliran selesai.
      prevSessionPhaseRef.current = undefined;
      prevSessionQuotaUpdatedAtRef.current = undefined;
      wasActiveRef.current = false;
      return;
    }
    const firstActivation = !wasActiveRef.current;
    wasActiveRef.current = true;
    const prevPhase = prevSessionPhaseRef.current;
    const prevQuotaUpdatedAt = prevSessionQuotaUpdatedAtRef.current;
    prevSessionPhaseRef.current = sessionPhase;
    prevSessionQuotaUpdatedAtRef.current = sessionQuotaUpdatedAt;
    if (firstActivation) return;
    const turnFinished =
      prevPhase === "running" && sessionPhase !== null && sessionPhase !== "running";
    const quotaChanged =
      sessionQuotaUpdatedAt !== null && sessionQuotaUpdatedAt !== prevQuotaUpdatedAt;
    if (!turnFinished && !quotaChanged) return;
    if (!claudeCliService) return;
    void (async () => {
      try {
        await claudeCliService.invalidateUsage();
      } catch (cause) {
        // Invalidasi gagal bukan alasan melewatkan refresh; cukup dicatat tanpa data akun.
        logger.warn("[claude-subscription] account usage invalidate failed", {
          error: String(cause),
        });
      }
      if (!mountedRef.current) return;
      await fetchUsage(false);
    })();
  }, [active, claudeCliService, fetchUsage, sessionPhase, sessionQuotaUpdatedAt]);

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
