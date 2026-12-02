import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import type { OpencodeModelList } from "@zcode/shared/opencode";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { buildOpencodeModelSelectGroup } from "./opencodeComposerOptions.js";

type OpencodeService = NonNullable<ReturnType<typeof useBaseWorkspaceServices>["opencodeService"]>;

/**
 * Readiness of external-engine models for the composer gate. `checking` while the model list is
 * still being read, so the gate keeps waiting instead of showing the "add provider" onboarding.
 */
export type ExternalEngineModelReadiness = "checking" | "ready" | "missing";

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
  const state = useSyncExternalStore(
    store ? subscribe : EMPTY_SUBSCRIBE,
    getSnapshot,
    getSnapshot,
  );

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
 * Composer side of opencode: the "opencode (free)" model group. `null` when the local Host has no
 * `opencode-service` (Web, phone, remote), opencode is not installed, or it offers no free model.
 */
export function useOpencodeComposerModels(params: { groupLabel: string }): {
  group: ModelSelectGroup | null;
} {
  const { groupLabel } = params;
  const services = useBaseWorkspaceServices();
  const state = useOpencodeModelListState(services.opencodeService);

  const group = useMemo(
    () => (state.list ? buildOpencodeModelSelectGroup(state.list, groupLabel) : null),
    [state.list, groupLabel],
  );
  return { group };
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
  const enabled = params?.enabled ?? true;
  const services = useBaseWorkspaceServices();
  const state = useOpencodeModelListState(services.opencodeService, enabled);
  return useMemo(() => {
    if (!services.opencodeService) return "missing";
    if (!state.list) {
      if (state.loaded) return "missing";
      return enabled ? "checking" : "missing";
    }
    return state.list.models.length > 0 ? "ready" : "missing";
  }, [enabled, services.opencodeService, state.list, state.loaded]);
}
