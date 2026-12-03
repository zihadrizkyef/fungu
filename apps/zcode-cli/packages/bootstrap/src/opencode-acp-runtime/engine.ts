/**
 * opencode as an external engine (see ../external-engine/contract.ts). The controller and
 * process session keep their own behavior; this object only exposes them behind the generic
 * `ExternalEngine` interface. Registered by the composition root (`app/create-app.ts`).
 */
import { OPENCODE_PROVIDER_ID } from "@zcode/shared/opencode";
import type { ExternalEngine } from "../external-engine/index.js";
import { createOpencodeController } from "./controller.js";
import {
  resolveOpencodeInteraction,
  stopOpencodeTurn,
  syncOpencodeLivePermissionMode,
} from "./interactionBridge.js";
import { OPENCODE_AGENT_NAME } from "./opencodeSession.js";

export const opencodeExternalEngine: ExternalEngine = {
  providerId: OPENCODE_PROVIDER_ID,
  agentName: OPENCODE_AGENT_NAME,
  agentLabel: "opencode",
  // Image attachments are sent inline as ACP image blocks; artifact URIs are replaced by data URLs.
  inlineArtifactAttachments: true,
  // No title generation: opencode has no cheap one-shot call; core's first-input title stays.
  createController: (deps) => createOpencodeController(deps),
  resolveInteraction: resolveOpencodeInteraction,
  stopTurn: stopOpencodeTurn,
  syncLivePermissionMode: syncOpencodeLivePermissionMode,
};
