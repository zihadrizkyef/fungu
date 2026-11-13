import { useEffect, useRef, useState } from "react";
import { isPlaceholderTitle, titleRevealOn } from "./cards.js";

/**
 * True after a chat's title changed from the placeholder to a real one (the automatic
 * title arriving, or the first rename), so the new title can fade in instead of jumping
 * (legacy `useJudulMasuk`, T-193). A title that was already there on mount never animates.
 */
export function useTitleReveal(title: string): boolean {
  const before = useRef(title);
  const [reveal, setReveal] = useState(false);
  useEffect(() => {
    const old = before.current;
    before.current = title;
    if (titleRevealOn(old, title)) setReveal(true);
  }, [title]);
  return reveal && !isPlaceholderTitle(title);
}
