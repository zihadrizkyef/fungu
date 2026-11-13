import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { readViewState, writeViewState, type MapViewState } from "./view-state.js";

/**
 * `useState` whose value survives the map being unmounted (T-191): it starts from the
 * session store and writes every change back to it.
 */
export function useViewSlot<K extends keyof MapViewState>(
  key: K,
): [MapViewState[K], Dispatch<SetStateAction<MapViewState[K]>>] {
  const [value, setValue] = useState<MapViewState[K]>(() => readViewState(key));
  useEffect(() => {
    writeViewState(key, value);
  }, [key, value]);
  return [value, setValue];
}
