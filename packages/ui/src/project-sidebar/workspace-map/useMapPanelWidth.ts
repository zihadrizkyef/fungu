import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "./animation.js";
import {
  PANEL_CLOSED,
  PANEL_OPEN,
  panelClosing,
  panelOpening,
  panelReleaseDelay,
  type MapPanelPresence,
} from "./panel-width.js";

/**
 * Presence of the "Semua chat" panel column (T-195).
 *
 * Opening mounts the column at width 0 and expands it two frames later, so the CSS
 * width transition has a starting value (the legacy `bukaDaftar` did the same with
 * `requestAnimationFrame`). Closing collapses immediately and drops the content only
 * after the 0.4 s transition, so the panel slides out instead of vanishing.
 * `prefers-reduced-motion` mounts and drops it at once, matching the disabled CSS
 * transition.
 */
export function useMapPanelWidth(open: boolean): MapPanelPresence {
  const [presence, setPresence] = useState<MapPanelPresence>(PANEL_CLOSED);
  const presenceRef = useRef(presence);
  presenceRef.current = presence;

  useEffect(() => {
    if (open) {
      setPresence((current) => panelOpening(current));
      if (prefersReducedMotion()) {
        setPresence(PANEL_OPEN);
        return;
      }
      let inner = 0;
      const outer = requestAnimationFrame(() => {
        inner = requestAnimationFrame(() => setPresence(PANEL_OPEN));
      });
      return () => {
        cancelAnimationFrame(outer);
        cancelAnimationFrame(inner);
      };
    }

    const release = panelReleaseDelay(false, presenceRef.current);
    setPresence((current) => panelClosing(current));
    if (release === null) return;
    const timer = window.setTimeout(() => setPresence(PANEL_CLOSED), release);
    return () => window.clearTimeout(timer);
  }, [open]);

  return presence;
}
