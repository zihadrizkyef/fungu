import { useEffect, useMemo, useState } from "react";
import type { OpencodeModelList } from "@zcode/shared/opencode";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { buildOpencodeModelSelectGroup } from "./opencodeComposerOptions.js";

type OpencodeServiceRef = object;

/**
 * Every session switch remounts the composer; the list would start from null and the menu would
 * appear late. The last list is cached per service instance: shown at once on mount, then
 * refreshed in the background (stale-while-revalidate).
 */
const lastModelLists = new WeakMap<OpencodeServiceRef, OpencodeModelList>();

/**
 * Composer side of opencode: the "opencode (free)" model group. `null` when the local Host has no
 * `opencode-service` (Web, phone, remote), opencode is not installed, or it offers no free model.
 */
export function useOpencodeComposerModels(params: { groupLabel: string }): {
  group: ModelSelectGroup | null;
} {
  const { groupLabel } = params;
  const services = useBaseWorkspaceServices();
  const opencodeService = services.opencodeService;
  const [list, setList] = useState<OpencodeModelList | null>(() =>
    opencodeService ? (lastModelLists.get(opencodeService) ?? null) : null,
  );

  useEffect(() => {
    if (!opencodeService) {
      setList(null);
      return;
    }
    let active = true;
    const cached = lastModelLists.get(opencodeService);
    if (cached) setList(cached);
    opencodeService
      .getModels()
      .then((next) => {
        lastModelLists.set(opencodeService, next);
        if (active) setList(next);
      })
      .catch(() => {
        if (active && !lastModelLists.has(opencodeService)) setList(null);
      });
    return () => {
      active = false;
    };
  }, [opencodeService]);

  const group = useMemo(
    () => (list ? buildOpencodeModelSelectGroup(list, groupLabel) : null),
    [list, groupLabel],
  );
  return { group };
}
