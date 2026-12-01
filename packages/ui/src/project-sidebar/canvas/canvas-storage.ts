import { getSafeLocalStorage } from "@/lib/browserEnvironment.js";
import {
  clampCanvasNodeSize,
  type CanvasNodeSize,
  type CanvasPoint,
  type CanvasPositions,
  type CanvasSizes,
} from "@/project-sidebar/canvas/canvas-model.js";

export interface CanvasCamera {
  x: number;
  y: number;
  k: number;
}

export interface CanvasStoredState {
  positions: CanvasPositions;
  sizes: CanvasSizes;
  collapsed: string[];
  camera: CanvasCamera | null;
}

const CANVAS_STORAGE_KEY_PREFIX = "fungu:project-sidebar:canvas:v1:";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function readPoint(value: unknown): CanvasPoint | null {
  if (!isRecord(value) || !isFiniteNumber(value.x) || !isFiniteNumber(value.y)) return null;
  return { x: value.x, y: value.y };
}

function readPositions(value: unknown): CanvasPositions {
  if (!isRecord(value)) return {};
  const positions: CanvasPositions = {};
  for (const [key, rawPoint] of Object.entries(value)) {
    const point = readPoint(rawPoint);
    if (point) positions[key] = point;
  }
  return positions;
}

function readCamera(value: unknown): CanvasCamera | null {
  if (!isRecord(value)) return null;
  if (!isFiniteNumber(value.x) || !isFiniteNumber(value.y) || !isFiniteNumber(value.k)) return null;
  if (value.k <= 0) return null;
  return { x: value.x, y: value.y, k: value.k };
}

function readSizes(value: unknown): CanvasSizes {
  if (!isRecord(value)) return {};
  const sizes: CanvasSizes = {};
  for (const [key, rawSize] of Object.entries(value)) {
    if (!isRecord(rawSize)) continue;
    if (!isFiniteNumber(rawSize.width) || !isFiniteNumber(rawSize.height)) continue;
    const size: CanvasNodeSize = clampCanvasNodeSize(rawSize.width, rawSize.height);
    sizes[key] = size;
  }
  return sizes;
}

function readCollapsed(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string");
}

function storageKey(workspaceKey: string): string {
  return `${CANVAS_STORAGE_KEY_PREFIX}${workspaceKey}`;
}

/** Fungu canvas layout is renderer-local per workspace; no DB or Host state. */
export function readCanvasState(workspaceKey: string): CanvasStoredState {
  const storage = getSafeLocalStorage();
  if (!storage) return { positions: {}, sizes: {}, collapsed: [], camera: null };
  try {
    const raw = storage.getItem(storageKey(workspaceKey));
    if (!raw) return { positions: {}, sizes: {}, collapsed: [], camera: null };
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return { positions: {}, sizes: {}, collapsed: [], camera: null };
    return {
      positions: readPositions(parsed.positions),
      sizes: readSizes(parsed.sizes),
      collapsed: readCollapsed(parsed.collapsed),
      camera: readCamera(parsed.camera),
    };
  } catch {
    return { positions: {}, sizes: {}, collapsed: [], camera: null };
  }
}

export function writeCanvasState(workspaceKey: string, state: CanvasStoredState): void {
  const storage = getSafeLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(
      storageKey(workspaceKey),
      JSON.stringify({
        positions: state.positions,
        sizes: state.sizes,
        collapsed: state.collapsed,
        camera: state.camera,
      }),
    );
  } catch {
    // Storage can be unavailable (private mode, quota); canvas remains usable without persistence.
  }
}
