import { useCallback, useEffect, useMemo, useState } from "react";
import type { ClaudeCliModelList, ClaudeCliStatus } from "@zcode/shared/claude-cli";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { logger } from "@/logger.js";
import type { ClaudeSubscriptionState, ClaudeSubscriptionTone } from "./contract.js";
import { useClaudeLogin } from "./useClaudeLogin.js";

function resolveTone(enabled: boolean, status: ClaudeCliStatus | null): ClaudeSubscriptionTone {
  if (!enabled || !status) return "neutral";
  if (!status.installed) return "error";
  if (status.login === "logged-in") return "ready";
  return status.login === "unknown" ? "neutral" : "attention";
}

/**
 * Settings card state. The switch and the checked models live in AppSettings (single owner);
 * binary status and the model list are read from the local Host `claude-cli-service`.
 * Settings are read from the base (local) services: the Claude binary is always local.
 */
export function useClaudeSubscription(): ClaudeSubscriptionState {
  const services = useBaseWorkspaceServices();
  const { settings, update } = useSettings({ services });
  const claudeCliService = services.claudeCliService;
  const enabled = settings?.claudeSubscriptionEnabled === true;
  const visibleModels = settings?.claudeVisibleModels;
  const [status, setStatus] = useState<ClaudeCliStatus | null>(null);
  const [models, setModels] = useState<ClaudeCliModelList | null>(null);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);

  const load = useCallback(
    async (refresh: boolean) => {
      if (!claudeCliService) return;
      setChecking(true);
      try {
        const next = await claudeCliService.getStatus();
        setStatus(next);
        setModels(next.installed ? await claudeCliService.getModels(refresh) : null);
      } catch (cause) {
        logger.warn("[claude-subscription] status check failed", { error: String(cause) });
      } finally {
        setChecking(false);
      }
    },
    [claudeCliService],
  );

  // Running `claude` is only needed while the switch is on.
  useEffect(() => {
    if (!enabled || !claudeCliService) {
      setStatus(null);
      setModels(null);
      return;
    }
    void load(false);
  }, [enabled, claudeCliService, load]);

  const save = useCallback(
    async (patch: { claudeSubscriptionEnabled?: boolean; claudeVisibleModels?: string[] }) => {
      setSaving(true);
      try {
        await update(patch);
      } catch (cause) {
        logger.warn("[claude-subscription] saving settings failed", { error: String(cause) });
      } finally {
        setSaving(false);
      }
    },
    [update],
  );

  const setEnabled = useCallback(
    (next: boolean) => save({ claudeSubscriptionEnabled: next }),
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
      return save({ claudeVisibleModels: next });
    },
    [models, save, visibleModels],
  );

  const recheck = useCallback(() => load(true), [load]);
  const login = useClaudeLogin({ service: claudeCliService, onStatus: setStatus });

  return useMemo(
    () => ({
      available: Boolean(claudeCliService),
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
      loginPending: login.pending,
      startLogin: login.start,
      cancelLogin: login.cancel,
    }),
    [
      claudeCliService,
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
