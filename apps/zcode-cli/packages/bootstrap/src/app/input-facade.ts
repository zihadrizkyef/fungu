import type { AgentRuntime, TurnAttachment, TurnResult } from "@zcode/core";
import {
  SessionEventType,
  traceContextToLogContext,
  type InputHistoryEntry,
  type InputHistoryKind,
  type InputHistoryStorePort,
  type Logger,
  type SessionId,
  type SessionStorePort,
  type ToolArtifactStorePort,
  type TraceContext,
} from "@zcode/contracts";
import {
  externalizePromptAttachments,
  materializeInputHistoryEntry,
  normalizePromptInput,
  projectInputHistoryAttachments,
} from "./prompt-input.js";
import type { PrepareUserExecutionBoundary, SubmitPromptOptions, ZCodeApp } from "./types.js";
import type { CliDefaultSelection } from "./cli-default-selection.js";
import { ClaudeChatSesi } from "./claudeChatSession.js";
import { bacaSesiClaude, simpanSesiClaude } from "./claudeSessionResume.js";

/** Sama dengan `CLAUDE_CLI_PROVIDER_ID` di `packages/ui/src/lib/modelSelectionGroups.ts`. */
const CLAUDE_CLI_PROVIDER_ID = "claude-cli";

type InputFacade = Pick<
  ZCodeApp,
  | "continueActiveTarget"
  | "enqueueDeferredInput"
  | "recordInputHistory"
  | "editQueueItem"
  | "lockQueueItemEdit"
  | "releaseQueueItemEdit"
  | "recallPreviousInputHistory"
  | "removeQueueItem"
  | "reserveQueueItem"
  | "markQueueItemPromoting"
  | "releaseQueueItemReservation"
  | "clearQueueItems"
  | "completeExternalQueueDrain"
  | "reorderQueueItem"
  | "setQueueAutoDrain"
  | "setFollowupMode"
  | "sendInput"
  | "steerTurn"
  | "submitPrompt"
>;

interface CreateInputFacadeDeps {
  cliDefaultSelection?: CliDefaultSelection;
  artifactStore?: ToolArtifactStorePort;
  customCommandPromptResolver?: (
    text: string,
    options?: Pick<SubmitPromptOptions, "abortSignal" | "traceContext">,
  ) => Promise<string | undefined>;
  inputHistoryStore?: InputHistoryStorePort;
  logger: Logger;
  prepareUserExecutionBoundary: PrepareUserExecutionBoundary;
  runtime: AgentRuntime;
  sessionId: SessionId;
  traceContext: TraceContext;
  /** Folder kerja chat; dipakai saat proses `claude` di-spawn. */
  workingDirectory: string;
  /** Session store CLI; dipakai adapter Claude untuk menyimpan transcript. */
  sessionStore?: SessionStorePort;
}

export function createInputFacade(deps: CreateInputFacadeDeps): InputFacade {
  const preparePromptBoundary = async (options?: SubmitPromptOptions): Promise<void> => {
    await deps.prepareUserExecutionBoundary(options);
  };

  // K-83: satu proses `claude` per sesi, dibuat saat giliran Claude pertama dikirim.
  // Proses lain tidak tersentuh; yang membedakan hanyalah provider pada pilihan model.
  let claudeChat: ClaudeChatSesi | null = null;
  const dapatkanClaudeChat = async (
    pemilihan: {
      providerId: string;
      modelId: string;
      options?: { reasoningLevel?: string };
    },
    mode?: string,
  ): Promise<ClaudeChatSesi> => {
    if (claudeChat) return claudeChat;
    // T-212: session_id Claude disimpan sebagai entri generik di session store CLI.
    // Tidak ada kolom/tabel upstream baru; entri hilang = chat baru.
    const tersimpan = await bacaSesiClaude(deps.sessionStore, deps.sessionId);
    const lanjutDari = tersimpan?.sessionId ?? null;
    claudeChat = new ClaudeChatSesi({
      sessionId: deps.sessionId,
      folderKerja: deps.workingDirectory,
      model: pemilihan.modelId,
      effort: pemilihan.options?.reasoningLevel,
      permissionMode: mode === "plan" ? "plan" : "default",
      lanjutDari,
      // K-86/T-234: penanda dari bundle fork dipakai sekali saat proses anak di-spawn.
      forkDariInduk: tersimpan?.forkDariInduk === true,
      traceContext: deps.traceContext,
      appendEvent: (event, traceContext) => deps.runtime.appendEvent(event, traceContext),
      sessionStore: deps.sessionStore,
      logger: deps.logger,
      onSesiClaude: (sessionIdClaude) => {
        deps.logger.info("Session id Claude diterima", {
          module: "bootstrap.claude",
          sessionId: sessionIdClaude,
        });
        void simpanSesiClaude(deps.sessionStore, deps.sessionId, {
          sessionId: sessionIdClaude,
          model: pemilihan.modelId,
          effort: pemilihan.options?.reasoningLevel ?? null,
        }).catch((galat) =>
          deps.logger.warn("Gagal menyimpan session id Claude", {
            error: galat instanceof Error ? galat.message : String(galat),
            module: "bootstrap.claude",
          }),
        );
      },
    });
    return claudeChat;
  };

  const recordAcceptedInputHistory = async (
    text: string,
    kind: InputHistoryKind,
    recordTraceContext: TraceContext,
    attachments?: TurnAttachment[],
  ): Promise<InputHistoryEntry | null> => {
    if (!deps.inputHistoryStore) return null;
    try {
      return await deps.inputHistoryStore.recordInputHistory({
        attachments: projectInputHistoryAttachments(attachments),
        kind,
        projectID: deps.runtime.getProjectId(),
        sessionID: deps.sessionId,
        text,
      });
    } catch (error) {
      deps.logger.warn("Input history write failed", {
        ...traceContextToLogContext(recordTraceContext),
        error: error instanceof Error ? error.message : String(error),
        event: "input_history.record.failed",
        kind,
        module: "bootstrap",
        projectId: deps.runtime.getProjectId(),
        status: "failed",
      });
      return null;
    }
  };

  const recallPreviousInputHistory = async (skip?: number): Promise<InputHistoryEntry | null> => {
    if (!deps.inputHistoryStore) return null;
    const entry = await deps.inputHistoryStore.recallPreviousInputHistory({
      projectID: deps.runtime.getProjectId(),
      skip,
    });
    return await materializeInputHistoryEntry(entry, deps.artifactStore);
  };

  const runPromptTurn = async (
    promptInput: ReturnType<typeof normalizePromptInput>,
    options?: SubmitPromptOptions,
  ): Promise<TurnResult> => {
    const storedAttachments = await externalizePromptAttachments(promptInput.attachments, {
      artifactStore: deps.artifactStore,
      sessionId: deps.sessionId,
      traceContext: options?.traceContext ?? deps.traceContext,
    });
    await recordAcceptedInputHistory(
      promptInput.text,
      "prompt",
      options?.traceContext ?? deps.traceContext,
      storedAttachments,
    );
    const resolvedCommandPrompt = await deps.customCommandPromptResolver?.(promptInput.text, {
      abortSignal: options?.abortSignal,
      traceContext: options?.traceContext ?? deps.traceContext,
    });
    const runtimePromptText = resolvedCommandPrompt ?? promptInput.text;
    const turnAttribution = options?.automationId
      ? { automationId: options.automationId }
      : options?.offPeakTaskId
        ? {
            offPeakTaskId: options.offPeakTaskId,
            ...(options.offPeakRunType ? { offPeakRunType: options.offPeakRunType } : {}),
          }
        : {};
    return await deps.runtime.executeTurn(runtimePromptText, storedAttachments, {
      abortSignal: options?.abortSignal,
      browserAmbientContext: options?.browserAmbientContext,
      continueActiveTargetAfterTurn: true,
      ...(resolvedCommandPrompt !== undefined ? { displayInput: promptInput.text } : {}),
      inputId: options?.inputId,
      ...turnAttribution,
      intent: options?.intent,
      sharedContextRefs: options?.sharedContextRefs,
      queryId: options?.queryId,
      toolDisallowlist: options?.toolDisallowlist,
      traceContext: options?.traceContext ?? deps.traceContext,
      modelExecution: options?.modelExecution,
    });
  };

  const prepareRuntimePrompt = async (
    promptInput: ReturnType<typeof normalizePromptInput>,
    options?: SubmitPromptOptions,
  ): Promise<{ input: string; storedAttachments?: TurnAttachment[] }> => {
    const storedAttachments = await externalizePromptAttachments(promptInput.attachments, {
      artifactStore: deps.artifactStore,
      sessionId: deps.sessionId,
      traceContext: options?.traceContext ?? deps.traceContext,
    });
    const resolvedCommandPrompt = await deps.customCommandPromptResolver?.(promptInput.text, {
      abortSignal: options?.abortSignal,
      traceContext: options?.traceContext ?? deps.traceContext,
    });
    return {
      input: resolvedCommandPrompt ?? promptInput.text,
      ...(storedAttachments ? { storedAttachments } : {}),
    };
  };

  return {
    continueActiveTarget: async (options) => {
      const unsubscribe = options?.onEvent
        ? deps.runtime.subscribeEvents({ onSessionEvent: options.onEvent })
        : undefined;
      try {
        // cold resume 会在 prepare boundary 内触发 SessionStart Hook review。必须先订阅，
        // 否则 ReviewRequested 发生在订阅窗口之前，Dual ACK 永远拿不到释放 authority。
        await preparePromptBoundary(options);
        return await deps.runtime.continueActiveTargetLoop({
          abortSignal: options?.abortSignal,
          inputId: options?.inputId,
          intent: options?.intent,
          traceContext: options?.traceContext ?? deps.traceContext,
          trigger: "manual",
          verifyBeforeFirstContinue: false,
        });
      } finally {
        unsubscribe?.();
      }
    },
    recordInputHistory: async (input, kind = "slash_command") => {
      const promptInput = normalizePromptInput(input);
      const attachments = await externalizePromptAttachments(promptInput.attachments, {
        artifactStore: deps.artifactStore,
        sessionId: deps.sessionId,
        traceContext: deps.traceContext,
      });
      return recordAcceptedInputHistory(promptInput.text, kind, deps.traceContext, attachments);
    },
    recallPreviousInputHistory,
    sendInput: async (input, options) => {
      const promptInput = normalizePromptInput(input);
      const delivery = options?.delivery ?? "auto";
      const unsubscribe =
        options?.onEvent || options?.onTurnStartedObserved
          ? deps.runtime.subscribeEvents({
              onSessionEvent: async (event) => {
                await options?.onEvent?.(event);
                if (
                  event.type === SessionEventType.TurnStarted &&
                  (event.payload as { inputId?: unknown }).inputId === options?.inputId
                ) {
                  // TurnStarted 只用于后续关联；admission ACK 不等待 projection commit。
                  options?.onTurnStartedObserved?.(event);
                }
              },
            })
          : undefined;
      try {
        // resume review 属于本次 prompt 生命周期，订阅覆盖 prepare boundary；Core admission
        // 在同一个 session runtime 内完成 start/queue，不在这里读取 activeTurn 做分叉。
        await preparePromptBoundary(options);
        options = deps.cliDefaultSelection?.prepareInput(options) ?? options;
        const prepared = await prepareRuntimePrompt(promptInput, options);
        const pemilihanClaude = options?.intent?.modelSelection;
        if (pemilihanClaude?.providerId === CLAUDE_CLI_PROVIDER_ID) {
          const claude = await dapatkanClaudeChat(pemilihanClaude, options?.intent?.mode);
          // T-220: antrean sederhana — tunggu giliran berjalan usai sebelum mengirim berikutnya.
          // Steer ke giliran aktif belum didukung CLI mode -p.
          while (claude.sedangGiliran) await claude.giliranSelesai;
          const admissionClaude = claude.admitPrompt(prepared.input, {
            inputId: options?.inputId,
            queryId: options?.queryId,
            traceContext: options?.traceContext ?? deps.traceContext,
            ...(prepared.input !== promptInput.text ? { displayInput: promptInput.text } : {}),
            model: pemilihanClaude.modelId,
            effort: pemilihanClaude.options?.reasoningLevel,
            lampiran: prepared.storedAttachments,
          });
          if (admissionClaude.kind !== "started") {
            throw new Error("Runtime Claude tidak bisa mengantre giliran");
          }
          await recordAcceptedInputHistory(
            promptInput.text,
            "prompt",
            options?.traceContext ?? deps.traceContext,
            prepared.storedAttachments,
          );
          if (unsubscribe) void admissionClaude.completion.then(unsubscribe, unsubscribe);
          return {
            completion: admissionClaude.completion,
            kind: "started_turn",
            turnId: admissionClaude.turnId,
          };
        }
        const result = await deps.runtime.admitPrompt(prepared.input, prepared.storedAttachments, {
          ...options,
          delivery,
          traceContext: options?.traceContext ?? deps.traceContext,
          ...(prepared.input !== promptInput.text ? { displayInput: promptInput.text } : {}),
        });
        if (result.kind === "started") {
          await recordAcceptedInputHistory(
            promptInput.text,
            "prompt",
            options?.traceContext ?? deps.traceContext,
            prepared.storedAttachments,
          );
          if (unsubscribe) void result.completion.then(unsubscribe, unsubscribe);
          return {
            completion: result.completion,
            kind: "started_turn",
            turnId: result.turnId,
          };
        }
        unsubscribe?.();
        if (result.kind === "queued") {
          await recordAcceptedInputHistory(
            promptInput.text,
            "steered_input",
            options?.traceContext ?? deps.traceContext,
            prepared.storedAttachments,
          );
        }
        return result;
      } catch (error) {
        unsubscribe?.();
        throw error;
      }
    },
    enqueueDeferredInput: async (input, options) => {
      options = deps.cliDefaultSelection?.prepareInput(options) ?? options;
      const result = await deps.runtime.enqueueDeferredInput({
        input,
        inputPresentation: "user_steer",
        ...(options?.commandKind ? { commandKind: options.commandKind } : {}),
        ...(options?.delivery ? { delivery: options.delivery } : {}),
        ...(options?.intent ? { intent: options.intent } : {}),
        ...(options?.attachments ? { attachments: options.attachments } : {}),
        ...(options?.toolDisallowlist ? { toolDisallowlist: options.toolDisallowlist } : {}),
        ...(options?.intent?.queueItemId ? { pendingInputId: options.intent.queueItemId } : {}),
        ...(options?.inputId ? { inputId: options.inputId } : {}),
        ...(options?.queryId ? { queryId: options.queryId } : {}),
        traceContext: options?.traceContext ?? deps.traceContext,
      });
      if (result.kind === "queued") {
        await recordAcceptedInputHistory(
          input,
          "steered_input",
          options?.traceContext ?? deps.traceContext,
        );
      }
      return result;
    },
    steerTurn: async (input, options) => {
      options = deps.cliDefaultSelection?.prepareInput(options) ?? options;
      const unsubscribe = options?.onEvent
        ? deps.runtime.subscribeEvents({ onSessionEvent: options.onEvent })
        : undefined;
      try {
        const result = await deps.runtime.steerTurn({
          inputPresentation: "user_steer",
          commandKind: options?.commandKind,
          inputId: options?.inputId,
          queryId: options?.queryId,
          expectedTurnId: options?.expectedTurnId,
          delivery: options?.delivery,
          intent: options?.intent,
          attachments: options?.attachments,
          pendingInputId: options?.intent?.queueItemId,
          input,
          toolDisallowlist: options?.toolDisallowlist,
          traceContext: options?.traceContext ?? deps.traceContext,
        });
        if (result.kind === "queued") {
          await recordAcceptedInputHistory(
            input,
            "steered_input",
            options?.traceContext ?? deps.traceContext,
          );
        }
        return result;
      } finally {
        unsubscribe?.();
      }
    },
    removeQueueItem: async (pendingInputId, options) => {
      // v4 queue 单项删除：把 v4 命令桥到 runtime 单项 pending-input 移除。
      return deps.runtime.removePendingInputById({
        pendingInputId,
        reason: options?.reason ?? "user_removed",
        reservationId: options?.reservationId,
        traceContext: options?.traceContext ?? deps.traceContext,
      });
    },
    reserveQueueItem: async (pendingInputId, reservationId, options) =>
      deps.runtime.reservePendingInputById({
        pendingInputId,
        reservationId,
        traceContext: options?.traceContext ?? deps.traceContext,
      }),
    markQueueItemPromoting: async (pendingInputId, reservationId, options) =>
      deps.runtime.markPendingInputPromoting({
        pendingInputId,
        reservationId,
        traceContext: options?.traceContext ?? deps.traceContext,
      }),
    releaseQueueItemReservation: async (pendingInputId, reservationId, options) =>
      deps.runtime.releasePendingInputReservation({
        pendingInputId,
        reservationId,
        traceContext: options?.traceContext ?? deps.traceContext,
      }),
    editQueueItem: async (pendingInputId, newText, options) => {
      // v4 queue 单项编辑：原地替换排队输入（reducer 同 id 原地更新，保位）。
      const { traceContext, ...edit } = options ?? {};
      return deps.runtime.editPendingInputById({
        ...edit,
        pendingInputId,
        ...(newText !== undefined ? { newText } : {}),
        traceContext: traceContext ?? deps.traceContext,
      });
    },
    lockQueueItemEdit: async (pendingInputId, editLock, options) =>
      deps.runtime.lockPendingInputEdit({
        pendingInputId,
        editLock,
        traceContext: options?.traceContext ?? deps.traceContext,
      }),
    releaseQueueItemEdit: async (pendingInputId, options) =>
      deps.runtime.releasePendingInputEdit({
        pendingInputId,
        traceContext: options?.traceContext ?? deps.traceContext,
      }),
    reorderQueueItem: async (pendingInputId, beforePendingInputId, options) => {
      // v4 queue 重排：移动排队项到锚点前（null=队尾）。
      return deps.runtime.reorderPendingInput({
        pendingInputId,
        beforePendingInputId,
        traceContext: options?.traceContext ?? deps.traceContext,
      });
    },
    clearQueueItems: async (options) => {
      // v4 clearQueueAndSend：清空 active turn 内存项 + held 投影残留。
      return deps.runtime.clearAllPendingInputs(options?.traceContext ?? deps.traceContext);
    },
    setQueueAutoDrain: async (autoDrain, options) => {
      // v4 setAutoDrain：翻转 queue autoDrain 授权位（会话级配置事件）。
      await deps.runtime.setQueueAutoDrain({
        autoDrain,
        traceContext: options?.traceContext ?? deps.traceContext,
      });
    },
    completeExternalQueueDrain: () => {
      deps.runtime.completeExternalQueueDrain();
    },
    setFollowupMode: async (mode, options) => {
      // v4 setFollowupMode：翻转 followup 路由模式（queue/guide）。
      await deps.runtime.setFollowupMode({
        mode,
        traceContext: options?.traceContext ?? deps.traceContext,
      });
    },
    submitPrompt: async (prompt, options) => {
      const promptInput = normalizePromptInput(prompt);
      const unsubscribe = options?.onEvent
        ? deps.runtime.subscribeEvents({ onSessionEvent: options.onEvent })
        : undefined;
      try {
        await preparePromptBoundary(options);
        options = deps.cliDefaultSelection?.prepareInput(options) ?? options;
        return await runPromptTurn(promptInput, options);
      } finally {
        unsubscribe?.();
      }
    },
  };
}
