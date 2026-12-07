/**
 * Claude CLI as an external engine (see ../external-engine/contract.ts). Pure wiring: the
 * controller, interaction bridge and title request keep their own behavior; this object only
 * exposes them behind the generic `ExternalEngine` interface. Registered by the composition root.
 */
import { CLAUDE_CLI_PROVIDER_ID } from "@zcode/shared/claude-cli";
import type { ExternalEngine } from "../external-engine/index.js";
import { requestClaudeSessionTitle } from "./claudeChatTitle.js";
import { createClaudeChatController } from "./controller.js";
import {
  resolveClaudeInteraction,
  stopClaudeTurn,
  syncClaudeLivePermissionMode,
} from "./interactionBridge.js";
import { CLAUDE_CLI_AGENT_NAME } from "./transcriptPersistence.js";

export const claudeExternalEngine: ExternalEngine = {
  providerId: CLAUDE_CLI_PROVIDER_ID,
  agentName: CLAUDE_CLI_AGENT_NAME,
  agentLabel: "Claude",
  // Claude CLI perlu isi gambar inline; URI artifact diganti data URL (lihat prompt-input.ts).
  inlineArtifactAttachments: true,
  createController: (deps) =>
    createClaudeChatController({
      sessionId: deps.sessionId,
      workingDirectory: deps.workingDirectory,
      traceContext: deps.traceContext,
      appendEvent: deps.appendEvent,
      readProjection: deps.readProjection,
      sessionStore: deps.sessionStore,
      openChildSession: deps.openChildSession,
      logger: deps.logger,
      // Judul sesi dari AI (docs/fungu/session-title-ai.md): satu panggilan `claude -p` model
      // haiku dari pesan pertama; penulisan tetap lewat core supaya titleSource satu pemilik.
      ...(deps.persistGeneratedTitle
        ? {
            titleGeneration: {
              generate: ({ userText }: { userText: string }) =>
                requestClaudeSessionTitle({
                  userText,
                  workingDirectory: deps.workingDirectory,
                  env: deps.env,
                  sessionId: deps.sessionId,
                  logger: deps.logger,
                }),
              persist: deps.persistGeneratedTitle,
            },
          }
        : {}),
    }),
  resolveInteraction: resolveClaudeInteraction,
  stopTurn: stopClaudeTurn,
  syncLivePermissionMode: syncClaudeLivePermissionMode,
};
