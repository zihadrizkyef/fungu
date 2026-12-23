export type {
  ExternalChildSessionHandle,
  ExternalChildSessionInput,
  ExternalEngine,
  ExternalEngineAdmitOptions,
  ExternalEngineController,
  ExternalEngineControllerDeps,
  ExternalEngineInteractionAnswer,
  ExternalEngineSelection,
} from "./contract.js";
export type { ExternalEngineHub } from "./registry.js";
export {
  createExternalEngineHub,
  externalEngineLabelForAgent,
  getExternalEngine,
  isExternalEngineProvider,
  registerExternalEngine,
  resolveExternalEngineInteraction,
  stopExternalEngineTurn,
  syncExternalEngineLivePermissionMode,
} from "./registry.js";
export {
  catchUpLabel,
  catchUpMessageText,
  formatCatchUpEntries,
  isConversationMessage,
  selectMessagesAfterOwn,
  type CatchUpEntry,
} from "./catchUp.js";
export {
  createExternalPromptQueue,
  type ExternalPromptQueue,
  type ExternalPromptQueueDeps,
  type ExternalQueueRunner,
} from "./promptQueue.js";
export type { ExternalActiveTurn } from "./turn.js";
export {
  ExternalChildTranscript,
  type ExternalChildTranscriptOptions,
} from "./childTranscript.js";
export {
  finishExternalTool,
  startExternalTool,
  type ExternalToolPort,
  type ExternalToolRecord,
} from "./toolLifecycle.js";
export { createIdleReaper, type IdleReaper, type IdleReaperDeps } from "./idleReaper.js";
export { isAllowAnswer, isRememberAnswer, planApprovalFeedback } from "./permissionAnswer.js";
export {
  applyQuestionAnswersToInput,
  ASK_USER_QUESTION_TOOL_NAME,
  firstQuestionText,
  isAskUserQuestionToolName,
} from "./questionAnswer.js";
export {
  createEngineInteractionBridge,
  type EngineInteractionBridge,
} from "./interactionBridge.js";
export {
  appendSegmentDelta,
  closeSegments,
  type SegmentEmit,
  type SegmentedTurn,
} from "./streamSegments.js";
export {
  externalAttachmentMetas,
  externalSourcedIntent,
  saveExternalAssistantMessage,
  saveExternalToolPart,
  saveExternalUserMessage,
  type ExternalAttachmentMeta,
  type ExternalTurnAttachment,
  type TranscriptSegment,
  type TranscriptTool,
} from "./transcript.js";
export {
  readEngineSessionEntry,
  writeEngineModelSelection,
  writeEngineSessionEntry,
} from "./sessionEntry.js";
