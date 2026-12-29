/**
 * Helper model murni: daftar model Qwen dibaca dari `models.availableModels` hasil
 * `session/new`/`session/load` (apa pun yang dilaporkan akun user, tidak pernah hardcode), dan
 * nilai model composer memakai format custom-model-value yang sama dengan opencode. Level
 * effort dibaca dari configOption `reasoning_effort` (Q15) dengan prinsip yang sama: apa pun
 * yang dilaporkan binary. Config options Qwen yang tak dikenal (`workflow_mode`) ditoleransi
 * di lapisan runtime, bukan di sini.
 */
import { decodeCustomModelValue, encodeCustomModelValue } from "../custom-model-value.js";
import { QWEN_CLI_PROVIDER_ID, QWEN_REASONING_EFFORT_CONFIG_ID } from "./contract.js";
import type { QwenModel, QwenModelList } from "./contract.js";

const hasText = (v: unknown): v is string => typeof v === "string" && v.length > 0;

/**
 * `qwen4-max(qwen-subscription)` -> `{ baseModelId: "qwen4-max", authType: "qwen-subscription" }`.
 * Tanpa tanda kurung -> `authType: null` (modelId tetap opaque bagi pemanggil). String kosong /
 * tanda kurung kosong -> `null`. Tanda kurung terakhir yang dipakai sebagai pemisah supaya
 * base model id yang mengandung tanda kurung tetap utuh.
 */
export function parseQwenModelId(
  modelId: string,
): { baseModelId: string; authType: string | null } | null {
  const id = modelId.trim();
  if (id === "") return null;
  const open = id.lastIndexOf("(");
  if (open > 0 && id.endsWith(")")) {
    const authType = id.slice(open + 1, -1).trim();
    const baseModelId = id.slice(0, open).trim();
    if (authType !== "" && baseModelId !== "") {
      return { baseModelId, authType };
    }
  }
  return { baseModelId: id, authType: null };
}

/**
 * Membaca `models.availableModels` secara lenient dari hasil `session/new`/`session/load`
 * (probe Q0): entri tanpa `modelId` dilewati, `name` absen jatuh ke modelId, bentuk tak dikenal
 * menghasilkan daftar kosong — tidak pernah melempar.
 */
export function selectQwenModels(result: unknown): QwenModel[] {
  if (typeof result !== "object" || result === null) return [];
  const models = (result as Record<string, unknown>).models;
  if (typeof models !== "object" || models === null) return [];
  const available = (models as Record<string, unknown>).availableModels;
  if (!Array.isArray(available)) return [];
  const out: QwenModel[] = [];
  for (const entry of available) {
    if (typeof entry !== "object" || entry === null) continue;
    const candidate = entry as Record<string, unknown>;
    if (!hasText(candidate.modelId)) continue;
    const parsed = parseQwenModelId(candidate.modelId);
    if (!parsed) continue;
    out.push({
      value: candidate.modelId,
      label: hasText(candidate.name) ? candidate.name : candidate.modelId,
      baseModelId: parsed.baseModelId,
      authType: parsed.authType,
    });
  }
  return out;
}

/**
 * Membaca level effort dari configOption `reasoning_effort` hasil `session/new` secara lenient
 * (Q15): bentuk `options` berubah antar versi binary — 0.29.8 array string polos, 0.30.6+
 * objek `{value,name,description}` seperti opencode (probe 2026-12-29). Keduanya diterima
 * (pola `readAcpThoughtLevel`); entri tak dikenal/bentuk tak diharapkan → daftar kosong,
 * tidak pernah melempar.
 */
export function selectQwenEffortLevels(result: unknown): string[] {
  if (typeof result !== "object" || result === null) return [];
  const configOptions = (result as Record<string, unknown>).configOptions;
  if (!Array.isArray(configOptions)) return [];
  for (const entry of configOptions) {
    if (typeof entry !== "object" || entry === null) continue;
    const option = entry as Record<string, unknown>;
    if (option.id !== QWEN_REASONING_EFFORT_CONFIG_ID) continue;
    return (Array.isArray(option.options) ? option.options : [])
      .map((item) =>
        typeof item === "object" && item !== null ? (item as { value?: unknown }).value : item,
      )
      .filter(hasText);
  }
  return [];
}

/**
 * Nilai model composer. Tanda kurung dan titik dua di modelId Qwen aman: separator
 * `decodeCustomModelValue` adalah `:` pertama setelah providerId yang di-encode, dan modelName
 * di-encode lewat `encodeURIComponent` (dikonfirmasi aman di tabel beda Q1).
 */
export function encodeQwenModelValue(modelId: string): string {
  return encodeCustomModelValue(QWEN_CLI_PROVIDER_ID, modelId);
}

/** Kebalikan `encodeQwenModelValue`; `null` bila nilai bukan model value milik qwen-cli. */
export function decodeQwenModelValue(value: string): string | null {
  const decoded = decodeCustomModelValue(value);
  if (!decoded || decoded.providerId !== QWEN_CLI_PROVIDER_ID) return null;
  return decoded.modelName ?? null;
}

export function toQwenModelList(
  models: readonly QwenModel[] | null,
  effortLevels: readonly string[] = [],
): QwenModelList {
  if (models && models.length > 0)
    return { source: "qwen", models: [...models], effortLevels: [...effortLevels] };
  return { source: "unavailable", models: [], effortLevels: [] };
}

/** Model yang tampil di composer. `visible` undefined = semua model (user tak pernah ubah). */
export function filterVisibleQwenModels(
  models: readonly QwenModel[],
  visible: readonly string[] | null | undefined,
): QwenModel[] {
  return visible ? models.filter((model) => visible.includes(model.value)) : [...models];
}
