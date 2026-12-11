/**
 * Public contract of the Qwen chat runtime inside zcode-cli (docs/fungu/qwen-cli.md).
 * A session whose model selection uses provider `qwen-cli` is executed by one long-lived
 * `qwen --acp` process (Agent Client Protocol over stdio) on top of the generic ACP layer
 * (`../acp-engine/`); its stream is mapped to the same SessionEvents so the v4 projection,
 * store, and permission dialog are reused. The engine is registered through the generic
 * external-engine registry (`app/create-app.ts`).
 */
export type { ExternalEngine, ExternalEngineController } from "../external-engine/index.js";
export type { AcpAdmitOptions, AcpSessionOptions } from "../acp-engine/index.js";
