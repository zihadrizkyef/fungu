/**
 * ChatGPT sebagai provider biasa di Registry ZCode (docs/fungu/chatgpt-sebagai-model.md, task C).
 *
 * Runtime memvalidasi pilihan model terhadap Registry, jadi model ChatGPT yang dicentang ditulis
 * sebagai provider personal `chatgpt`. Entri ini tidak pernah memuat token: `apiKey` hanya pengisi
 * skema, access token diminta runtime ke Host per percobaan request. Fungsi murni + satu antrean.
 */
import {
  CHATGPT_API_BASE_URL,
  CHATGPT_PROVIDER_ID,
  type ChatGptModel,
  type ChatGptStatus,
} from "@zcode/shared/chatgpt";

const PROVIDER_NAME = "ChatGPT";
const PLACEHOLDER_API_KEY = "unused";
/** Katalog tidak memuat batas output; pembungkus SIWC membuang `max_output_tokens`. */
const MAX_OUTPUT_TOKENS = 64_000;
/** Model tanpa effort memakai konvensi Registry untuk "tanpa reasoning". */
const NO_EFFORT_LEVELS = ["disabled"] as const;

export function isChatGptProvider(providerId: string | null | undefined): boolean {
  return providerId === CHATGPT_PROVIDER_ID;
}

export interface ChatGptModelConfig {
  properties: {
    requiresMfjsToolSchema: false;
    contextWindow: number;
    inputFormat: {
      supportsText: true;
      supportsImage: boolean;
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

export function buildChatGptModelConfig(model: ChatGptModel): ChatGptModelConfig {
  const hasEffort = model.efforts.length > 0;
  return {
    properties: {
      requiresMfjsToolSchema: false,
      contextWindow: model.contextWindow,
      inputFormat: {
        supportsText: true,
        supportsImage: model.supportsImage,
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
        values: hasEffort ? [...model.efforts] : [...NO_EFFORT_LEVELS],
        map: hasEffort ? '{"reasoning":{"effort":reasoningLevel}}' : "{}",
      },
      maxOutputTokens: { max: MAX_OUTPUT_TOKENS, map: "{}" },
    },
  };
}

export function buildChatGptProviderConfig() {
  return {
    access: { type: "api-key" as const, apiKey: PLACEHOLDER_API_KEY },
    api: { type: "openai-responses" as const, baseUrl: CHATGPT_API_BASE_URL },
  };
}

/**
 * Model yang harus ada di Registry. `"remove"` = tidak login atau izin paket belum diberikan;
 * `"keep"` = error / sesi mati / katalog belum ada: pilihan lama dibiarkan supaya galat muncul
 * di sesi, bukan modelnya yang hilang.
 */
export function resolveWantedChatGptModels(params: {
  status: ChatGptStatus | null;
  models: ChatGptModel[] | null;
  visibleModels: readonly string[] | null | undefined;
}): ChatGptModel[] | "remove" | "keep" {
  const state = params.status?.state;
  if (state === "signed-out" || state === "plan-not-granted") return "remove";
  if (state !== "ready" || !params.models) return "keep";
  const visible = params.visibleModels;
  return visible ? params.models.filter((model) => visible.includes(model.id)) : params.models;
}

interface RegistryModelView {
  modelId: string;
  personalExactConfig?: {
    properties?: {
      contextWindow?: number | null;
      inputFormat?: { supportsImage?: boolean | null } | null;
    } | null;
    optionSpecs?: { reasoningLevel?: { values?: readonly string[] | null } | null } | null;
  };
}

/** Entri lama dianggap sama hanya bila effort, context window, dan input gambar tidak berubah. */
function matchesCatalog(current: RegistryModelView, model: ChatGptModel): boolean {
  const expected = buildChatGptModelConfig(model);
  const levels = current.personalExactConfig?.optionSpecs?.reasoningLevel?.values ?? [];
  const expectedLevels = expected.optionSpecs.reasoningLevel.values;
  const properties = current.personalExactConfig?.properties;
  return (
    levels.length === expectedLevels.length &&
    levels.every((level, index) => level === expectedLevels[index]) &&
    properties?.contextWindow === expected.properties.contextWindow &&
    properties?.inputFormat?.supportsImage === expected.properties.inputFormat.supportsImage
  );
}

/** Subset layanan Provider Settings yang dipakai rekonsiliasi. */
export interface ChatGptProviderSettingsPort {
  getView(): Promise<{
    providers: ReadonlyArray<{ providerId: string; models: ReadonlyArray<RegistryModelView> }>;
  }>;
  createPersonalProvider(input: {
    providerId: string;
    providerName: string;
    initialConfig: ReturnType<typeof buildChatGptProviderConfig>;
  }): Promise<unknown>;
  deletePersonalProvider(providerId: string): Promise<unknown>;
  addPersonalModel(
    providerId: string,
    modelId: string,
    config: ChatGptModelConfig,
    useRecommendedConfig?: boolean,
  ): Promise<unknown>;
  deletePersonalModel(providerId: string, modelId: string): Promise<unknown>;
}

let syncTail: Promise<unknown> = Promise.resolve();

/** Menyamakan provider `chatgpt` di Registry. Satu antrean agar perubahan beruntun tidak bertimpa. */
export function syncChatGptProvider(
  port: ChatGptProviderSettingsPort,
  wanted: readonly ChatGptModel[] | "remove" | "keep",
): Promise<void> {
  const run = async (): Promise<void> => {
    if (wanted === "keep") return;
    const view = await port.getView();
    const existing = view.providers.find((provider) => isChatGptProvider(provider.providerId));
    if (wanted === "remove") {
      if (existing) await port.deletePersonalProvider(CHATGPT_PROVIDER_ID);
      return;
    }
    if (!existing) {
      if (wanted.length === 0) return;
      await port.createPersonalProvider({
        providerId: CHATGPT_PROVIDER_ID,
        providerName: PROVIDER_NAME,
        initialConfig: buildChatGptProviderConfig(),
      });
    }
    const current = new Map((existing?.models ?? []).map((model) => [model.modelId, model]));
    const changed = wanted.filter((model) => {
      const entry = current.get(model.id);
      return !entry || !matchesCatalog(entry, model);
    });
    const wantedIds = new Set(wanted.map((model) => model.id));
    const stale = [...current.keys()].filter(
      (id) => !wantedIds.has(id) || changed.some((model) => model.id === id),
    );
    for (const modelId of stale) {
      await port.deletePersonalModel(CHATGPT_PROVIDER_ID, modelId);
    }
    for (const model of changed) {
      // useRecommendedConfig: true = aturan personal biasa yang menimpa rekomendasi bawaan, jadi
      // effort/map di bawah tetap menang; mode manual (false) menolak konfigurasi selengkap ini.
      await port.addPersonalModel(
        CHATGPT_PROVIDER_ID,
        model.id,
        buildChatGptModelConfig(model),
        true,
      );
    }
  };
  const next = syncTail.then(run, run);
  syncTail = next.catch(() => undefined);
  return next;
}
