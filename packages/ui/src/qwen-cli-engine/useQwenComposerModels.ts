import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import type { ZCodeConfigOption } from "@zcode/shared";
import type { QwenModelList } from "@zcode/shared/qwen-cli";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import type { ExternalEngineModelReadiness } from "@/external-engine/index.js";
import { buildQwenModelSelectGroups, buildQwenThoughtOption } from "./qwenComposerOptions.js";

export type QwenCliService = NonNullable<
  ReturnType<typeof useBaseWorkspaceServices>["qwenCliService"]
>;

// Tipe kesiapan mesin luar dimiliki external-engine; di-re-export agar importir modul ini
// tidak perlu menarik dua modul untuk satu gate.
export type { ExternalEngineModelReadiness };

export interface QwenModelListState {
  list: QwenModelList | null;
  /** `false` selama pembacaan pertama berjalan; baca gagal berakhir `loaded` dengan `list: null`. */
  loaded: boolean;
}

interface QwenModelListStore {
  state: QwenModelListState;
  listeners: Set<() => void>;
}

/**
 * Satu store per instance service Host, dipakai bersama oleh composer dan gate kesiapan:
 * daftar model punya satu pemilik dan satu jalur RPC (stale-while-revalidate tiap mount).
 * `list.source` (`qwen` | `needs-login` | `unavailable`) disimpan utuh — composer hanya
 * butuh `models`, kartu pengaturan Q13 butuh bedanya needs-login vs unavailable.
 */
const stores = new WeakMap<object, QwenModelListStore>();
const EMPTY_STATE: QwenModelListState = { list: null, loaded: false };
const EMPTY_SUBSCRIBE = () => () => {};

function getStore(service: object): QwenModelListStore {
  let store = stores.get(service);
  if (!store) {
    store = { state: EMPTY_STATE, listeners: new Set() };
    stores.set(service, store);
  }
  return store;
}

function publish(store: QwenModelListStore, state: QwenModelListState): void {
  store.state = state;
  for (const listener of store.listeners) listener();
}

/**
 * Refresh paksa daftar model (tombol "Recheck" kartu pengaturan Q13) ke store yang sama
 * dengan composer — satu pemilik, satu jalur RPC. `getModels(true)` mengabaikan cache
 * service; kegagalan transport RPC tidak menimpa daftar yang sudah ada.
 */
export async function refreshQwenModelList(service: QwenCliService): Promise<void> {
  const store = getStore(service);
  try {
    const next = await service.getModels(true);
    publish(store, { list: next, loaded: true });
  } catch {
    if (!store.state.list) publish(store, { list: null, loaded: true });
  }
}

/**
 * Langganan store daftar model Qwen. Dipakai composer (`useQwenComposerModels`) dan kartu
 * pengaturan Q13 (`useQwenCliSettings`) supaya keduanya membaca sumber yang sama.
 */
export function useQwenModelListState(
  service: QwenCliService | undefined,
  enabled = true,
): QwenModelListState {
  const store = service ? getStore(service) : null;
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!store) return () => {};
      store.listeners.add(listener);
      return () => {
        store.listeners.delete(listener);
      };
    },
    [store],
  );
  const getSnapshot = useCallback(() => (store ? store.state : EMPTY_STATE), [store]);
  const state = useSyncExternalStore(store ? subscribe : EMPTY_SUBSCRIBE, getSnapshot, getSnapshot);

  useEffect(() => {
    if (!enabled || !service || !store) return;
    let active = true;
    // getModels() tidak pernah melempar untuk needs-login/unavailable (kontrak Q6); catch di
    // sini hanya untuk transport RPC mati. Baca gagal tidak menimpa daftar yang sudah ada.
    service
      .getModels()
      .then((next) => {
        if (active) publish(store, { list: next, loaded: true });
      })
      .catch(() => {
        if (active && !store.state.list) publish(store, { list: null, loaded: true });
      });
    return () => {
      active = false;
    };
  }, [enabled, service, store]);

  return state;
}

/**
 * Sisi composer Qwen: satu grup "Qwen CLI" dari model yang dilaporkan `qwen-cli-service`
 * (sakelar Settings → Model ON, difilter `qwenVisibleModels`). Kosong bila sakelar mati,
 * Host lokal tidak punya `qwen-cli-service` (Web, ponsel, remote), qwen tidak terpasang,
 * belum login (`needs-login`), atau tidak ada model tercentang — tanpa cabang status di sini.
 * `thoughtOption` (Q15) = effort model Qwen terpilih, `null` kecuali provider draft adalah
 * qwen-cli dan engine melaporkan level effort.
 */
export function useQwenComposerModels(params: {
  groupLabel: string;
  providerId?: string;
  modelId?: string;
  currentEffort?: string;
  formatLevelName?: (level: string) => string;
}): {
  groups: ModelSelectGroup[];
  thoughtOption: ZCodeConfigOption | null;
} {
  const { groupLabel, providerId, modelId, currentEffort, formatLevelName } = params;
  const services = useBaseWorkspaceServices();
  const { settings } = useSettings({ services });
  const enabled = settings?.qwenCliEnabled === true;
  const visibleModels = settings?.qwenVisibleModels;
  const state = useQwenModelListState(services.qwenCliService, enabled);

  const groups = useMemo(
    () =>
      enabled && state.list ? buildQwenModelSelectGroups(state.list, groupLabel, visibleModels) : [],
    [enabled, state.list, groupLabel, visibleModels],
  );
  const thoughtOption = useMemo(
    () =>
      enabled
        ? buildQwenThoughtOption({
            list: state.list,
            providerId,
            modelId,
            currentValue: currentEffort,
            formatLevelName,
          })
        : null,
    [enabled, state.list, providerId, modelId, currentEffort, formatLevelName],
  );
  return { groups, thoughtOption };
}

/**
 * Kesiapan Qwen sebagai sumber model mesin luar untuk gate composer. Gate mengonsumsinya
 * sebagai sinyal generik "ada mesin luar menawarkan model" lewat combineExternalEngineReadiness,
 * bukan sebagai cabang Qwen. Tanpa `qwen-cli-service` lokal langsung `missing`.
 */
export function useQwenModelReadiness(params?: {
  /** Root hanya perlu membaca daftar saat belum ada akun dan registry kosong. */
  enabled?: boolean;
}): ExternalEngineModelReadiness {
  const requested = params?.enabled ?? true;
  const services = useBaseWorkspaceServices();
  const { settings, loading: settingsLoading } = useSettings({ services });
  // Sakelar Settings → Model "Qwen CLI": sakelar mati bukan sumber model sama sekali.
  const enabledSetting = settings?.qwenCliEnabled === true;
  const active = requested && enabledSetting;
  const state = useQwenModelListState(services.qwenCliService, active);
  return useMemo(() => {
    if (!services.qwenCliService) return "missing";
    // Settings masih dibaca → tetap checking, jangan kedipkan onboarding padahal sakelar ON.
    // Baca gagal (loading=false, settings=null) diperlakukan mati, bukan checking selamanya.
    if (requested && settings === null) return settingsLoading ? "checking" : "missing";
    if (!enabledSetting) return "missing";
    if (!state.list) {
      if (state.loaded) return "missing";
      return active ? "checking" : "missing";
    }
    // needs-login dan unavailable sama-sama `models: []` → missing; petunjuk login milik Q13.
    return state.list.models.length > 0 ? "ready" : "missing";
  }, [
    active,
    enabledSetting,
    requested,
    services.qwenCliService,
    settings,
    settingsLoading,
    state.list,
    state.loaded,
  ]);
}
