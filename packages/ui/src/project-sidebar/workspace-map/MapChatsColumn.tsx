import type { ReactNode } from "react";
import { cn } from "@/components/lib/utils.js";
import { panelColumnWidth } from "./panel-width.js";

/**
 * Column that holds the "Semua chat" panel (T-195).
 *
 * The legacy panel was a sibling of the canvas that pushed it aside; the map used to
 * draw it as a 320 px overlay. The width is the animated value, the content keeps its
 * own 440 px so rows never reflow mid-animation, and the column only unmounts after
 * the close transition has finished (`useMapPanelWidth`).
 */
export function MapChatsColumn({
  mounted,
  expanded,
  hidden,
  children,
}: {
  mounted: boolean;
  expanded: boolean;
  /** True while the panel is logically closed (still sliding out). */
  hidden: boolean;
  children: ReactNode;
}) {
  return (
    <aside
      className={cn("fungu-panel-col", expanded && "fungu-panel-col-open")}
      style={{ width: panelColumnWidth(expanded) }}
      data-testid="project-map-chats-column"
      aria-hidden={hidden || !mounted}
    >
      {mounted ? children : null}
    </aside>
  );
}
