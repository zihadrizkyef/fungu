/**
 * Daftar model Claude dari balasan `initialize` CLI (T-208, K-38). Murni: tidak menjalankan proses.
 * Proses dan cache ada di `packages/services/src/claude-cli/`.
 */
import type { ModelClaudeCli, DaftarModelClaudeView } from "./contract.js";

/** Level effort yang dikenal CLI (urut dari paling ringan). */
export const LEVEL_EFFORT_CLAUDE: readonly string[] = ["low", "medium", "high", "xhigh", "max"];

/** Id permintaan `initialize` yang dikirim Fungu. Balasannya dicocokkan dengan id ini. */
export const ID_PERMINTAAN_INISIALISASI = "fungu-daftar-model";

/** Alias cadangan kalau CLI tidak memberi daftar (urut dari paling mampu). */
export const DAFTAR_MODEL_CADANGAN_CLAUDE: readonly ModelClaudeCli[] = [
  { nilai: "fable", label: "Fable", effort: [...LEVEL_EFFORT_CLAUDE] },
  { nilai: "opus", label: "Opus", effort: [...LEVEL_EFFORT_CLAUDE] },
  { nilai: "sonnet", label: "Sonnet", effort: [...LEVEL_EFFORT_CLAUDE] },
  { nilai: "haiku", label: "Haiku", effort: [...LEVEL_EFFORT_CLAUDE] },
];

/** Satu baris NDJSON untuk stdin stream-json: permintaan `initialize`. */
export function barisInisialisasiClaude(): string {
  return `${JSON.stringify({
    type: "control_request",
    request_id: ID_PERMINTAAN_INISIALISASI,
    request: { subtype: "initialize" },
  })}\n`;
}

const adaTeks = (v: unknown): v is string => typeof v === "string" && v.length > 0;

/**
 * Ambil daftar `models` dari objek balasan `control_response`. `null` bila bentuknya tidak cocok
 * atau daftar kosong. Entri `default` dibuang: itu jalan pintas ke model lain, bukan pilihan sendiri.
 */
export function uraiDaftarModelClaude(data: unknown): ModelClaudeCli[] | null {
  if (typeof data !== "object" || data === null) return null;
  const d = data as { type?: unknown; response?: unknown };
  if (d.type !== "control_response") return null;
  const balasan = d.response as { request_id?: unknown; response?: unknown } | undefined;
  if (typeof balasan !== "object" || balasan === null) return null;
  if (balasan.request_id !== ID_PERMINTAAN_INISIALISASI) return null;
  const isi = balasan.response as { models?: unknown } | undefined;
  if (typeof isi !== "object" || isi === null || !Array.isArray(isi.models)) return null;

  const hasil: ModelClaudeCli[] = [];
  for (const m of isi.models) {
    if (typeof m !== "object" || m === null) continue;
    const r = m as Record<string, unknown>;
    if (!adaTeks(r.value) || r.value === "default") continue;
    const effort = Array.isArray(r.supportedEffortLevels)
      ? r.supportedEffortLevels.filter(
          (l): l is string => typeof l === "string" && LEVEL_EFFORT_CLAUDE.includes(l),
        )
      : [];
    hasil.push({
      nilai: r.value,
      label: adaTeks(r.displayName) ? r.displayName : r.value,
      effort: r.supportsEffort === true ? effort : [],
    });
  }
  return hasil.length > 0 ? hasil : null;
}

/** Ambil daftar dari satu baris keluaran CLI. Baris lain (hook, sistem, galat) menghasilkan `null`. */
export function uraiBarisDaftarModelClaude(baris: string): ModelClaudeCli[] | null {
  let data: unknown;
  try {
    data = JSON.parse(baris);
  } catch {
    return null;
  }
  return uraiDaftarModelClaude(data);
}

/** Tampilan daftar untuk UI: daftar dari CLI, atau alias cadangan bila CLI tidak menjawab. */
export function daftarModelClaudeView(
  models: readonly ModelClaudeCli[] | null,
): DaftarModelClaudeView {
  if (models && models.length > 0) return { sumber: "cli", models: [...models] };
  return { sumber: "cadangan", models: [...DAFTAR_MODEL_CADANGAN_CLAUDE] };
}
