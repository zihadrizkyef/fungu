/** Titik temu composer, jamur draf, dan jamur kerja (docs/fungu/composer-jamur.md). */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import {
  canMove,
  hop,
  puffSpores,
  somersault,
  takeSnapshot,
  waitInPlace,
  type MushroomSnapshot,
  type WaitingMushroom,
} from "./mushroomMotion.js";

/** Draf yang hilang selama ini setelah Kirim dianggap hilang karena kiriman itu, bukan pindah chat. */
const SEND_WINDOW_MS = 5000;
/** Batas menunggu baris kerja; sesudahnya jamur memudar. */
const WAIT_LIMIT_MS = 4000;
/** Jamur kerja dilepas pada commit yang sama dengan selesainya giliran. */
const WORK_DEPARTURE_WINDOW_MS = 200;

let sentAt = Number.NEGATIVE_INFINITY;
let draftDeparture: WaitingMushroom | null = null;
let workDeparture: (MushroomSnapshot & { turn: string | undefined }) | null = null;

export function rememberDraftDeparture(svg: SVGSVGElement): void {
  const sent = performance.now() - sentAt < SEND_WINDOW_MS;
  sentAt = Number.NEGATIVE_INFINITY;
  const snapshot = sent && canMove() ? takeSnapshot(svg) : null;
  draftDeparture = snapshot ? waitInPlace(snapshot, WAIT_LIMIT_MS) : null;
}

export function rememberWorkDeparture(svg: SVGSVGElement): void {
  const snapshot = takeSnapshot(svg);
  const turn = svg.closest<HTMLElement>("[data-fungu-turn]")?.dataset.funguTurn;
  workDeparture = snapshot ? { ...snapshot, turn } : null;
}

export function consumeDraftDeparture(): WaitingMushroom | null {
  const waiting = draftDeparture;
  draftDeparture = null;
  return waiting && performance.now() - waiting.snapshot.at < WAIT_LIMIT_MS ? waiting : null;
}

/** Elemen terdekat yang cocok, supaya panel chat lain tidak ikut bereaksi. */
function findNearby<T extends Element>(from: Element, selector: string): T | null {
  for (let scope = from.parentElement; scope; scope = scope.parentElement) {
    const match = scope.querySelector<T>(selector);
    if (match) return match;
  }
  return null;
}

/** Composer di panel yang sama sedang berisi teks: jamur kerja harus diam. */
export function isComposerWriting(from: Element): boolean {
  const composer = findNearby(from, "[data-fungu-composer]");
  return composer?.hasAttribute("data-fungu-composer-writing") === true;
}

/** Satu lompatan kecil saat draf berubah dari kosong menjadi terisi, lalu diam selama mengetik. */
export function useDraftMushroomNudge(
  composerRef: RefObject<HTMLElement | null>,
  hasText: boolean,
): void {
  const hadText = useRef(hasText);
  useEffect(() => {
    const started = hasText && !hadText.current;
    hadText.current = hasText;
    if (!started || !composerRef.current) return;
    const svg = findNearby<SVGSVGElement>(composerRef.current, "[data-fungu-draft-mushroom] svg");
    if (svg) hop(svg, { height: 90, duration: 620 });
  }, [composerRef, hasText]);
}

/** Spora dari tombol Kirim; hanya hiasan, tidak menunda pengiriman. */
export function sendSpores(composer: HTMLElement | null): void {
  sentAt = performance.now();
  const rect = composer?.querySelector("[data-fungu-send]")?.getBoundingClientRect();
  if (rect) puffSpores(rect.left + rect.width / 2, rect.top + 8, 5, 0.7);
}

/** Salto saat giliran yang barusan bekerja selesai; bukan saat dihentikan atau menunggu jawaban. */
export function useFinishSomersault(turn: string, completed: boolean): void {
  useLayoutEffect(() => {
    if (!completed) return;
    const snapshot = workDeparture;
    workDeparture = null;
    // Pindah chat melepas jamur kerja pada commit yang sama dengan terpasangnya giliran lama
    // yang sudah selesai; tanpa pencocokan giliran, chat tujuan ikut memutar salto.
    if (snapshot?.turn === turn && performance.now() - snapshot.at < WORK_DEPARTURE_WINDOW_MS)
      somersault(snapshot);
  }, [turn, completed]);
}
