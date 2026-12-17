/**
 * Claude Agent sebagai provider biasa di Registry ZCode (docs/fungu/claude-sebagai-model.md).
 *
 * Alasan: runtime memvalidasi pilihan model terhadap Registry (provider + model harus ada), jadi
 * model Claude Agent masuk lewat jalur data yang sama dengan provider lain: satu provider personal
 * dengan id `claude-agent`. Pemilih model composer dan kontrol effort lalu membacanya dari
 * Registry tanpa cabang per provider. Modul ini hanya fungsi murni + satu rekonsiliasi.
 */
import {
  CLAUDE_AGENT_DISPLAY_NAME,
  CLAUDE_AGENT_PROVIDER_ID,
  filterVisibleClaudeModels,
  type ClaudeCliModel,
  type ClaudeCliModelList,
} from "@zcode/shared/claude-cli";
import { externalEngineHas } from "@/external-engine/index.js";

/** Model tanpa kontrol effort memakai nilai tunggal ini (konvensi Registry untuk "tanpa reasoning"). */
const NO_EFFORT_LEVELS = ["disabled"] as const;
/**
 * Context window 1M: `claude` CLI 2.1.335 melaporkan 1.000.000 di `modelUsage[*].contextWindow` untuk
 * alias opus, sonnet, dan haiku (diuji langsung). Nilai 200k sebelumnya salah dan ikut tersimpan
 * di Registry. Semua model Claude memakai nilai ini sampai CLI melaporkan nilai per model.
 */
const CONTEXT_WINDOW = 1_000_000;
const MAX_OUTPUT_TOKENS = 64_000;

/**
 * `api` dan `access` hanya pengisi skema Registry: factory memilih model dari id provider dan
 * tidak pernah memakai kunci atau alamat ini (proses `claude` milik user yang login langganan).
 */
const PLACEHOLDER_API_KEY = "unused";
const PLACEHOLDER_BASE_URL = "https://claude-agent.invalid/v1";

/** Provider Registry milik Claude Agent (dikelola Fungu, bukan provider buatan user). */
export function isClaudeAgentProvider(providerId: string | null | undefined): boolean {
  return providerId === CLAUDE_AGENT_PROVIDER_ID;
}

/**
 * Sesi yang memakai langganan Claude (mesin luar Claude CLI atau provider Claude Agent) memicu
 * banner kuota dan meter akun yang sama. Satu predikat di sini, bukan perbandingan id di tiap pemanggil.
 */
export function usesClaudeSubscriptionQuota(providerId: string | null | undefined): boolean {
  return externalEngineHas(providerId, "quota") || isClaudeAgentProvider(providerId);
}

export interface ClaudeAgentModelConfig {
  properties: {
    requiresMfjsToolSchema: false;
    contextWindow: number;
    inputFormat: {
      supportsText: true;
      supportsImage: true;
      supportsVideo: false;
      supportsAudio: false;
      supportsPdf: false;
    };
    outputFormat: { supportsText: true };
    supportsToolCall: true;
    supportsJsonSchemaOutput: false;
    supportsNativeWebSearch: false;
    supportsMidConversationSystem: false;
  };
  optionSpecs: {
    reasoningLevel: { values: string[]; map: string };
    maxOutputTokens: { max: number; map: string };
  };
}

/**
 * Konfigurasi model Registry untuk satu model Claude. Effort memakai `supportedEffortLevels` model;
 * peta opsinya menaruh level di `effort`, sesuai pembaca opsi model Claude Agent.
 */
export function buildClaudeAgentModelConfig(model: ClaudeCliModel): ClaudeAgentModelConfig {
  const hasEffort = model.effortLevels.length > 0;
  return {
    properties: {
      requiresMfjsToolSchema: false,
      contextWindow: CONTEXT_WINDOW,
      inputFormat: {
        supportsText: true,
        supportsImage: true,
        supportsVideo: false,
        supportsAudio: false,
        supportsPdf: false,
      },
      outputFormat: { supportsText: true },
      supportsToolCall: true,
      supportsJsonSchemaOutput: false,
      supportsNativeWebSearch: false,
      supportsMidConversationSystem: false,
    },
    optionSpecs: {
      reasoningLevel: {
        values: hasEffort ? [...model.effortLevels] : [...NO_EFFORT_LEVELS],
        map: hasEffort ? "{\"effort\":reasoningLevel}" : "{}",
      },
      maxOutputTokens: { max: MAX_OUTPUT_TOKENS, map: "{}" },
    },
  };
}

export function buildClaudeAgentProviderConfig() {
  return {
    access: { type: "api-key" as const, apiKey: PLACEHOLDER_API_KEY },
    api: { type: "anthropic-messages" as const, baseUrl: PLACEHOLDER_BASE_URL },
  };
}

export interface ClaudeAgentProviderDiff {
  add: ClaudeCliModel[];
  remove: string[];
  /** Model yang levelnya berubah: dihapus lalu ditambah ulang. */
  replace: ClaudeCliModel[];
}

/** Bagian konfigurasi model di Registry yang menentukan apakah model perlu ditulis ulang. */
export interface ClaudeAgentRegistryModel {
  levels: readonly string[];
  contextWindow: number | null;
}

/**
 * Selisih antara model di Registry dan model yang harus ada (yang dicentang). Model dianggap
 * berubah bila level effort ATAU context window berbeda, supaya entri 200k lama ikut diperbarui.
 */
export function diffClaudeAgentModels(
  existing: ReadonlyMap<string, ClaudeAgentRegistryModel>,
  wanted: readonly ClaudeCliModel[],
): ClaudeAgentProviderDiff {
  const wantedValues = new Set(wanted.map((model) => model.value));
  const add: ClaudeCliModel[] = [];
  const replace: ClaudeCliModel[] = [];
  for (const model of wanted) {
    const current = existing.get(model.value);
    if (!current) {
      add.push(model);
      continue;
    }
    const expected = buildClaudeAgentModelConfig(model);
    const expectedLevels = expected.optionSpecs.reasoningLevel.values;
    const { levels } = current;
    const sameLevels =
      levels.length === expectedLevels.length &&
      levels.every((level, i) => level === expectedLevels[i]);
    if (!sameLevels || current.contextWindow !== expected.properties.contextWindow) {
      replace.push(model);
    }
  }
  const remove = [...existing.keys()].filter((value) => !wantedValues.has(value));
  return { add, remove, replace };
}

/**
 * Model yang harus ada di Registry: yang dicentang. `"remove"` = Claude Agent dimatikan;
 * `"keep"` = belum siap atau daftar belum ada, jangan mengubah Registry (pilihan lama tetap).
 */
export function resolveWantedClaudeAgentModels(params: {
  enabled: boolean;
  ready: boolean;
  list: ClaudeCliModelList | null;
  visibleModels: readonly string[] | null | undefined;
}): ClaudeCliModel[] | "remove" | "keep" {
  if (!params.enabled) return "remove";
  if (!params.ready || !params.list) return "keep";
  return filterVisibleClaudeModels(params.list.models, params.visibleModels);
}

/** Subset layanan Provider Settings yang dipakai rekonsiliasi (struktural, mudah ditiru). */
export interface ClaudeAgentProviderSettingsPort {
  getView(): Promise<{
    providers: ReadonlyArray<{
      providerId: string;
      models: ReadonlyArray<{
        modelId: string;
        personalExactConfig?: {
          properties?: { contextWindow?: number | null } | null;
          optionSpecs?: { reasoningLevel?: { values?: readonly string[] | null } | null } | null;
        };
      }>;
    }>;
  }>;
  createPersonalProvider(input: {
    providerId: string;
    providerName: string;
    initialConfig: ReturnType<typeof buildClaudeAgentProviderConfig>;
  }): Promise<unknown>;
  deletePersonalProvider(providerId: string): Promise<unknown>;
  addPersonalModel(
    providerId: string,
    modelId: string,
    config: ClaudeAgentModelConfig,
    useRecommendedConfig?: boolean,
  ): Promise<unknown>;
  deletePersonalModel(providerId: string, modelId: string): Promise<unknown>;
}

let syncTail: Promise<unknown> = Promise.resolve();

/**
 * Menyamakan provider `claude-agent` di Registry dengan daftar model yang dicentang.
 * `"remove"` menghapus provider (Claude Agent dimatikan). Satu antrean per proses agar dua
 * perubahan beruntun tidak saling menimpa tulisan berkas konfigurasi.
 */
export function syncClaudeAgentProvider(
  port: ClaudeAgentProviderSettingsPort,
  wanted: readonly ClaudeCliModel[] | "remove",
): Promise<void> {
  const run = async (): Promise<void> => {
    const view = await port.getView();
    const existing = view.providers.find(
      (provider) => provider.providerId === CLAUDE_AGENT_PROVIDER_ID,
    );
    if (wanted === "remove") {
      if (existing) await port.deletePersonalProvider(CLAUDE_AGENT_PROVIDER_ID);
      return;
    }
    if (!existing) {
      if (wanted.length === 0) return;
      await port.createPersonalProvider({
        providerId: CLAUDE_AGENT_PROVIDER_ID,
        providerName: CLAUDE_AGENT_DISPLAY_NAME,
        initialConfig: buildClaudeAgentProviderConfig(),
      });
    }
    const current = new Map(
      (existing?.models ?? []).map((model) => [
        model.modelId,
        {
          levels: model.personalExactConfig?.optionSpecs?.reasoningLevel?.values ?? [],
          contextWindow: model.personalExactConfig?.properties?.contextWindow ?? null,
        },
      ]),
    );
    const diff = diffClaudeAgentModels(current, wanted);
    for (const modelId of [...diff.remove, ...diff.replace.map((model) => model.value)]) {
      await port.deletePersonalModel(CLAUDE_AGENT_PROVIDER_ID, modelId);
    }
    for (const model of [...diff.add, ...diff.replace]) {
      // 用普通个人规则（useRecommendedConfig: true）保存完整模型配置。
      // 手动规则（false）的 config schema 只接受可编辑字段，会拒绝这里生成的完整配置
      // （properties.requiresMfjsToolSchema / outputFormat 等），导致模型永远加不进 Registry。
      await port.addPersonalModel(
        CLAUDE_AGENT_PROVIDER_ID,
        model.value,
        buildClaudeAgentModelConfig(model),
        true,
      );
    }
  };
  const next = syncTail.then(run, run);
  syncTail = next.catch(() => undefined);
  return next;
}
