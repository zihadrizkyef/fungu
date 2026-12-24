import { useEffect, useMemo, useRef, type RefObject } from "react";
import { isEscapeOwnedByEventPath } from "@/v4/composer/escapeStop.js";
import type { ChatPanelEscapeController, ChatPanelStopTarget } from "./contract.js";

export const ESCAPE_HOLD_MS = 600;

/** Lapisan kanvas yang menutup diri dengan Esc tanpa `preventDefault`. */
const CANVAS_LAYER_SELECTOR =
  "[data-canvas-readcard], [data-canvas-menu], .fungu-canvas-menu, .fungu-canvas-pick-bar";
const TOOLTIP_SELECTOR = '[data-slot="tooltip-content"]';
const RADIX_LAYER_SELECTOR = [
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[role="menu"]',
  '[role="listbox"]',
  '[data-slot="popover-content"]',
].join(", ");

interface EscapeKeysController extends ChatPanelEscapeController {
  currentTarget(): ChatPanelStopTarget | null;
  setHolding(holding: boolean): void;
}

function createController(): EscapeKeysController {
  let target: ChatPanelStopTarget | null = null;
  let holding = false;
  const listeners = new Set<() => void>();
  return {
    registerStopTarget(next) {
      target = next;
      return () => {
        if (target === next) target = null;
      };
    },
    currentTarget: () => target,
    isHolding: () => holding,
    setHolding(next) {
      if (holding === next) return;
      holding = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * Pemilik tunggal keputusan Esc di panel chat mengambang (docs/fungu/esc-panel-chat.md):
 * tekan = stop, tahan = tutup panel.
 * Mengembalikan `null` saat panel tidak mengambang sehingga pane kembali ke Esc = stop.
 */
export function useChatPanelEscapeKeys({
  floating,
  visible,
  columnRef,
  conversationRef,
  onClose,
}: {
  floating: boolean;
  /**
   * Panel yang tersembunyi tetap memegang controller tanpa mendengarkan Esc. Kalau controller ikut
   * `null`, pane kembali ke Esc = stop dan Esc kedua sesudah menutup panel mematikan AI diam-diam.
   */
  visible: boolean;
  /** Seluruh kolom kanan: percakapan, terminal, dan side pane. */
  columnRef: RefObject<HTMLElement | null>;
  conversationRef: RefObject<HTMLElement | null>;
  onClose(): void;
}): ChatPanelEscapeController | null {
  const controller = useMemo(createController, []);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!floating || !visible) return;
    let armed: { consumed(): boolean; sessionId: string | undefined } | null = null;
    let timer: number | null = null;
    let canvasLayerOpen = false;
    let onlyTooltipOpen = false;

    const disarm = () => {
      armed = null;
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      controller.setHolding(false);
    };

    // Capture: lapisan harus dicatat sebelum handler miliknya sendiri menutupnya.
    const snapshotLayers = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat) return;
      disarm();
      canvasLayerOpen = document.querySelector(CANVAS_LAYER_SELECTOR) !== null;
      onlyTooltipOpen =
        document.querySelector(TOOLTIP_SELECTOR) !== null &&
        document.querySelector(RADIX_LAYER_SELECTOR) === null;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat || event.isComposing) return;
      if (event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
      if (canvasLayerOpen || isEscapeOwnedByEventPath(event)) return;
      const path = event.composedPath();
      const column = columnRef.current;
      const conversation = conversationRef.current;
      // Side pane dan terminal di kolom yang sama memakai Esc untuk isinya sendiri.
      if (column && path.includes(column) && !(conversation && path.includes(conversation))) return;

      // Tooltip yang tampil membuat Radix memanggil preventDefault; itu bukan pemakaian Esc.
      const ignorePrevented = onlyTooltipOpen;
      const press = { consumed: () => event.defaultPrevented && !ignorePrevented };
      if (press.consumed()) return;
      // Sesi dicatat saat ditekan supaya lepas tombol tidak menghentikan giliran sesi lain.
      armed = { ...press, sessionId: controller.currentTarget()?.sessionId };
      controller.setHolding(true);
      timer = window.setTimeout(() => {
        // Listener window lain bisa memakai Esc setelah listener ini, jadi diperiksa lagi di sini.
        const consumed = press.consumed();
        disarm();
        if (!consumed) onCloseRef.current();
      }, ESCAPE_HOLD_MS);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !armed) return;
      const { sessionId } = armed;
      const consumed = armed.consumed();
      disarm();
      const target = controller.currentTarget();
      if (!consumed && target && target.sessionId === sessionId) target.stop();
    };

    window.addEventListener("keydown", snapshotLayers, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", disarm);
    return () => {
      disarm();
      window.removeEventListener("keydown", snapshotLayers, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", disarm);
    };
  }, [columnRef, controller, conversationRef, floating, visible]);

  return floating ? controller : null;
}
