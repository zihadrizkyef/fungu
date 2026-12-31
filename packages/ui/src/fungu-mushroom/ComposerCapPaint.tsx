import { useEffect, useRef } from "react";
import { canMove, SPRING } from "./mushroomMotion.js";

export interface ComposerCapPaintProps {
  /** Warna project, sama dengan node-nya di kanvas; kosong = belum ada project. */
  hue?: string;
}

/** Cat dan bintik topi composer; mengisi baris project yang membungkusnya. */
export function ComposerCapPaint({ hue }: ComposerCapPaintProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const lastHue = useRef(hue);
  useEffect(() => {
    if (lastHue.current === hue) return;
    lastHue.current = hue;
    if (!canMove()) return;
    ref.current?.animate(
      [{ transform: "translateY(5px) scale(1.012, 0.86)" }, { transform: "none" }],
      { duration: 480, easing: SPRING },
    );
  }, [hue]);
  return (
    <span
      ref={ref}
      aria-hidden="true"
      className="fungu-cap-paint"
      data-hue={hue ? "" : undefined}
      style={{ "--fungu-cap-hue": hue } as React.CSSProperties}
    />
  );
}
