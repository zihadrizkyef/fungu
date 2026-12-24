import { useEffect, useRef, useSyncExternalStore } from "react";
import type { ChatPanelEscapeController } from "./contract.js";
import { ESCAPE_HOLD_MS } from "./useChatPanelEscapeKeys.js";

/** Tekan singkat tidak boleh membuat cincin berkedip. */
const RING_DELAY_MS = 120;
const noopSubscribe = () => () => {};
const notHolding = () => false;

/** Cincin di tombol X yang terisi selama Esc ditahan. Tombolnya di luar provider, jadi lewat prop. */
export function ChatPanelCloseHoldRing({
  controller,
}: {
  controller: ChatPanelEscapeController | null;
}) {
  const holding = useSyncExternalStore(
    controller?.subscribe ?? noopSubscribe,
    controller?.isHolding ?? notHolding,
    notHolding,
  );
  const circleRef = useRef<SVGCircleElement | null>(null);

  useEffect(() => {
    if (!holding) return;
    const animation = circleRef.current?.animate(
      [
        { strokeDashoffset: 100, opacity: 1 },
        { strokeDashoffset: 0, opacity: 1 },
      ],
      { delay: RING_DELAY_MS, duration: ESCAPE_HOLD_MS - RING_DELAY_MS, fill: "forwards" },
    );
    return () => animation?.cancel();
  }, [holding]);

  if (!holding) return null;
  return (
    <svg
      viewBox="0 0 32 32"
      className="pointer-events-none absolute inset-0 size-full -rotate-90"
      data-testid="fungu-close-hold-ring"
      aria-hidden="true"
    >
      <circle
        ref={circleRef}
        cx="16"
        cy="16"
        r="14.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        pathLength={100}
        strokeDasharray="100"
        strokeDashoffset="100"
        opacity="0"
      />
    </svg>
  );
}
