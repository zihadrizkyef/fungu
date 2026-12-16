import { useCallback, useEffect, useMemo, useState } from "react";
import type { ClaudeAgentStatus } from "@zcode/shared/claude-agent";
import type { ClaudeCliModelList } from "@zcode/shared/claude-cli";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { logger } from "@/logger.js";
import { resolveWantedClaudeAgentModels, syncClaudeAgentProvider } from "./claudeAgentProvider.js";
import type { ClaudeAgentUiState } from "./contract.js";
import { useClaudeLogin } from "./useClaudeLogin.js";

/**
 * State panel Pengaturan → Model → Claude Agent (docs/fungu/claude-sebagai-model.md). Sakelar dan
 * model yang dicentang tinggal di AppSettings (satu pemilik); status dan daftar model dibaca dari
 * `claude-agent-service` Host lokal (`undefined` di Web/remote, jadi panel disembunyikan).
 *
 * Model yang dicentang juga ditulis ke Registry sebagai provider `claude-agent` supaya pemilih
 * model composer dan runtime memakainya lewat jalur provider biasa (lihat `claudeAgentProvider.ts`).
 */
export function useClaudeAgent(): ClaudeAgentUiState {
  const services = useBaseWorkspaceServices();
  const { settings, update } = useSettings({ services });
  const claudeAgentService = services.claudeAgentService;
  const providerSettingsService = services.providerSettingsService;
  const settingsLoaded = Boolean(settings);
  const enabled = settings?.claudeAgentEnabled === true;
  const visibleModels = settings?.claudeAgentVisibleModels;
  const [status, setStatus] = useState<ClaudeAgentStatus | null>(null);
  const [models, setModels] = useState<ClaudeCliModelList | null>(null);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);

  const load = useCallback(
    async (refresh: boolean) => {
      if (!claudeAgentService) return;
      setChecking(true);
      try {
        const next = await claudeAgentService.getStatus();
        setStatus(next);
        setModels(next.installed ? await claudeAgentService.getModels(refresh) : null);
      } catch (cause) {
        logger.warn("[claude-agent] status check failed", { error: String(cause) });
      } finally {
        setChecking(false);
      }
    },
    [claudeAgentService],
  );

  // `claude` hanya dijalankan selama sakelar hidup.
  useEffect(() => {
    if (!enabled || !claudeAgentService) {
      setStatus(null);
      setModels(null);
      return;
    }
    void load(false);
  }, [enabled, claudeAgentService, load]);

  const ready = status?.state === "ready";
  // Registry mengikuti sakelar dan centang; saat belum siap (login habis, versi lama) pilihan
  // yang sudah ada dibiarkan agar error login/kuota muncul di sesi, bukan model yang hilang.
  useEffect(() => {
    // Pengaturan belum terbaca = sakelar belum diketahui; jangan menghapus provider karena itu.
    if (!claudeAgentService || !settingsLoaded) return;
    const wanted = resolveWantedClaudeAgentModels({
      enabled,
      ready,
      list: models,
      visibleModels,
    });
    if (wanted === "keep") return;
    void syncClaudeAgentProvider(providerSettingsService, wanted).catch((cause: unknown) => {
      logger.warn("[claude-agent] syncing the model list failed", { error: String(cause) });
    });
  }, [
    claudeAgentService,
    providerSettingsService,
    settingsLoaded,
    enabled,
    ready,
    models,
    visibleModels,
  ]);

  const save = useCallback(
    async (patch: { claudeAgentEnabled?: boolean; claudeAgentVisibleModels?: string[] }) => {
      setSaving(true);
      try {
        await update(patch);
      } catch (cause) {
        logger.warn("[claude-agent] saving settings failed", { error: String(cause) });
      } finally {
        setSaving(false);
      }
    },
    [update],
  );

  const setEnabled = useCallback((next: boolean) => save({ claudeAgentEnabled: next }), [save]);

  const isModelVisible = useCallback(
    (value: string) => (visibleModels ? visibleModels.includes(value) : true),
    [visibleModels],
  );

  const setModelVisible = useCallback(
    (value: string, visible: boolean) => {
      // Belum pernah diubah = semua terlihat; perubahan pertama menulis daftar eksplisit.
      const current = visibleModels ?? models?.models.map((model) => model.value) ?? [];
      const next = visible
        ? [...current.filter((item) => item !== value), value]
        : current.filter((item) => item !== value);
      return save({ claudeAgentVisibleModels: next });
    },
    [models, save, visibleModels],
  );

  const recheck = useCallback(() => load(true), [load]);
  const login = useClaudeLogin({ service: claudeAgentService, onStatus: setStatus });

  return useMemo(
    () => ({
      available: Boolean(claudeAgentService),
      enabled,
      saving,
      checking,
      status,
      models,
      tone: enabled && status ? status.tone : "neutral",
      isModelVisible,
      setEnabled,
      setModelVisible,
      recheck,
      loginPending: login.pending,
      startLogin: login.start,
      cancelLogin: login.cancel,
    }),
    [
      claudeAgentService,
      enabled,
      saving,
      checking,
      status,
      models,
      isModelVisible,
      setEnabled,
      setModelVisible,
      recheck,
      login.pending,
      login.start,
      login.cancel,
    ],
  );
}
