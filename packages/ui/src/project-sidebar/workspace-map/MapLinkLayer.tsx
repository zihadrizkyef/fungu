import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { portAnchor, type MapLinkPort } from "./map-links.js";
import type { MapHoverLink } from "./useMapPointer.js";

/**
 * Connect affordances of the map (T-261), drawn above the cards inside the world:
 * the dot that appears on the card edge nearest the pointer, and — while a wire is
 * being dragged — the ring and dot of the hovered target. Both are absolutely
 * positioned in world coordinates, so they pan and zoom with the cards without any
 * per-card wiring.
 *
 * The dot is the only interactive part: the canvas pointer handler recognises
 * `data-link-handle` before card dragging and resizing.
 */

type LinkBox = { x: number; y: number; w: number; h: number };

const DOT_SIZE = 15;

function dotStyle(box: LinkBox | undefined, port: MapLinkPort) {
  if (!box) return undefined;
  const anchor = portAnchor(box, port);
  return { left: anchor.x - DOT_SIZE / 2, top: anchor.y - DOT_SIZE / 2 };
}

export function MapLinkLayer({
  boxes,
  hover,
  target,
}: {
  /** Displayed boxes (a card follows the pointer while it is dragged). */
  boxes: ReadonlyMap<string, LinkBox>;
  /** Edge dot under the pointer; hidden while a wire is being dragged. */
  hover: MapHoverLink | null;
  /** Card under the loose end of the wire, with the edge the wire would touch. */
  target: { key: string; port: MapLinkPort; valid: boolean } | null;
}) {
  const { intl } = useZCodeIntl();
  const hoverBox = hover ? boxes.get(hover.key) : undefined;
  const hoverStyle = hover ? dotStyle(hoverBox, hover.port) : undefined;
  const targetBox = target ? boxes.get(target.key) : undefined;
  const targetStyle = target ? dotStyle(targetBox, target.port) : undefined;

  return (
    <div className="fungu-link-layer" aria-hidden={hover ? undefined : true}>
      {targetBox ? (
        <div
          className="fungu-link-target"
          data-testid="project-map-link-target"
          data-invalid={target?.valid === false ? "true" : undefined}
          style={{
            left: targetBox.x - 4,
            top: targetBox.y - 4,
            width: targetBox.w + 8,
            height: targetBox.h + 8,
          }}
        />
      ) : null}
      {targetStyle ? (
        <span
          className="fungu-link-target-dot"
          data-invalid={target?.valid === false ? "true" : undefined}
          style={targetStyle}
        />
      ) : null}
      {hover && hoverStyle ? (
        <span
          role="button"
          tabIndex={-1}
          className="fungu-link-dot"
          data-testid="project-map-link-dot"
          data-link-handle="true"
          data-link-key={hover.key}
          data-link-side={hover.port.side}
          data-link-t={String(hover.port.t)}
          title={intl.formatMessage({ id: "map.linkHandle" })}
          aria-label={intl.formatMessage({ id: "map.linkHandle" })}
          style={hoverStyle}
        />
      ) : null}
    </div>
  );
}
