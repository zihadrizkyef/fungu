// ============================================================
// PROBE C0 (docs/fungu/claude-sebagai-model.md): Claude Agent SDK sebagai `LanguageModel` ai v6
// ============================================================
//
// Terisolasi: tidak ada kode bersama yang menyebut model ini. Satu prompt, tanpa tool.
// Pembungkus `LanguageModelV3` yang menjalankan `claude` milik user lewat SDK resmi;
// login langganan dipakai apa adanya (tanpa API key, token tidak pernah dibaca Fungu).

import type { LanguageModel } from "ai";
import type { Logger } from "@zcode/contracts";
import { sanitizeClaudeChatEnv } from "@zcode/shared/claude-cli";
import {
  createClaudeStreamConverter,
  type ClaudeAgentStreamPart,
} from "./convert-claude-stream.js";
import type {
  ClaudeAgentMessage,
  ClaudeAgentQuery,
  LanguageModelV3,
  LanguageModelV3CallOptions,
} from "./types.js";

export const CLAUDE_AGENT_PROVIDER_ID = "claude-agent";

/** Giliran maksimum: tanpa tool, satu jawaban sudah cukup. */
const CLAUDE_AGENT_PROBE_MAX_TURNS = 1;

/**
 * Setting Claude Code yang menduplikasi milik runtime ZCode dimatikan (aturan 4 spec).
 * Daftar ini subset dari isolasi opencode; C1/C2 memfinalkannya. `undefined` = hapus dari env.
 */
const CLAUDE_AGENT_ISOLATION_ENV: Readonly<Record<string, string | undefined>> = {
  CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1",
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
  DISABLE_AUTO_COMPACT: "1",
  CLAUDE_CODE_ENABLE_AWAY_SUMMARY: "0",
  // `CLAUDE_CODE_SIMPLE` melewati OAuth, sehingga langganan tidak terpakai.
  CLAUDE_CODE_SIMPLE: undefined,
};

export interface ClaudeAgentModelDependencies {
  /** `query()` dari `@anthropic-ai/claude-agent-sdk`, disuntikkan (dependensi diputuskan di C1). */
  readonly query: ClaudeAgentQuery;
  /** Path binary `claude` milik user (dicari di PATH oleh pemanggil). */
  readonly executable: string;
  /** Folder kerja proses `claude`; tanpa tool jadi tidak dibaca, tapi wajib ada. */
  readonly cwd: string;
  /** Env sumber sebelum dibersihkan; default `process.env`. */
  readonly env?: NodeJS.ProcessEnv;
  readonly logger?: Logger;
  /** Dipanggil untuk pesan `system/init`; probe memakainya membuktikan sumber kredensial. */
  readonly onInit?: (init: { model: string; apiKeySource: string }) => void;
}

/**
 * Env anak untuk proses `claude`: bersih dari API key dan penanda "sesi Claude lain"
 * (sama dengan jalur `claude-cli`, lihat docs/fungu/claude-subscription.md), lalu isolasi
 * setting Claude Code. Env anak ditulis penuh karena SDK memakai `options.env` apa adanya.
 */
export function buildClaudeAgentEnv(source: NodeJS.ProcessEnv): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...sanitizeClaudeChatEnv(source) };
  for (const [name, value] of Object.entries(CLAUDE_AGENT_ISOLATION_ENV)) {
    if (value === undefined) delete env[name];
    else env[name] = value;
  }
  return env;
}

export class ClaudeAgentLanguageModel implements LanguageModelV3 {
  readonly specificationVersion = "v3" as const;
  readonly provider = CLAUDE_AGENT_PROVIDER_ID;
  readonly supportedUrls = {};

  constructor(
    readonly modelId: string,
    private readonly dependencies: ClaudeAgentModelDependencies,
  ) {}

  async doGenerate(_options: LanguageModelV3CallOptions): Promise<never> {
    throw new Error("Claude Agent models only support streaming");
  }

  async doStream(options: LanguageModelV3CallOptions) {
    // Satu AbortController milik request: abort dari pemanggil atau cancel stream
    // sama-sama membatalkan query SDK (dan membunuh proses `claude`).
    const abort = new AbortController();
    if (options.abortSignal?.aborted) abort.abort();
    else options.abortSignal?.addEventListener("abort", () => abort.abort(), { once: true });
    const { system, user } = promptText(options.prompt);
    const { dependencies, modelId } = this;
    const convert = createClaudeStreamConverter();
    let cancelled = false;
    let handleClose: (() => void) | undefined;

    const stream = new ReadableStream<ClaudeAgentStreamPart>({
      start: (controller) => {
        controller.enqueue({ type: "stream-start", warnings: [] });
        void (async () => {
          try {
            const handle = dependencies.query({
              prompt: user,
              options: {
                pathToClaudeCodeExecutable: dependencies.executable,
                env: buildClaudeAgentEnv(dependencies.env ?? process.env),
                cwd: dependencies.cwd,
                model: modelId,
                systemPrompt: system,
                settingSources: [],
                settings: { disableAllHooks: true },
                settingsDelivery: "initialize",
                strictMcpConfig: true,
                skills: [],
                tools: [],
                permissionMode: "dontAsk",
                persistSession: false,
                includePartialMessages: true,
                verbatimPrompts: true,
                maxTurns: CLAUDE_AGENT_PROBE_MAX_TURNS,
                abortController: abort,
              },
            });
            handleClose = handle.close?.bind(handle);
            for await (const message of handle) {
              if (cancelled) return;
              observe(message, dependencies);
              for (const part of convert(message)) controller.enqueue(part);
            }
            if (!cancelled) controller.close();
          } catch (error) {
            dependencies.logger?.warn("Claude Agent query failed", {
              model: modelId,
              error: error instanceof Error ? error.message : String(error),
            });
            if (!cancelled) controller.error(error);
          }
        })();
      },
      cancel: () => {
        cancelled = true;
        abort.abort();
        handleClose?.();
      },
    });
    return { stream };
  }
}

/** Bungkus sebagai `LanguageModel` ai v6 (alias tipe union string | V2 | V3). */
export function createClaudeAgentLanguageModel(
  modelId: string,
  dependencies: ClaudeAgentModelDependencies,
): LanguageModel {
  return new ClaudeAgentLanguageModel(modelId, dependencies);
}

function observe(message: ClaudeAgentMessage, dependencies: ClaudeAgentModelDependencies): void {
  if (message.type !== "system" || message.subtype !== "init") return;
  dependencies.logger?.info("Claude Agent session initialized", {
    model: message.model,
    apiKeySource: message.apiKeySource,
  });
  dependencies.onInit?.({ model: message.model, apiKeySource: message.apiKeySource });
}

/**
 * Probe: hanya pesan user terakhir yang dikirim (satu prompt, tanpa riwayat).
 * Riwayat multi-giliran dan ganti model di tengah sesi adalah C2/C6.
 */
function promptText(prompt: LanguageModelV3CallOptions["prompt"]): {
  system: string;
  user: string;
} {
  const system: string[] = [];
  let user = "";
  for (const message of prompt) {
    if (message.role === "system") {
      system.push(message.content);
      continue;
    }
    if (message.role !== "user") continue;
    user = message.content
      .flatMap((part) => (part.type === "text" ? [part.text] : []))
      .join("\n");
  }
  return { system: system.join("\n\n"), user };
}
