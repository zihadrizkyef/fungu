import {
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  MIN_CARD_HEIGHT,
  cardContentHeight,
  cardMinHeight,
  type CardContent,
} from "./card-size.js";
import { computeOffset, passesThreshold, roundOffset } from "./drag.js";
import type { Camera } from "./gesture.js";
import { gridWorldStep, snapOffset } from "./grid.js";
import { clearSize, offsetOf, setOffset, setSize, type LayoutStore } from "./layout-store.js";
import { MAP_ROOT_KEY, type MapNode, type MapTask } from "./model.js";
import { groupCardContent } from "./map-forest.js";
import {
  LINK_DOT_HIT_RADIUS,
  linkDotHit,
  middlePort,
  nearestEdge,
  type MapLinkPort,
} from "./map-links.js";
import {
  isResizeSide,
  resizeBox,
  resizeOffset,
  type Box,
  type ResizeResult,
  type ResizeSide,
} from "./resize.js";
import { selectionAfterClick, selectionAfterContextMenu } from "./selection.js";
import type { MapMenuTarget } from "./useMapNodeActions.js";
import type { MapLinkRules } from "./useMapLinkActions.js";

/**
 * Pointer, click and context-menu handling of the map canvas (T-173, T-184).
 *
 * Split out of `WorkspaceMap.tsx` when the card menu arrived: the canvas uses event
 * delegation (a card only carries `data-map-key`), so all gestures live in one place
 * instead of one handler per card. Behaviour is the legacy one (K-09): background
 * drag pans, dragging a card offsets it, eight handles resize it, gestures never go
 * through the 0.4 s tween, and the click that follows a drag or resize is swallowed.
 *
 * Connect gestures (T-261) live here too: hovering near a card edge shows a connect
 * dot on that edge, dragging the dot draws a wire to another card, and dragging an
 * existing wire pulls it off (release on empty = disconnect, on a card = re-parent).
 * What may connect to what is decided by `map-links.ts`, never by the pointer.
 */

const CORNER_RESET_MS = 400;
/** How long a click after a drag/resize is ignored (ms). */
const CLICK_SUPPRESS_MS = 350;

/**
 * The size maths read a `CardContent`; a layout node carrying a group view gets
 * its subtree facts reshaped first (T-174). Every other kind fits structurally.
 */
function contentOfNode(node: MapNode): CardContent {
  if (node.kind === "group" && node.group) {
    return groupCardContent(node.group, node.folded ?? false);
  }
  const { group: _group, childCount: _count, ...rest } = node;
  return rest;
}

interface PanSession {
  pointerId: number;
  startX: number;
  startY: number;
  origin: Camera;
}

interface DragSession {
  pointerId: number;
  key: string;
  startX: number;
  startY: number;
  startOffset: { x: number; y: number };
  base: MapNode;
  moved: boolean;
}

/**
 * Offset while a card is dragged: the pointer movement divided by the zoom, then
 * snapped so the card comes to rest on a dot that is actually drawn at this zoom
 * (`grid.ts`). The preview and the stored offset use the same rule, so the card does
 * not jump on drop.
 */
function dragOffset(drag: DragSession, dx: number, dy: number, zoom: number) {
  return snapOffset(
    drag.base,
    computeOffset(drag.startOffset, dx, dy, zoom),
    gridWorldStep(zoom),
  );
}

interface ResizeSession {
  pointerId: number;
  key: string;
  side: ResizeSide;
  startX: number;
  startY: number;
  /** Box from the base layout (without offsets), so the saved offset stays correct. */
  base: Box;
  /** Box currently on screen (base layout plus the stored offset). */
  startBox: Box;
  configuredHeight: number | null;
  /** Card being resized; its content height sets the minimum height (T-192). */
  node: MapNode | undefined;
  last: ResizeResult | null;
}

/** Card box being dragged or resized, drawn instead of the stored one. */
export interface MapPreview {
  key: string;
  box: Box;
}

/** Connect dot shown on the card edge nearest the pointer (T-261). */
export interface MapHoverLink {
  key: string;
  port: MapLinkPort;
}

/** The wire being dragged, in world coordinates (what the wire layer draws). */
export interface MapLinkView {
  mode: "new" | "rewire";
  /** Parent card (`new`: where the drag started). */
  sourceKey: string;
  /** Rewire: the card whose incoming wire is being pulled off. */
  childKey: string | null;
  /** Port on the parent. */
  fromPort: MapLinkPort;
  /** Rewire: the child's fixed port (the wire keeps touching that edge). */
  childPort: MapLinkPort | null;
  /** Loose end of the wire, under the pointer. */
  pointer: { x: number; y: number };
  targetKey: string | null;
  targetPort: MapLinkPort | null;
  /** The hovered target may accept the link. */
  valid: boolean;
}

interface LinkSession {
  mode: "new" | "rewire";
  pointerId: number;
  sourceKey: string;
  sourcePort: MapLinkPort;
  childKey: string | null;
  childPort: MapLinkPort | null;
  pointer: { x: number; y: number };
  targetKey: string | null;
  targetPort: MapLinkPort | null;
  valid: boolean;
}

/** Ports compare by edge and a rounded position, so idle moves never re-render. */
function samePort(left: MapLinkPort, right: MapLinkPort): boolean {
  return left.side === right.side && Math.abs(left.t - right.t) < 0.001;
}

export function useMapPointer({
  cameraRef,
  layoutStore,
  baseNodeByKey,
  displayNodeByKey,
  setDirect,
  updateLayoutStore,
  skipNextFit,
  setSelectedKeys,
  openTask,
  openMenu,
  linkRules,
  onLink,
  onDetach,
}: {
  cameraRef: React.RefObject<Camera>;
  layoutStore: LayoutStore;
  /** Layout without offsets/sizes: the base for drag and resize maths. */
  baseNodeByKey: ReadonlyMap<string, MapNode>;
  /** Layout on screen: what the pointer actually grabbed. */
  displayNodeByKey: ReadonlyMap<string, MapNode>;
  setDirect(camera: Camera): void;
  updateLayoutStore(updater: (store: LayoutStore) => LayoutStore): void;
  skipNextFit(): void;
  setSelectedKeys(updater: (current: ReadonlySet<string>) => ReadonlySet<string>): void;
  openTask(task: MapTask): void;
  openMenu(target: MapMenuTarget): void;
  /** What may connect to what, from the current forest and group store. */
  linkRules: MapLinkRules;
  onLink(sourceKey: string, targetKey: string, from: MapLinkPort, to: MapLinkPort): void;
  onDetach(childKey: string): void;
}) {
  const [preview, setPreview] = useState<MapPreview | null>(null);
  const [panning, setPanning] = useState(false);
  const [link, setLink] = useState<MapLinkView | null>(null);
  const [hoverLink, setHoverLink] = useState<MapHoverLink | null>(null);

  const panRef = useRef<PanSession | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const resizeRef = useRef<ResizeSession | null>(null);
  const linkRef = useRef<LinkSession | null>(null);
  const suppressClickUntilRef = useRef(0);
  const cornerPressRef = useRef<{ key: string; at: number } | null>(null);

  /** Pointer position in world coordinates (the space the cards live in). */
  const worldPoint = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const camera = cameraRef.current;
    return {
      x: (event.clientX - rect.left - camera.x) / camera.k,
      y: (event.clientY - rect.top - camera.y) / camera.k,
    };
  };

  /**
   * Topmost linkable card under a world point (later layout entries are drawn on
   * top). `margin` expands the card box: the connect dot straddles the border, so a
   * pointer just outside the card still belongs to it.
   */
  const cardAt = (
    point: { x: number; y: number },
    exclude: ReadonlySet<string>,
    margin = 0,
  ) => {
    const nodes = [...displayNodeByKey.values()];
    for (let index = nodes.length - 1; index >= 0; index -= 1) {
      const node = nodes[index]!;
      if (node.kind !== "group" && node.kind !== "project" && node.kind !== "task") continue;
      if (exclude.has(node.key)) continue;
      if (
        point.x >= node.x - margin &&
        point.x <= node.x + node.w + margin &&
        point.y >= node.y - margin &&
        point.y <= node.y + node.h + margin
      ) {
        return node;
      }
    }
    return null;
  };

  /**
   * Dot mode by position (T-261): inside the middle circle of an edge, the card is a
   * connect handle. Everywhere else the resize handles own the edge, so the mode is
   * decided once, not by which overlay happens to be under the pointer.
   */
  const dotAt = (point: { x: number; y: number }): MapHoverLink | null => {
    const node = cardAt(point, new Set(), LINK_DOT_HIT_RADIUS);
    if (!node || !linkRules.canSource(node.key)) return null;
    const hit = linkDotHit(node, point.x, point.y);
    return hit ? { key: node.key, port: hit.port } : null;
  };

  /** Connect dot shown only while the pointer is in the middle circle of an edge. */
  const hoverAt = (point: { x: number; y: number }): MapHoverLink | null => dotAt(point);

  /** Track the hovered target and its edge while a connect gesture is running. */
  const updateLink = (event: ReactPointerEvent<HTMLDivElement>) => {
    const session = linkRef.current;
    if (!session) return;
    const point = worldPoint(event);
    const exclude = new Set<string>(
      session.mode === "new" ? [session.sourceKey] : [session.childKey ?? ""],
    );
    const target = cardAt(point, exclude, LINK_DOT_HIT_RADIUS);
    // The target port is always the middle of the side nearest the pointer.
    const targetPort = target ? middlePort(nearestEdge(target, point.x, point.y).side) : null;
    const valid =
      target !== null &&
      (session.mode === "new"
        ? linkRules.canLink(session.sourceKey, target.key)
        : session.childKey !== null && linkRules.canLink(target.key, session.childKey));
    linkRef.current = {
      ...session,
      pointer: point,
      targetKey: target?.key ?? null,
      targetPort,
      valid,
    };
    setLink({
      mode: session.mode,
      sourceKey: session.sourceKey,
      childKey: session.childKey,
      fromPort: session.sourcePort,
      childPort: session.childPort,
      pointer: point,
      targetKey: target?.key ?? null,
      targetPort,
      valid,
    });
  };

  /** Start a wire from a card port (dot overlay or the middle-circle rule). */
  const startNewLink = (
    key: string,
    port: MapLinkPort,
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const pointer = worldPoint(event);
    setDirect(cameraRef.current);
    linkRef.current = {
      mode: "new",
      pointerId: event.pointerId,
      sourceKey: key,
      sourcePort: port,
      childKey: null,
      childPort: null,
      pointer,
      targetKey: null,
      targetPort: null,
      valid: false,
    };
    setHoverLink(null);
    setLink({
      mode: "new",
      sourceKey: key,
      childKey: null,
      fromPort: port,
      childPort: null,
      pointer,
      targetKey: null,
      targetPort: null,
      valid: false,
    });
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    // A new gesture starts clean: any pending click suppression is irrelevant now.
    suppressClickUntilRef.current = 0;
    const target = event.target as HTMLElement;
    if (target.closest("[data-no-drag]")) return;

    // Connect dot (T-261) wins over the resize handles and the card drag: it sits on
    // the card edge. The dot is drawn by the wire layer, not inside the card.
    const linkHandle = target.closest<HTMLElement>("[data-link-handle]");
    if (linkHandle && event.button === 0) {
      const linkKey = linkHandle.dataset.linkKey;
      const side = linkHandle.dataset.linkSide;
      const t = Number(linkHandle.dataset.linkT);
      if (!linkKey || !side || !Number.isFinite(t)) return;
      startNewLink(linkKey, { side: side as MapLinkPort["side"], t }, event);
      return;
    }

    // Existing wire: pull it off its parent. Release on empty = disconnect; on a card
    // = re-parent the child there (`map-links.ts` decides whether that is allowed).
    const wire = target.closest<HTMLElement>("[data-wire-child]");
    if (wire && event.button === 0) {
      const childKey = wire.dataset.wireChild;
      if (!childKey || !linkRules.canDetach(childKey)) return;
      const childPort = linkRules.portsOf(childKey).to;
      const pointer = worldPoint(event);
      setDirect(cameraRef.current);
      linkRef.current = {
        mode: "rewire",
        pointerId: event.pointerId,
        sourceKey: childKey,
        sourcePort: childPort,
        childKey,
        childPort,
        pointer,
        targetKey: null,
        targetPort: null,
        valid: false,
      };
      setHoverLink(null);
      setLink({
        mode: "rewire",
        sourceKey: childKey,
        childKey,
        fromPort: childPort,
        childPort,
        pointer,
        targetKey: null,
        targetPort: null,
        valid: false,
      });
      event.currentTarget.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }

    // Middle of an edge = connect mode, even when the DOM target under the pointer is
    // a resize handle. Outside that circle the resize branch below takes over.
    const dot = dotAt(worldPoint(event));
    if (dot && event.button === 0) {
      startNewLink(dot.key, dot.port, event);
      return;
    }

    const handle = target.closest<HTMLElement>("[data-resize-side]");
    const nodeElement = target.closest<HTMLElement>("[data-map-node]");
    const key = nodeElement?.dataset.mapKey;
    setHoverLink(null);

    if (handle && nodeElement && key && event.button === 0) {
      const side = handle.dataset.resizeSide;
      const base = baseNodeByKey.get(key);
      const shown = displayNodeByKey.get(key);
      if (!base || !shown || !isResizeSide(side)) return;
      // Double press on the bottom-right corner = initial size. `dblclick` cannot be
      // used because the pointer is captured by the canvas (legacy T-092).
      const now = performance.now();
      const lastPress = cornerPressRef.current;
      cornerPressRef.current = side === "se" ? { key, at: now } : null;
      if (
        side === "se" &&
        lastPress &&
        lastPress.key === key &&
        now - lastPress.at < CORNER_RESET_MS
      ) {
        cornerPressRef.current = null;
        updateLayoutStore((store) => clearSize(store, key));
        return;
      }
      setDirect(cameraRef.current);
      resizeRef.current = {
        pointerId: event.pointerId,
        key,
        side,
        startX: event.clientX,
        startY: event.clientY,
        base,
        startBox: shown,
        configuredHeight: layoutStore[key]?.h ?? null,
        node: base,
        last: null,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      setPreview({ key, box: shown });
      event.preventDefault();
      return;
    }

    if (nodeElement && key && event.button === 0) {
      const base = baseNodeByKey.get(key);
      if (!base) return;
      setDirect(cameraRef.current);
      dragRef.current = {
        pointerId: event.pointerId,
        key,
        startX: event.clientX,
        startY: event.clientY,
        startOffset: offsetOf(layoutStore, key) ?? { x: 0, y: 0 },
        base,
        moved: false,
      };
      return;
    }

    setDirect(cameraRef.current);
    panRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: cameraRef.current,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setPanning(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const linking = linkRef.current;
    if (linking && linking.pointerId === event.pointerId) {
      updateLink(event);
      return;
    }

    const resize = resizeRef.current;
    if (resize && resize.pointerId === event.pointerId) {
      const zoom = cameraRef.current.k;
      const result = resizeBox(
        resize.startBox,
        resize.side,
        (event.clientX - resize.startX) / zoom,
        (event.clientY - resize.startY) / zoom,
        resize.configuredHeight,
        (width) =>
          resize.node ? cardContentHeight(contentOfNode(resize.node), width) : MIN_CARD_HEIGHT,
        resize.node ? cardMinHeight(resize.node.kind) : MIN_CARD_HEIGHT,
      );
      resize.last = result;
      setPreview({ key: resize.key, box: result.box });
      return;
    }

    const drag = dragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.moved) {
        if (!passesThreshold(dx, dy)) return;
        drag.moved = true;
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      // Follow the pointer immediately, no tween (K-09), snapped to the map grid.
      const offset = dragOffset(drag, dx, dy, cameraRef.current.k);
      setPreview({
        key: drag.key,
        box: { ...drag.base, x: drag.base.x + offset.x, y: drag.base.y + offset.y },
      });
      return;
    }

    const pan = panRef.current;
    if (pan && pan.pointerId === event.pointerId) {
      setDirect({
        ...pan.origin,
        x: pan.origin.x + (event.clientX - pan.startX),
        y: pan.origin.y + (event.clientY - pan.startY),
      });
      return;
    }

    // Idle: show the connect dot on the edge nearest the pointer.
    const next = hoverAt(worldPoint(event));
    setHoverLink((current) => {
      if (current === next) return current;
      if (current && next && current.key === next.key && samePort(current.port, next.port)) {
        return current;
      }
      return next;
    });
  };

  /** Resolve a connect gesture: make the link, re-parent, detach, or cancel. */
  const finishLink = (cancelled: boolean) => {
    const session = linkRef.current;
    linkRef.current = null;
    setLink(null);
    setHoverLink(null);
    suppressClickUntilRef.current = performance.now() + CLICK_SUPPRESS_MS;
    if (!session || cancelled) return;
    if (session.mode === "new") {
      // Released on empty canvas: nothing was connected, nothing changes.
      if (!session.targetKey || !session.targetPort) return;
      onLink(session.sourceKey, session.targetKey, session.sourcePort, session.targetPort);
      return;
    }
    if (!session.childKey) return;
    if (!session.targetKey || !session.targetPort) {
      onDetach(session.childKey);
      return;
    }
    if (!session.childPort) return;
    onLink(session.targetKey, session.childKey, session.targetPort, session.childPort);
  };

  const endPointer = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const linking = linkRef.current;
    if (linking && linking.pointerId === event.pointerId) {
      finishLink(cancelled);
      return;
    }

    const resize = resizeRef.current;
    if (resize && resize.pointerId === event.pointerId) {
      resizeRef.current = null;
      setPreview(null);
      suppressClickUntilRef.current = performance.now() + CLICK_SUPPRESS_MS;
      if (!cancelled && resize.last) {
        const { box, height } = resize.last;
        const offset = roundOffset(resizeOffset(resize.base, box));
        updateLayoutStore((store) => {
          const withOffset = setOffset(store, resize.key, offset);
          return setSize(withOffset, resize.key, { w: box.w, h: height ?? undefined });
        });
        skipNextFit();
      }
      return;
    }

    const drag = dragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      dragRef.current = null;
      setPreview(null);
      if (!drag.moved) return;
      suppressClickUntilRef.current = performance.now() + CLICK_SUPPRESS_MS;
      if (cancelled) return;
      const offset = dragOffset(
        drag,
        event.clientX - drag.startX,
        event.clientY - drag.startY,
        cameraRef.current.k,
      );
      updateLayoutStore((store) => setOffset(store, drag.key, offset));
      return;
    }

    const pan = panRef.current;
    if (pan && pan.pointerId === event.pointerId) {
      panRef.current = null;
      setPanning(false);
    }
  };

  /**
   * The click that follows a drag or resize must not select or open anything. Only a
   * click within a short window is swallowed, and toolbar controls are never touched:
   * a boolean flag could otherwise eat the next unrelated click when the browser does
   * not emit the follow-up click (pointer capture).
   */
  const onClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (performance.now() > suppressClickUntilRef.current) return;
    const target = event.target as HTMLElement;
    if (target.closest("[data-no-drag]")) return;
    suppressClickUntilRef.current = 0;
    event.stopPropagation();
  };

  const onClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("[data-resize-side]") || target.closest("[data-link-handle]")) return;
    const node = target.closest<HTMLElement>("[data-map-node]");
    const key = node?.dataset.mapKey;
    if (node && key) {
      const additive = event.ctrlKey || event.metaKey;
      setSelectedKeys((current) => selectionAfterClick(current, key, additive));
      // Legacy parity: a plain click on a chat opens it, while a project click only
      // selects (double click creates a chat, the chevron folds). Ctrl/⌘+click never
      // opens anything. The title is the one exception: it is the double-click rename
      // target (T-194), so a single click there only selects.
      if (!additive && node.dataset.kind === "task" && !target.closest("[data-map-title]")) {
        const task = displayNodeByKey.get(key)?.task;
        if (task) openTask(task);
      }
      return;
    }
    // Empty canvas: a plain click clears the selection, Ctrl/⌘+click keeps it so the
    // user can start a multi-select from the background (legacy `saatKlik`).
    if (target === event.currentTarget || target.dataset.mapWorld === "true") {
      if (!event.ctrlKey && !event.metaKey) setSelectedKeys(() => new Set());
    }
  };

  /**
   * Right click opens the card menu (T-184, legacy `KartuNode.tsx:298-301`). A
   * multi-selection survives like the legacy `onMenu`; otherwise the card is selected
   * first, so it is clear which card the menu is for. On the empty canvas it opens the
   * canvas menu ("Proyek baru…", "Node baru"), which lived on the synthetic root card
   * before T-257.
   */
  const onContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const node = target.closest<HTMLElement>("[data-map-node]");
    const key = node?.dataset.mapKey;
    const kind = node?.dataset.kind;
    event.preventDefault();
    if (!node) {
      if (target === event.currentTarget || target.dataset.mapWorld === "true") {
        openMenu({ key: MAP_ROOT_KEY, kind: "root", x: event.clientX, y: event.clientY });
      }
      return;
    }
    if (!key) return;
    if (kind !== "project" && kind !== "task" && kind !== "group") return;
    setSelectedKeys((current) => selectionAfterContextMenu(current, key));
    openMenu({ key, kind, x: event.clientX, y: event.clientY });
  };

  return {
    preview,
    panning,
    link,
    hoverLink,
    setPreview,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => endPointer(event, false),
      onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => endPointer(event, true),
      onPointerLeave: () => {
        if (!linkRef.current) setHoverLink(null);
      },
      onClickCapture,
      onClick,
      onContextMenu,
    },
  };
}
