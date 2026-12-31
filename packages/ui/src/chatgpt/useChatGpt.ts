import { useCallback, useEffect, useMemo, useState } from "react";
import { useSettings } from "@/hooks/useSettingService.js";
import { usePlatform } from "@/hooks/usePlatform.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { logger } from "@/logger.js";
import { resolveWantedChatGptModels, syncChatGptProvider } from "./chatgptProvider.js";
import {
  cancelChatGptLogin,
  loginChatGpt,
  logoutChatGpt,
  refreshChatGpt,
  useChatGptStore,
} from "./chatgptStore.js";
import type { ChatGptLoginInput, ChatGptTone, ChatGptUiState } from "./contract.js";

const TONES: Record<string, ChatGptTone> = {
  ready: "ready",
  "plan-not-granted": "attention",
  "reauth-required": "attention",
  error: "error",
};

/**
 * State dan aksi akun ChatGPT dari `chatgpt-service` Host lokal (`undefined` di Web, remote, dan
 * ponsel, jadi `available: false`). Model yang dicentang tinggal di AppSettings.
 */
export function useChatGpt(): ChatGptUiState {
  const services = useBaseWorkspaceServices();
  const { settings, update } = useSettings({ services });
  const platform = usePlatform();
  const service = services.chatGptService;
  const visibleModels = settings?.chatgptVisibleModels;
  const state = useChatGptStore();
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    if (service) await refreshChatGpt(service);
  }, [service]);

  const login = useCallback(
    async (input?: ChatGptLoginInput) =>
      service ? loginChatGpt(service, (url) => platform.openExternal(url), input) : false,
    [service, platform],
  );
  const cancelLogin = useCallback(() => {
    if (service) cancelChatGptLogin(service);
  }, [service]);
  const logout = useCallback(async () => {
    if (service) await logoutChatGpt(service);
  }, [service]);

  const isModelVisible = useCallback(
    (id: string) => (visibleModels ? visibleModels.includes(id) : true),
    [visibleModels],
  );
  const setModelVisible = useCallback(
    async (id: string, visible: boolean) => {
      // Belum pernah diubah = semua terlihat; perubahan pertama menulis daftar eksplisit.
      const current = visibleModels ?? state.models?.map((model) => model.id) ?? [];
      const rest = current.filter((item) => item !== id);
      setSaving(true);
      try {
        await update({ chatgptVisibleModels: visible ? [...rest, id] : rest });
      } catch (cause) {
        logger.warn("[chatgpt] saving settings failed", { error: String(cause) });
      } finally {
        setSaving(false);
      }
    },
    [state.models, update, visibleModels],
  );

  return useMemo(
    () => ({
      available: Boolean(service),
      ...state,
      failure: state.loginFailure ?? state.catalogFailure,
      tone: TONES[state.status?.state ?? ""] ?? "neutral",
      saving,
      isModelVisible,
      setModelVisible,
      refresh,
      login,
      cancelLogin,
      logout,
    }),
    [service, state, saving, isModelVisible, setModelVisible, refresh, login, cancelLogin, logout],
  );
}

/**
 * Satu-satunya penulis Registry provider `chatgpt`; dipasang sekali di Root. Status dibaca saat
 * app start dan saat jendela kembali fokus, supaya login/logout di jendela lain ikut terlihat.
 */
export function useChatGptProviderSync(): void {
  const services = useBaseWorkspaceServices();
  const { settings } = useSettings({ services });
  const service = services.chatGptService;
  const providerSettingsService = services.providerSettingsService;
  const settingsLoaded = Boolean(settings);
  const visibleModels = settings?.chatgptVisibleModels;
  const status = useChatGptStore((state) => state.status);
  const models = useChatGptStore((state) => state.models);

  useEffect(() => {
    if (!service) return;
    const reload = (): void => void refreshChatGpt(service);
    reload();
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [service]);

  useEffect(() => {
    // Pengaturan belum terbaca = centang belum diketahui; jangan menulis Registry dulu.
    if (!service || !settingsLoaded) return;
    const wanted = resolveWantedChatGptModels({ status, models, visibleModels });
    void syncChatGptProvider(providerSettingsService, wanted).catch((cause: unknown) => {
      logger.warn("[chatgpt] syncing the model list failed", { error: String(cause) });
    });
  }, [service, providerSettingsService, settingsLoaded, status, models, visibleModels]);
}
