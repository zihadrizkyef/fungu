/**
 * Public contract of the "external engine" (mesin luar) abstraction inside zcode-cli.
 * An external engine runs a session's prompts outside the ZCode agent loop (today: the user's
 * own `claude` binary, provider `claude-cli`) while mapping its stream to the same SessionEvents,
 * so the v4 projection, store, and permission dialog are reused. One engine = one `providerId`
 * in `modelSelection.providerId`. A new engine only implements `ExternalEngine` and registers it.
 */
import type {
  Logger,
  MessageId,
  QueryId,
  SessionEvent,
  SessionId,
  SessionProjection,
  SessionStorePort,
  TraceContext,
  TurnId,
  TurnInputIntentMetadata,
} from "@zcode/contracts";
import type { PromptAdmissionReceipt, TurnAttachment } from "@zcode/core";

/** Answer from the v4 `resolveInteraction` command, as much as an engine's bridge needs. */
export interface ExternalEngineInteractionAnswer {
  optionId?: string;
  freeText?: string;
  action?: "accept" | "decline" | "cancel";
  /** Jawaban kartu pertanyaan (`AskUserQuestion`): `{ answers, annotations? }`. */
  content?: Record<string, unknown>;
}

/** Model selection as sent by the composer (`intent.modelSelection`). */
export interface ExternalEngineSelection {
  providerId: string;
  modelId: string;
  options?: { reasoningLevel?: string };
}

export interface ExternalEngineAdmitOptions {
  inputId?: string;
  queryId?: QueryId;
  traceContext: TraceContext;
  /** Original text before slash-command resolution. */
  displayInput?: string;
  model?: string;
  effort?: string;
  attachments?: readonly TurnAttachment[];
  /**
   * Cross-engine catch-up block (docs/claude-subscription.md §6). Sent to the engine in front of
   * the prompt only; the stored and displayed user message keep the original text.
   */
  contextPrefix?: string;
  /**
   * Pre-assigned user message id. Queue drain emits `TurnSteerDrained` before the turn starts,
   * so the drained row and the new turn must anchor to the same message (docs §7).
   */
  userMessageId?: MessageId;
  /**
   * Pre-assigned turn id, set together with `userMessageId` by queue drain: the stored row is
   * written before the turn starts and must carry the same `anchor.turnId` as its TurnStarted.
   */
  turnId?: TurnId;
  /** Canonical intent metadata from v4 admission; drives delivery and the `TurnSteer*` payloads. */
  intent?: TurnInputIntentMetadata;
}

/**
 * Per-session owner of one engine's runtime. `input-facade` calls `admit` for prompts whose
 * model selection belongs to the engine; everything else keeps the ZCode runtime path.
 * The controller owns the engine's queue/steer admission (`queued` receipts) and its process.
 */
export interface ExternalEngineController {
  /** `true` when this selection must run through this engine. */
  handles(selection: { providerId?: string } | undefined): selection is ExternalEngineSelection;
  admit(
    input: string,
    selection: ExternalEngineSelection,
    mode: string | undefined,
    options: ExternalEngineAdmitOptions,
  ): Promise<PromptAdmissionReceipt>;
  /** `true` when the pending input id belongs to this controller's queue. */
  ownsPendingInput(pendingInputId: string): boolean;
  /** Remove a held queue item; emits `TurnSteerDiscarded`. `false` when not held here. */
  discardPendingInput(pendingInputId: string, reason?: string): Promise<boolean>;
  /**
   * Catch-up block for a prompt about to run on the ZCode runtime: engine turns the runtime has
   * not seen (docs/claude-subscription.md §6). `undefined` when there are none.
   */
  runtimeCatchUp(): Promise<string | undefined>;
  /** Stop the engine process/session; safe to call more than once. */
  close(): Promise<void>;
}

/** Masukan pembuatan sesi anak read-only untuk subagent mesin luar (docs/fungu/subagent-panel-claude.md). */
export interface ExternalChildSessionInput {
  childSessionId: SessionId;
  parentToolCallId: string;
  agentType: string;
  title: string;
  traceContext: TraceContext;
}

/** Sesi anak yang sudah dibuat host; event dengan sessionId anak disimpan lalu diteruskan ke v4. */
export interface ExternalChildSessionHandle {
  readonly sessionId: SessionId;
  appendEvent(event: SessionEvent, traceContext: TraceContext): Promise<void>;
}

/** Everything `createController` needs; all engines get the same session-scoped wiring. */
export interface ExternalEngineControllerDeps {
  sessionId: SessionId;
  workingDirectory: string;
  traceContext: TraceContext;
  appendEvent: (event: SessionEvent, traceContext: TraceContext) => Promise<void>;
  readProjection: () => Promise<SessionProjection>;
  sessionStore?: SessionStorePort;
  logger: Logger;
  env?: NodeJS.ProcessEnv;
  /**
   * Batas token auto-compact pilihan user (docs/fungu/batas-auto-compact.md), dibaca saat dipakai
   * supaya perubahan berlaku pada sesi hidup. Absen/`0` = ikuti mesin. Cara menerapkannya milik adapter: knob bawaan mesin, atau `compactCommand` di lapisan ACP.
   */
  autoCompactTokens?: () => number | undefined;
  /**
   * Writes the engine's own session title (Claude CLI `ai-title`, opencode `session_info_update`)
   * through core (CAS titleSource, one owner). Absent = the host has no title generation
   * configured (e.g. automation); the engine must never generate a title itself.
   */
  persistGeneratedTitle?: (title: string) => Promise<void>;
  /**
   * Membuat sesi anak `subagent_child` untuk satu subagent. Tidak ada = host tidak mendukung;
   * mesin memakai ringkasan di kartu seperti sebelumnya. Menolak (reject) = gagal untuk subagent itu saja.
   */
  openChildSession?: (input: ExternalChildSessionInput) => Promise<ExternalChildSessionHandle>;
}

/** One registered engine; process-wide, keyed by `providerId`. */
export interface ExternalEngine {
  /** Matches `modelSelection.providerId`. */
  readonly providerId: string;
  /** Nilai `info.agent` pada pesan tersimpan milik engine ini (dipakai catch-up untuk mengenali giliran). */
  readonly agentName: string;
  /** Nama tampilan engine di label catch-up, mis. `Claude` atau `opencode`. */
  readonly agentLabel: string;
  /**
   * `true` when the engine needs image bytes inline: `zcode-artifact://` attachment URIs are
   * replaced by artifact content before `admit`.
   */
  readonly inlineArtifactAttachments: boolean;
  /** One controller per session, built by the session's hub. */
  createController(deps: ExternalEngineControllerDeps): ExternalEngineController;
  /**
   * v4 `resolveInteraction` hook. `true` when the interaction belongs to this engine and the
   * answer was delivered; the caller must then skip the upstream broker.
   */
  resolveInteraction(interactionId: string, answer: ExternalEngineInteractionAnswer): boolean;
  /** v4 `stop` hook. `true` when this engine owns the session's running turn. */
  stopTurn(sessionId: SessionId): boolean;
  /** v4 `switchCollaborationMode` hook. `true` when the session has a live process of this engine. */
  syncLivePermissionMode(sessionId: SessionId, mode: string): boolean;
}
