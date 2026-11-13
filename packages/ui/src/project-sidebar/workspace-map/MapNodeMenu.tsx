import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/components/lib/utils.js";
import type { MapMenuAction } from "./node-actions.js";

/**
 * Card menu of the project map (T-184), ported from the legacy `MenuNode.tsx`.
 *
 * Opened from the card's ⋯ button or a right click. Positioned in **screen**
 * coordinates and clamped to the window, so the menu never scales with the canvas
 * zoom. Keyboard: ↑/↓ cycle the items, Esc closes (legacy behaviour), and the first
 * enabled entry takes focus.
 */

export interface MapMenuItem {
  id: MapMenuAction;
  label: string;
  icon: ReactNode;
  shortcut?: string;
  /** Small grey note to the right of the label (e.g. why an entry is disabled). */
  note?: string;
  danger?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
}

const EDGE = 8;

export function MapNodeMenu({
  x,
  y,
  title,
  items,
  onSelect,
  onClose,
}: {
  /** Screen coordinates of the opening click. */
  x: number;
  y: number;
  /** Accessible name, e.g. "Aksi untuk Kartu". */
  title: string;
  items: readonly MapMenuItem[];
  onSelect(action: MapMenuAction): void;
  onClose(): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x, y });

  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    setPosition({
      x: Math.max(EDGE, Math.min(x, window.innerWidth - box.width - EDGE)),
      y: Math.max(EDGE, Math.min(y, window.innerHeight - box.height - EDGE)),
    });
  }, [x, y]);

  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as globalThis.Node)) onClose();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [onClose]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const buttons = [
      ...(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []),
    ];
    if (!buttons.length) return;
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    buttons[(index + step + buttons.length) % buttons.length]?.focus();
  };

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={title}
      data-testid="project-map-menu"
      className="fungu-menu"
      style={{ left: position.x, top: position.y }}
      onKeyDown={onKeyDown}
      onContextMenu={(event) => event.preventDefault()}
    >
      {items.map((item) => (
        <div key={item.id} className={cn(item.separatorBefore && "fungu-menu-sep")}>
          <button
            type="button"
            role="menuitem"
            data-testid={`project-map-menu-${item.id}`}
            disabled={item.disabled}
            className={cn("fungu-menu-item", item.danger && "fungu-menu-danger")}
            onClick={() => onSelect(item.id)}
          >
            <span className="fungu-menu-icon" aria-hidden="true">
              {item.icon}
            </span>
            <span className="fungu-menu-label">{item.label}</span>
            {item.note ? <small className="fungu-menu-note">{item.note}</small> : null}
            {item.shortcut ? <kbd className="fungu-menu-kbd">{item.shortcut}</kbd> : null}
          </button>
        </div>
      ))}
    </div>
  );
}
