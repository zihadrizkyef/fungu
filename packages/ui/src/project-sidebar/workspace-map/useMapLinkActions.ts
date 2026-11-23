import { useCallback, useEffect, useMemo, useState } from "react";
import {
  linkPortsMap,
  portsFor,
  readLinkPorts,
  writeLinkPorts,
  type MapLinkPort,
} from "./map-links.js";

/**
 * Stored wire ports of the map (T-261): which edge of each card its incoming wire
 * touches, kept in `fungu:project-map:links`.
 *
 * The connect/re-parent gesture itself is **dormant since T-267**: its mutation path
 * went through the deleted synthetic group store, and the replacement writes
 * `projectService.saveProject({ parentId })` — that lands with the menu work in
 * T-268. Until then the rules refuse everything, so no connect dot is drawn and no
 * stored port is written by a gesture.
 */

/** The gesture asks these on every pointer move; keep them cheap and pure. */
export interface MapLinkRules {
  /** The card can start a wire (a group or a project). */
  canSource(key: string): boolean;
  /** A wire from `sourceKey` may end at `targetKey` (the target becomes the child). */
  canLink(sourceKey: string, targetKey: string): boolean;
  /** The wire pointing at this card can be pulled off. */
  canDetach(childKey: string): boolean;
  portsOf(childKey: string): { from: MapLinkPort; to: MapLinkPort };
}

export function useMapLinkActions() {
  const [portsState] = useState(readLinkPorts);
  useEffect(() => {
    writeLinkPorts(portsState);
  }, [portsState]);

  const ports = useMemo(() => linkPortsMap(portsState), [portsState]);

  const rules = useMemo<MapLinkRules>(
    () => ({
      // Dormant until T-268 (connect = saveProject({ parentId })). Returning false
      // keeps the connect dot and the wire hit paths off the canvas.
      canSource() {
        return false;
      },
      canLink() {
        return false;
      },
      canDetach() {
        return false;
      },
      portsOf(childKey) {
        return portsFor(portsState, childKey);
      },
    }),
    [portsState],
  );

  /** Resolve a connect gesture; never runs while the rules refuse everything. */
  const link = useCallback((_sourceKey: string, _targetKey: string): boolean => false, []);

  /** Pull the wire off a card; never runs while the rules refuse everything. */
  const detach = useCallback((_childKey: string): boolean => false, []);

  return { rules, link, detach, ports };
}
