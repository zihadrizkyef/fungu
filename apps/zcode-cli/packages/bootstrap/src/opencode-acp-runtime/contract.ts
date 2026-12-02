/**
 * Public contract of the opencode chat runtime inside zcode-cli (docs/fungu/opencode-subscription.md).
 * A session whose model selection uses provider `opencode-acp` is executed by one long-lived
 * `opencode acp` process (Agent Client Protocol over stdio) instead of the ZCode agent loop; its
 * stream is mapped to the same SessionEvents so the v4 projection, store, and permission dialog
 * are reused. The engine is registered through the generic external-engine registry.
 */
export type { ExternalEngine, ExternalEngineController } from "../external-engine/index.js";
export type { OpencodeAdmitOptions, OpencodeSessionOptions } from "./opencodeSession.js";
