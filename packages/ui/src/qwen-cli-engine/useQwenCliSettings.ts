import { useCallback, useEffect, useMemo, useState } from "react";
import type { QwenModelList, QwenStatus } from "@zcode/shared/qwen-cli";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { logger } from "@/logger.js";
import type { QwenCliSettingsState, QwenCliTone } from "./contract.js";
import { refreshQwenModelList, useQwenModelListState } from "./useQwenComposerModels.js";

/**
 * Titik status kartu: mati/belum dicek = neutral; binary qwen hilang = error; daftar model
 * nyata = ready; `needs-login` (belum login atau belum pilih model/provider di `/auth`) dan
 * `unavailable` (crash/timeout walau terpasang) = attention — bukan error, binary ada.
 */
function resolveTone(
  enabled: boolean,
  status: QwenStatus | null,
  models: QwenModelList | null,
): QwenCliTone {
  if (!enabled || !status) return "neutral";
  if (!status.installed) return "error";
  if (!models) return "ready";
  return models.source === "qwen" ? "ready" : "attention";
}

/**
 * State kartu Settings → Model "Qwen CLI" (docs/fungu/qwen-cli.md, Q13). Sakelar dan model
 * tercentang hidup di AppSettings (satu pemilik, `setting.fungu.json`); status binary dari
 * `qwen-cli-service.getStatus()` dan daftar model dari store per-instance yang sama dengan
 * composer (Q12) — `source` disimpan utuh supaya kartu bisa membedakan `needs-login`
 * (tampilkan petunjuk `/auth`) dari `unavailable`. Settings dibaca dari base (lokal)
 * services: binary qwen selalu lokal, sama seperti claude/opencode.
 */
export function useQwenCliSettings(): QwenCliSettingsState {
  const services = useBaseWorkspaceServices();
  const { settings, update } = useSettings({ services });
  const qwenCliService = services.qwenCliService;
  const enabled = settings?.qwenCliEnabled === true;
  const visibleModels = settings?.qwenVisibleModels;
  const modelState = useQwenModelListState(qwenCliService, enabled);
  const models = modelState.list;
  const [status, setStatus] = useState<QwenStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);

  const loadStatus = useCallback(async () => {
    if (!qwenCliService) return;
    setChecking(true);
    try {
      setStatus(await qwenCliService.getStatus());
    } catch (cause) {
      logger.warn("[qwen-cli] status check failed", { error: String(cause) });
    } finally {
      setChecking(false);
    }
  }, [qwenCliService]);

  // Menjalankan `qwen --version` hanya perlu selama sakelar ON (pola kartu opencode).
  useEffect(() => {
    if (!enabled || !qwenCliService) {
      setStatus(null);
      return;
    }
    void loadStatus();
  }, [enabled, qwenCliService, loadStatus]);

  const save = useCallback(
    async (patch: { qwenCliEnabled?: boolean; qwenVisibleModels?: string[] }) => {
      setSaving(true);
      try {
        await update(patch);
      } catch (cause) {
        logger.warn("[qwen-cli] saving settings failed", { error: String(cause) });
      } finally {
        setSaving(false);
      }
    },
    [update],
  );

  const setEnabled = useCallback((next: boolean) => save({ qwenCliEnabled: next }), [save]);

  const isModelVisible = useCallback(
    (value: string) => (visibleModels ? visibleModels.includes(value) : true),
    [visibleModels],
  );

  const setModelVisible = useCallback(
    (value: string, visible: boolean) => {
      // Tidak pernah diubah = semua tampil; perubahan pertama menulis daftar eksplisit
      // (daftar kosong sah = semua tidak dicentang, dihormati filterVisibleQwenModels).
      const current = visibleModels ?? models?.models.map((model) => model.value) ?? [];
      const next = visible
        ? [...current.filter((item) => item !== value), value]
        : current.filter((item) => item !== value);
      return save({ qwenVisibleModels: next });
    },
    [models, save, visibleModels],
  );

  const recheck = useCallback(async () => {
    if (!qwenCliService) return;
    setChecking(true);
    try {
      setStatus(await qwenCliService.getStatus());
      await refreshQwenModelList(qwenCliService);
    } catch (cause) {
      logger.warn("[qwen-cli] recheck failed", { error: String(cause) });
    } finally {
      setChecking(false);
    }
  }, [qwenCliService]);

  return useMemo(
    () => ({
      available: Boolean(qwenCliService),
      enabled,
      saving,
      checking,
      status,
      models,
      modelsLoaded: modelState.loaded,
      tone: resolveTone(enabled, status, models),
      isModelVisible,
      setEnabled,
      setModelVisible,
      recheck,
    }),
    [
      qwenCliService,
      enabled,
      saving,
      checking,
      status,
      models,
      modelState.loaded,
      isModelVisible,
      setEnabled,
      setModelVisible,
      recheck,
    ],
  );
}
