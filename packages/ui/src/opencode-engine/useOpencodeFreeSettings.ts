import { useCallback, useEffect, useMemo, useState } from "react";
import type { OpencodeModelList, OpencodeStatus } from "@zcode/shared/opencode";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { logger } from "@/logger.js";
import type { OpencodeFreeState, OpencodeFreeTone } from "./contract.js";

function resolveTone(enabled: boolean, status: OpencodeStatus | null): OpencodeFreeTone {
  if (!enabled || !status) return "neutral";
  if (!status.installed) return "error";
  return "ready";
}

/**
 * Settings → Model → "Opencode (Free)" card state. The switch and the checked models live in
 * AppSettings (single owner); binary status and the free-model list are read from the local Host
 * `opencode-service`. Settings are read from the base (local) services: the opencode binary is
 * always local, like the Claude CLI.
 */
export function useOpencodeFreeSettings(): OpencodeFreeState {
  const services = useBaseWorkspaceServices();
  const { settings, update } = useSettings({ services });
  const opencodeService = services.opencodeService;
  const enabled = settings?.opencodeFreeEnabled === true;
  const visibleModels = settings?.opencodeVisibleModels;
  const [status, setStatus] = useState<OpencodeStatus | null>(null);
  const [models, setModels] = useState<OpencodeModelList | null>(null);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);

  const load = useCallback(
    async (refresh: boolean) => {
      if (!opencodeService) return;
      setChecking(true);
      try {
        const next = await opencodeService.getStatus();
        setStatus(next);
        setModels(next.installed ? await opencodeService.getModels(refresh) : null);
      } catch (cause) {
        logger.warn("[opencode-free] status check failed", { error: String(cause) });
      } finally {
        setChecking(false);
      }
    },
    [opencodeService],
  );

  // Running `opencode` is only needed while the switch is on.
  useEffect(() => {
    if (!enabled || !opencodeService) {
      setStatus(null);
      setModels(null);
      return;
    }
    void load(false);
  }, [enabled, opencodeService, load]);

  const save = useCallback(
    async (patch: { opencodeFreeEnabled?: boolean; opencodeVisibleModels?: string[] }) => {
      setSaving(true);
      try {
        await update(patch);
      } catch (cause) {
        logger.warn("[opencode-free] saving settings failed", { error: String(cause) });
      } finally {
        setSaving(false);
      }
    },
    [update],
  );

  const setEnabled = useCallback(
    (next: boolean) => save({ opencodeFreeEnabled: next }),
    [save],
  );

  const isModelVisible = useCallback(
    (value: string) => (visibleModels ? visibleModels.includes(value) : true),
    [visibleModels],
  );

  const setModelVisible = useCallback(
    (value: string, visible: boolean) => {
      // Never changed = all visible; the first change writes an explicit list.
      const current = visibleModels ?? models?.models.map((model) => model.value) ?? [];
      const next = visible
        ? [...current.filter((item) => item !== value), value]
        : current.filter((item) => item !== value);
      return save({ opencodeVisibleModels: next });
    },
    [models, save, visibleModels],
  );

  const recheck = useCallback(() => load(true), [load]);

  return useMemo(
    () => ({
      available: Boolean(opencodeService),
      enabled,
      saving,
      checking,
      status,
      models,
      tone: resolveTone(enabled, status),
      isModelVisible,
      setEnabled,
      setModelVisible,
      recheck,
    }),
    [
      opencodeService,
      enabled,
      saving,
      checking,
      status,
      models,
      isModelVisible,
      setEnabled,
      setModelVisible,
      recheck,
    ],
  );
}
