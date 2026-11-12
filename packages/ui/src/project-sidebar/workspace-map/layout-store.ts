/**
 * Fungu layout store (T-173): per-node offsets and card sizes that are not upstream
 * data. Persisted in `localStorage` under `fungu:project-map:layout`; the map is
 * unmounted while a chat is open, so this cannot live in React state alone.
 *
 * Only display state is stored here — never project/chat data. Upstream keeps the
 * titles, pins, archives, statuses and folders; the store only says "this card was
 * dragged 40 px right" or "this card is 320 px wide".
 *
 * Pure parsing/normalising, plus guarded read/write helpers.
 */
import { applyNodeOffsets, hasOffset, roundOffset, type Offset } from "./drag.js";
import type { MapLayout } from "./model.js";

/** Explicit card size; `h` may be omitted when only the width was dragged. */
export interface CardSize {
  w: number;
  h?: number;
}

/** One stored node entry: an offset, a size, or both. */
export interface LayoutEntry {
  dx?: number;
  dy?: number;
  w?: number;
  h?: number;
}

export type LayoutStore = Readonly<Record<string, LayoutEntry>>;

export const LAYOUT_STORAGE_KEY = "fungu:project-map:layout";

const LIMIT = 1_000_000;
const MAX_KEY_LENGTH = 400;

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function validKey(value: string): boolean {
  return value.length > 0 && value.length <= MAX_KEY_LENGTH;
}

function normalizeEntry(value: unknown): LayoutEntry | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const entry: LayoutEntry = {};

  const dx = finiteNumber(record.dx);
  const dy = finiteNumber(record.dy);
  if (dx !== null && dy !== null && Math.abs(dx) <= LIMIT && Math.abs(dy) <= LIMIT) {
    const rounded = roundOffset({ x: dx, y: dy });
    if (hasOffset(rounded)) {
      entry.dx = rounded.x;
      entry.dy = rounded.y;
    }
  }

  const w = finiteNumber(record.w);
  const h = finiteNumber(record.h);
  if (w !== null && w > 0 && w <= LIMIT) entry.w = Math.round(w);
  if (h !== null && h > 0 && h <= LIMIT) entry.h = Math.round(h);

  return entry.dx === undefined &&
    entry.dy === undefined &&
    entry.w === undefined &&
    entry.h === undefined
    ? null
    : entry;
}

/** Parse a stored layout; corrupt text or bad entries are dropped, not fatal. */
export function parseLayoutStore(raw: string | null): LayoutStore {
  if (raw === null || raw.trim() === "") return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
  const store: Record<string, LayoutEntry> = {};
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!validKey(key)) continue;
    const entry = normalizeEntry(value);
    if (entry) store[key] = entry;
  }
  return store;
}

export function serializeLayoutStore(store: LayoutStore): string {
  return JSON.stringify(store);
}

export function readLayoutStore(): LayoutStore {
  try {
    if (typeof window === "undefined") return {};
    return parseLayoutStore(window.localStorage.getItem(LAYOUT_STORAGE_KEY));
  } catch {
    return {};
  }
}

export function writeLayoutStore(store: LayoutStore): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(LAYOUT_STORAGE_KEY, serializeLayoutStore(store));
  } catch {
    // Storage is blocked: the layout simply resets next session.
  }
}

export function offsetOf(store: LayoutStore, key: string): Offset | null {
  const entry = store[key];
  if (!entry || entry.dx === undefined || entry.dy === undefined) return null;
  return { x: entry.dx, y: entry.dy };
}

/** Offsets of every node that was dragged; input for `applyNodeOffsets`. */
export function offsetsOf(store: LayoutStore): Map<string, Offset> {
  const offsets = new Map<string, Offset>();
  for (const [key, entry] of Object.entries(store)) {
    if (entry.dx !== undefined && entry.dy !== undefined) {
      offsets.set(key, { x: entry.dx, y: entry.dy });
    }
  }
  return offsets;
}

/** Explicit card sizes that carry both dimensions; input for `layoutMap`. */
export function sizesOf(store: LayoutStore): Map<string, { w: number; h: number }> {
  const sizes = new Map<string, { w: number; h: number }>();
  for (const [key, entry] of Object.entries(store)) {
    if (entry.w !== undefined && entry.h !== undefined) {
      sizes.set(key, { w: entry.w, h: entry.h });
    }
  }
  return sizes;
}

function withEntry(store: LayoutStore, key: string, entry: LayoutEntry | null): LayoutStore {
  const next = { ...store };
  if (entry) next[key] = entry;
  else delete next[key];
  return next;
}

function cleaned(entry: LayoutEntry): LayoutEntry | null {
  return entry.dx === undefined &&
    entry.dy === undefined &&
    entry.w === undefined &&
    entry.h === undefined
    ? null
    : entry;
}

/** Store a drag offset; a zero offset removes the offset fields. */
export function setOffset(store: LayoutStore, key: string, offset: Offset): LayoutStore {
  const current = store[key] ?? {};
  const rounded = roundOffset(offset);
  const entry = cleaned({
    ...current,
    dx: hasOffset(rounded) ? rounded.x : undefined,
    dy: hasOffset(rounded) ? rounded.y : undefined,
  });
  return withEntry(store, key, entry);
}

/** Store an explicit size; `null` clears both width and height. */
export function setSize(store: LayoutStore, key: string, size: CardSize | null): LayoutStore {
  const current = store[key] ?? {};
  const entry = cleaned({
    ...current,
    w: size ? Math.round(size.w) : undefined,
    h: size && size.h !== undefined ? Math.round(size.h) : undefined,
  });
  return withEntry(store, key, entry);
}

/** Reset one node's drag offset, keeping its size ("Kembalikan posisi"). */
export function clearOffset(store: LayoutStore, key: string): LayoutStore {
  const current = store[key];
  if (!current) return store;
  return withEntry(store, key, cleaned({ ...current, dx: undefined, dy: undefined }));
}

/** Reset every drag offset, keeping sizes ("Rapikan posisi"). */
export function clearAllOffsets(store: LayoutStore): LayoutStore {
  const next: Record<string, LayoutEntry> = {};
  for (const [key, entry] of Object.entries(store)) {
    const cleanedEntry = cleaned({ ...entry, dx: undefined, dy: undefined });
    if (cleanedEntry) next[key] = cleanedEntry;
  }
  return next;
}

/** Drop the explicit size of one node ("back to the initial size"). */
export function clearSize(store: LayoutStore, key: string): LayoutStore {
  const current = store[key];
  if (!current) return store;
  return withEntry(store, key, cleaned({ ...current, w: undefined, h: undefined }));
}

export function hasAnyOffset(store: LayoutStore): boolean {
  return Object.values(store).some(
    (entry) =>
      entry.dx !== undefined && entry.dy !== undefined && (entry.dx !== 0 || entry.dy !== 0),
  );
}

/** Layout with the stored offsets applied (sizes are passed to `layoutMap` first). */
export function applyStore(layout: MapLayout, store: LayoutStore): MapLayout {
  return applyNodeOffsets(layout, offsetsOf(store));
}
