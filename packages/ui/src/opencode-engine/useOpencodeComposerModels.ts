import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import type { ZCodeConfigOption } from "@zcode/shared";
import type { OpencodeModelList } from "@zcode/shared/opencode";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import type { ExternalEngineModelReadiness } from "@/external-engine/index.js";
import {
  buildOpencodeModelSelectGroups,
  buildOpencodeThoughtOption,
} from "./opencodeComposerOptions.js";

type OpencodeService = NonNullable<ReturnType<typeof useBaseWorkspaceServices>["opencodeService"]>;

// Tipe kesiapan mesin luar didefinisikan di external-engine; diteruskan di sini agar importir lama tetap jalan.
export type { ExternalEngineModelReadiness };

interface OpencodeModelListState {
  list: OpencodeModelList | null;
  /** `false` while the first read is in flight; a failed read ends as `loaded` with `list: null`. */
  loaded: boolean;
}

interface OpencodeModelListStore {
  state: OpencodeModelListState;
  listeners: Set<() => void>;
}

/**
 * One store per Host service instance, shared by every composer and by the readiness gate: the
 * list has a single owner and a single RPC path (stale-while-revalidate on each mount).
 */
const stores = new WeakMap<object, OpencodeModelListStore>();
const EMPTY_STATE: OpencodeModelListState = { list: null, loaded: false };
const EMPTY_SUBSCRIBE = () => () => {};

function getStore(service: object): OpencodeModelListStore {
  let store = stores.get(service);
  if (!store) {
    store = { state: EMPTY_STATE, listeners: new Set() };
    stores.set(service, store);
  }
  return store;
}

function publish(store: OpencodeModelListStore, state: OpencodeModelListState): void {
  store.state = state;
  for (const listener of store.listeners) listener();
}

function useOpencodeModelListState(
  service: OpencodeService | undefined,
  enabled = true,
): OpencodeModelListState {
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
    service
      .getModels()
      .then((next) => {
        if (active) publish(store, { list: next, loaded: true });
      })
      .catch(() => {
        // 只有首次读取失败才改变状态；已有列表继续显示（stale-while-revalidate）。
        if (active && !store.state.list) publish(store, { list: null, loaded: true });
      });
    return () => {
      active = false;
    };
  }, [enabled, service, store]);

  return state;
}

/**
 * Composer side of opencode: one "Opencode CLI · <provider>" group per provider opencode reports
 * (checked models only), mirroring the opencode CLI model picker. Empty when the switch is off,
 * the local Host has no `opencode-service` (Web, phone, remote), opencode is not installed, or
 * it offers no model. `thoughtOption` = effort of the selected opencode model.
 */
export function useOpencodeComposerModels(params: {
  groupLabel: (provider: string) => string;
  providerId?: string;
  modelId?: string;
  currentEffort?: string;
}): {
  groups: ModelSelectGroup[];
  thoughtOption: ZCodeConfigOption | null;
} {
  const { groupLabel, providerId, modelId, currentEffort } = params;
  const services = useBaseWorkspaceServices();
  const { settings } = useSettings({ services });
  const enabled = settings?.opencodeFreeEnabled === true;
  const visibleModels = settings?.opencodeVisibleModels;
  const state = useOpencodeModelListState(services.opencodeService, enabled);

  const groups = useMemo(
    () =>
      enabled && state.list
        ? buildOpencodeModelSelectGroups(state.list, groupLabel, visibleModels)
        : [],
    [enabled, state.list, groupLabel, visibleModels],
  );
  const thoughtOption = useMemo(
    () =>
      enabled
        ? buildOpencodeThoughtOption({
            list: state.list,
            providerId,
            modelId,
            currentValue: currentEffort,
          })
        : null,
    [enabled, state.list, providerId, modelId, currentEffort],
  );
  return { groups, thoughtOption };
}

/**
 * Readiness of opencode as an external model source for the composer readiness gate. The gate
 * consumes it as a generic "an external engine offers models" signal, not as an opencode branch.
 * Without a local `opencode-service` it is `missing` at once.
 */
export function useOpencodeModelReadiness(params?: {
  /** Root hanya perlu membaca daftar saat belum ada akun dan registry kosong. */
  enabled?: boolean;
}): ExternalEngineModelReadiness {
  const requested = params?.enabled ?? true;
  const services = useBaseWorkspaceServices();
  const { settings, loading: settingsLoading } = useSettings({ services });
  // Settings → Model "Opencode (Free)" switch: an off switch is not a model source at all.
  const enabledSetting = settings?.opencodeFreeEnabled === true;
  const active = requested && enabledSetting;
  const state = useOpencodeModelListState(services.opencodeService, active);
  return useMemo(() => {
    if (!services.opencodeService) return "missing";
    // 设置仍在读取时先保持 checking，避免开关其实已开却先闪出 onboarding "tambah provider"。
    // 读取失败（loading=false, settings=null）则按未开启处理，不能永远卡在 checking。
    if (requested && settings === null) return settingsLoading ? "checking" : "missing";
    if (!enabledSetting) return "missing";
    if (!state.list) {
      if (state.loaded) return "missing";
      return active ? "checking" : "missing";
    }
    return state.list.models.length > 0 ? "ready" : "missing";
  }, [
    active,
    enabledSetting,
    requested,
    services.opencodeService,
    settings,
    settingsLoading,
    state.list,
    state.loaded,
  ]);
}
