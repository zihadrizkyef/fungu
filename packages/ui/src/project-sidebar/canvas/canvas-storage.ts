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
  /** Kamera tampilan Semua. */
  camera: CanvasCamera | null;
  /** Fungu: kamera per cabang (docs/fungu/pohon-kanvas.md §Aturan cabang). */
  branchCameras: Record<string, CanvasCamera>;
}

/**
 * Tata letak kanvas disimpan per **scope panel proyek** (Host), bukan per workspace aktif.
 * Alasan (bug 2026-12-02): tombol + membuka tab workspace folder proyek, sehingga
 * `workspacePath` aktif berubah; kunci per path membuat kanvas memuat state lain lalu
 * fit/restore kamera — terlihat sebagai viewport yang bergeser setiap kali + diklik.
 * Isi sidebar (daftar project) berasal dari Host yang sama untuk semua tab workspace lokal,
 * jadi tata letak yang sama memang berlaku untuk semuanya.
 */
const CANVAS_STORAGE_KEY_PREFIX = "fungu:project-sidebar:canvas:v2:";
/** Kunci lama per workspace; hanya dibaca sekali untuk memindahkan tata letak node. */
const LEGACY_CANVAS_STORAGE_KEY_PREFIX = "fungu:project-sidebar:canvas:v1:";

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

function readCameras(value: unknown): Record<string, CanvasCamera> {
  if (!isRecord(value)) return {};
  const cameras: Record<string, CanvasCamera> = {};
  for (const [key, raw] of Object.entries(value)) {
    const camera = readCamera(raw);
    if (camera) cameras[key] = camera;
  }
  return cameras;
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

function storageKey(scopeKey: string): string {
  return `${CANVAS_STORAGE_KEY_PREFIX}${scopeKey}`;
}

function parseStoredState(raw: string | null): CanvasStoredState | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    return {
      positions: readPositions(parsed.positions),
      sizes: readSizes(parsed.sizes),
      camera: readCamera(parsed.camera),
      branchCameras: readCameras(parsed.branchCameras),
    };
  } catch {
    return null;
  }
}

function readStoredState(
  storage: { getItem(key: string): string | null },
  key: string,
): CanvasStoredState | null {
  try {
    return parseStoredState(storage.getItem(key));
  } catch {
    return null;
  }
}

/**
 * Fungu canvas layout is renderer-local per project-panel scope; no DB or Host state.
 *
 * `legacyKeys` adalah kunci per-workspace versi lama. Bila scope baru belum punya state,
 * posisi/ukuran dipindahkan sekali dari kunci lama, tetapi **kamera tidak**:
 * kamera per workspace itulah yang membuat kanvas melompat saat pindah tab, sedangkan
 * posisi node adalah tata letak yang sengaja diatur user.
 */
export function readCanvasState(
  scopeKey: string,
  legacyKeys: readonly string[] = [],
): CanvasStoredState {
  const storage = getSafeLocalStorage();
  if (!storage) return { positions: {}, sizes: {}, camera: null, branchCameras: {} };
  const scoped = readStoredState(storage, storageKey(scopeKey));
  if (scoped) return scoped;
  for (const legacyKey of legacyKeys) {
    const legacy = readStoredState(storage, `${LEGACY_CANVAS_STORAGE_KEY_PREFIX}${legacyKey}`);
    if (legacy) return { ...legacy, camera: null };
  }
  return { positions: {}, sizes: {}, camera: null, branchCameras: {} };
}

/** Scope yang punya tata letak tersimpan. */
export function listCanvasStateScopes(): string[] {
  try {
    return Object.keys(globalThis.localStorage ?? {})
      .filter((key) => key.startsWith(CANVAS_STORAGE_KEY_PREFIX))
      .map((key) => key.slice(CANVAS_STORAGE_KEY_PREFIX.length));
  } catch {
    return [];
  }
}

export function writeCanvasState(scopeKey: string, state: CanvasStoredState): void {
  const storage = getSafeLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(
      storageKey(scopeKey),
      JSON.stringify({
        positions: state.positions,
        sizes: state.sizes,
        camera: state.camera,
        branchCameras: state.branchCameras,
      }),
    );
  } catch {
    // Storage can be unavailable (private mode, quota); canvas remains usable without persistence.
  }
}
