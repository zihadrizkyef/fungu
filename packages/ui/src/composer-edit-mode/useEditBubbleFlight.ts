import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { ComposerEditSession } from "./contract.js";
import {
  FLIGHT_MS,
  createBubbleFlight,
  findBubble,
  findComposerInput,
  findScroller,
  smoothInputResize,
  type BubbleFlight,
} from "./bubbleFlight.js";

interface ActiveEdit {
  scopeId: string;
  rowId: number;
  entityId: string;
  submitting: boolean;
  /** Pesan pengganti sudah terbang ke chat; penutupan mode edit tidak menerbangkannya lagi. */
  sent: boolean;
  /** Posisi baca sebelum jawaban dilipat; null bila sedang mengikuti dasar chat. */
  scrollTop: number | null;
}

/**
 * Fungu: menerbangkan bubble saat mode edit pesan terakhir dibuka, dibatalkan, atau dikirim
 * (docs/fungu/animasi.md#mode-edit). Hanya membaca `ComposerEditSession` dan baris proyeksi.
 */
export function useEditBubbleFlight({
  containerRef,
  sessionId,
  editSession,
  latestUserRowId,
  latestUserEntityId,
}: {
  containerRef: RefObject<HTMLElement | null>;
  sessionId: string | null;
  editSession: ComposerEditSession | undefined;
  latestUserRowId: number | undefined;
  latestUserEntityId: string | undefined;
}): void {
  const flightRef = useRef<{ container: HTMLElement; flight: BubbleFlight } | null>(null);
  const activeRef = useRef<ActiveEdit | null>(null);
  const sessionRef = useRef<string | null | undefined>(undefined);
  /** Menahan teks lama di composer tetap tak terlihat sampai pengiriman selesai. */
  const holdRef = useRef<Animation | null>(null);

  const target = editSession?.target.kind === "userQuery" ? editSession.target : undefined;
  const scopeId = target ? editSession?.scopeId : undefined;
  const submitting = editSession?.submitting === true;
  const targetRowId = target?.rowId;
  const targetEntityId = target?.entityId;

  useLayoutEffect(() => {
    const container = containerRef.current;
    const previous = activeRef.current;
    const next: ActiveEdit | null =
      scopeId !== undefined && targetRowId !== undefined && targetEntityId !== undefined
        ? {
            scopeId,
            rowId: targetRowId,
            entityId: targetEntityId,
            submitting,
            sent: previous?.scopeId === scopeId && previous.sent,
            scrollTop: previous?.scopeId === scopeId ? previous.scrollTop : null,
          }
        : null;
    activeRef.current = next;

    // Membuka sesi lain (atau mount) bukan aksi edit: jangan memutar animasi.
    if (sessionRef.current !== sessionId || !container) {
      sessionRef.current = sessionId;
      flightRef.current?.flight.dispose();
      holdRef.current?.cancel();
      holdRef.current = null;
      return;
    }
    if (flightRef.current?.container !== container) {
      flightRef.current?.flight.dispose();
      flightRef.current = { container, flight: createBubbleFlight(container) };
    }
    const { flight } = flightRef.current;
    const input = findComposerInput(container);
    if (!input) return;

    if (next && next.scopeId !== previous?.scopeId) {
      const bubble = findBubble(container, next.rowId);
      const scroller = bubble ? findScroller(bubble) : null;
      if (scroller && scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 48) {
        next.scrollTop = scroller.scrollTop;
      }
      smoothInputResize(input);
      input.animate([{ opacity: 0 }, { opacity: 0, offset: 0.72 }, { opacity: 1 }], FLIGHT_MS);
      flight.fly("toComposer", next.rowId);
      return;
    }

    // Baris pengganti tiba sebelum mode edit ditutup: terbangkan saat itu juga, kalau tidak
    // pesan barunya sudah terlihat di chat lalu menghilang lagi.
    const replaced =
      previous !== null &&
      latestUserRowId !== undefined &&
      (latestUserRowId !== previous.rowId || latestUserEntityId !== previous.entityId);
    if (next && previous && submitting && replaced && !next.sent) {
      next.sent = true;
      holdRef.current?.cancel();
      holdRef.current = input.animate([{ opacity: 0 }, { opacity: 0 }], {
        duration: 1,
        fill: "forwards",
      });
      flight.fly("toChat", latestUserRowId);
      return;
    }

    if (next) {
      if (!submitting && holdRef.current) {
        // Pengiriman ditolak: teks editan harus terlihat lagi.
        holdRef.current.cancel();
        holdRef.current = null;
        next.sent = false;
      }
      return;
    }
    if (!previous) return;

    holdRef.current?.cancel();
    holdRef.current = null;
    smoothInputResize(input);
    input.animate([{ opacity: 0 }, { opacity: 0, offset: 0.2 }, { opacity: 1 }], 240);
    if (previous.sent || latestUserRowId === undefined) return;
    if (replaced && !previous.submitting) return;
    const { scrollTop } = previous;
    const scroller = replaced || scrollTop === null ? null : findScroller(input);
    flight.fly("toChat", latestUserRowId, () => {
      // Lipatan jawaban memendekkan chat; kembalikan posisi baca saat ruangnya terbuka lagi.
      if (scroller && scrollTop !== null && scroller.scrollTop < scrollTop) {
        scroller.scrollTop = scrollTop;
      }
    });
  }, [
    containerRef,
    latestUserEntityId,
    latestUserRowId,
    scopeId,
    sessionId,
    submitting,
    targetEntityId,
    targetRowId,
  ]);

  useEffect(
    () => () => {
      flightRef.current?.flight.dispose();
      flightRef.current = null;
    },
    [],
  );
}
