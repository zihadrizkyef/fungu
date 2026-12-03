/**
 * Generic held-prompt queue for engines whose process runs one turn at a time and cannot take
 * input mid-turn (opencode over ACP). It owns the same `TurnSteerQueued` / `TurnSteerDrained` /
 * `TurnSteerDiscarded` event order as the Claude controller (docs/fungu/claude-subscription.md
 * section 7), so the projection and queue panel need no engine awareness:
 *
 * - idle -> start the turn;
 * - busy + `startNow` -> stop the running turn (same as the stop button), then start;
 * - busy + `queue` or `guide` (no mid-turn steering) -> hold, announce `TurnSteerQueued`, drain
 *   FIFO when the running turn ends (durable user row first, then `TurnSteerDrained`).
 */
import {
  SessionEventType,
  createMessageId,
  createSessionEvent,
  createTurnId,
  type Logger,
  type SessionEvent,
  type SessionId,
  type TraceContext,
  type TurnId,
  type TurnInputIntentMetadata,
} from "@zcode/contracts";
import type { PromptAdmissionReceipt } from "@zcode/core";
import type { ExternalEngineAdmitOptions } from "./contract.js";

/** Match Core's queue payload preview/size so the projection renders identical rows. */
const PREVIEW_CHARS = 200;

function previewInput(value: string): string {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= PREVIEW_CHARS) return normalized;
  return `${normalized.slice(0, PREVIEW_CHARS)}...`;
}

function measureUtf8Bytes(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

type Delivery = "startNow" | "queue" | "guide";

/** v4 requested delivery -> admission route; attachments cannot be steered, so they queue. */
function resolveDelivery(
  intent: TurnInputIntentMetadata | undefined,
  hasAttachments: boolean,
): Delivery {
  const requested = intent?.requestedDelivery ?? "startNow";
  if (requested === "guide" && hasAttachments) return "queue";
  return requested === "auto" ? "startNow" : requested;
}

/** What the queue needs from the engine's per-session runner (the single turn owner). */
export interface ExternalQueueRunner<TPayload> {
  /** `true` while a turn is running. */
  busy(): boolean;
  /** Settles when the running turn (if any) ends. */
  idle(): Promise<void>;
  /** Interrupt the running turn (stop button semantics). */
  stopTurn(): void;
  activeTurnId(): TurnId | undefined;
  lastTurnId(): TurnId | undefined;
  /** Starts a turn now. `options.userMessageId` is set for drained items (row already stored). */
  startTurn(
    input: string,
    payload: TPayload,
    options: ExternalEngineAdmitOptions,
  ): Promise<PromptAdmissionReceipt>;
  /** Durable user row for a drained item; must finish before `TurnSteerDrained` is emitted. */
  persistDrainedMessage(
    input: string,
    options: ExternalEngineAdmitOptions,
    messageId: ReturnType<typeof createMessageId>,
  ): Promise<void>;
}

interface HeldItem<TPayload> {
  pendingInputId: string;
  input: string;
  payload: TPayload;
  options: ExternalEngineAdmitOptions;
}

export interface ExternalPromptQueueDeps<TPayload> {
  sessionId: SessionId;
  traceContext: TraceContext;
  appendEvent: (event: SessionEvent, traceContext: TraceContext) => Promise<void>;
  logger: Logger;
  /** Log module name, e.g. `bootstrap.opencode_acp_runtime`. */
  logModule: string;
  runner: ExternalQueueRunner<TPayload>;
}

export interface ExternalPromptQueue<TPayload> {
  admit(
    input: string,
    payload: TPayload,
    options: ExternalEngineAdmitOptions,
  ): Promise<PromptAdmissionReceipt>;
  owns(pendingInputId: string): boolean;
  /** Jumlah item yang masih ditahan (0 = antrean kosong; dipakai penutup proses idle). */
  pendingCount(): number;
  discard(pendingInputId: string, reason?: string): Promise<boolean>;
  /** Held items take the newest payload (e.g. the latest permission mode) before they run. */
  updatePayloads(update: (payload: TPayload) => TPayload): void;
}

export function createExternalPromptQueue<TPayload>(
  deps: ExternalPromptQueueDeps<TPayload>,
): ExternalPromptQueue<TPayload> {
  const { runner } = deps;
  const pending: HeldItem<TPayload>[] = [];

  /** Serializes admission decisions and drain steps (no step awaits a running turn). */
  let gate: Promise<void> = Promise.resolve();
  const serialize = <T>(task: () => Promise<T>): Promise<T> => {
    const run = gate.then(task, task);
    gate = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  const emitEvent = (type: SessionEventType, payload: unknown, turnId: TurnId | undefined): void => {
    const event = createSessionEvent(type, deps.sessionId, payload, {
      ...(turnId ? { turnId } : {}),
      traceId: deps.traceContext.traceId,
    });
    void deps.appendEvent(event, deps.traceContext).catch((error: unknown) =>
      deps.logger.warn("External engine queue event append failed", {
        module: deps.logModule,
        error: error instanceof Error ? error.message : String(error),
        sessionEventType: type,
      }),
    );
  };

  /** Every turn the queue starts drains the queue again once it completes. */
  const chainDrain = (receipt: PromptAdmissionReceipt): void => {
    if (receipt.kind !== "started") return;
    const again = (): void => void serialize(() => drainStep()).catch(logDrainFailure);
    void receipt.completion.then(again, again);
  };

  const logDrainFailure = (error: unknown): void =>
    deps.logger.warn("External engine queue drain failed", {
      module: deps.logModule,
      error: error instanceof Error ? error.message : String(error),
    });

  const scheduleDrain = (): void => {
    void serialize(() => drainStep()).catch(logDrainFailure);
  };

  const startNow = async (
    input: string,
    payload: TPayload,
    options: ExternalEngineAdmitOptions,
  ): Promise<PromptAdmissionReceipt> => {
    const receipt = await runner.startTurn(input, payload, options);
    chainDrain(receipt);
    return receipt;
  };

  /** Never awaits a running turn: it re-arms itself on the turn end and returns. */
  const drainStep = async (): Promise<void> => {
    if (pending.length === 0) return;
    if (runner.busy()) {
      void runner.idle().then(scheduleDrain, scheduleDrain);
      return;
    }
    const next = pending.shift();
    if (!next) return;
    const messageId = createMessageId();
    // turnId pre-assigned so the row stored before the turn starts carries the same
    // anchor.turnId as its TurnStarted (see externalMessageAnchor in transcript.ts).
    const drainedOptions: ExternalEngineAdmitOptions = {
      ...next.options,
      userMessageId: messageId,
      turnId: createTurnId(),
    };
    // Durable row first: TurnSteerDrained releases the live-input pin, which must not outrun
    // the persisted transcript (same invariant as Core's session-input promotion).
    await runner.persistDrainedMessage(next.input, drainedOptions, messageId).catch((error: unknown) =>
      deps.logger.warn("External engine queued message persistence failed", {
        module: deps.logModule,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    const boundaryTurnId = runner.lastTurnId() ?? runner.activeTurnId();
    emitEvent(
      SessionEventType.TurnSteerDrained,
      {
        pendingInputIds: [next.pendingInputId],
        ...(next.options.queryId ? { queryIds: [next.options.queryId] } : {}),
        targetTurnId: boundaryTurnId,
        injectedMessageIds: [messageId],
        drainedInputs: [
          {
            pendingInputId: next.pendingInputId,
            messageId,
            text: next.options.displayInput ?? next.input,
            delivery: "queue",
            ...(next.options.intent ? { intent: next.options.intent } : {}),
          },
        ],
      },
      boundaryTurnId,
    );
    await startNow(next.input, next.payload, drainedOptions);
  };

  const hold = (
    input: string,
    payload: TPayload,
    options: ExternalEngineAdmitOptions,
  ): PromptAdmissionReceipt => {
    const pendingInputId = options.intent?.queueItemId ?? options.inputId ?? createMessageId();
    const intent: TurnInputIntentMetadata | undefined = options.intent
      ? { ...options.intent, admittedDelivery: "queue" }
      : undefined;
    const turnId = runner.activeTurnId() ?? runner.lastTurnId() ?? createTurnId();
    emitEvent(
      SessionEventType.TurnSteerQueued,
      {
        pendingInputId,
        ...(options.inputId ? { inputId: options.inputId } : {}),
        ...(options.queryId ? { queryId: options.queryId } : {}),
        input,
        inputPreview: previewInput(options.displayInput ?? input),
        inputSize: measureUtf8Bytes(input),
        ...(intent ? { intent } : {}),
        targetTurnId: turnId,
        queueLength: pending.length + 1,
      },
      turnId,
    );
    pending.push({ pendingInputId, input, payload, options });
    scheduleDrain();
    return { kind: "queued", pendingInputId, queueLength: pending.length, turnId };
  };

  return {
    admit: (input, payload, options) =>
      serialize(async () => {
        const delivery = resolveDelivery(options.intent, (options.attachments?.length ?? 0) > 0);
        const busy = runner.busy() || pending.length > 0;
        if (!busy) return await startNow(input, payload, options);
        if (delivery === "startNow" && runner.busy()) {
          // Send-now preempts the running turn (same as the stop button), then starts.
          runner.stopTurn();
          await runner.idle();
          return await startNow(input, payload, options);
        }
        // `guide` cannot steer an ACP turn mid-flight: it waits in the queue like `queue`.
        return hold(input, payload, options);
      }),

    owns: (pendingInputId) => pending.some((item) => item.pendingInputId === pendingInputId),

    pendingCount: () => pending.length,

    discard: (pendingInputId, reason) =>
      serialize(async () => {
        const index = pending.findIndex((item) => item.pendingInputId === pendingInputId);
        if (index < 0) return false;
        const [item] = pending.splice(index, 1);
        const boundaryTurnId = runner.lastTurnId() ?? runner.activeTurnId() ?? createTurnId();
        emitEvent(
          SessionEventType.TurnSteerDiscarded,
          {
            pendingInputIds: [item!.pendingInputId],
            targetTurnId: boundaryTurnId,
            reason: reason === "promoted" ? "promoted" : "user_removed",
          },
          boundaryTurnId,
        );
        return true;
      }),

    updatePayloads: (update) => {
      for (const item of pending) item.payload = update(item.payload);
    },
  };
}
