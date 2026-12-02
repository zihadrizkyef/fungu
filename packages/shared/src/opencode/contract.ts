/**
 * Public contract of the Fungu opencode domain module (docs/fungu/opencode-subscription.md).
 * Types and constants for running chats through the user's own `opencode acp` process
 * (Agent Client Protocol, JSON-RPC 2.0 over stdio). No credential or account data ever enters
 * these types: Fungu never reads opencode's auth files.
 */

/** Pseudo provider id for opencode models in `modelSelection.providerId`. */
export const OPENCODE_PROVIDER_ID = "opencode-acp";

/** Generic session-store entry type that stores the opencode session id (no schema change). */
export const OPENCODE_SESSION_ENTRY_TYPE = "fungu:opencode-session-id";

/** Interaction id prefix for permission requests answered by the `opencode` process. */
export const OPENCODE_INTERACTION_PREFIX = "opencode:";

/** Environment variable that overrides the `opencode` binary path. */
export const OPENCODE_BINARY_ENV = "FUNGU_OPENCODE_BIN";

/** State of the `opencode` binary on the user's machine. */
export type OpencodeStatus =
  | { installed: false; reason: "not-found" | "failed" }
  | { installed: true; version: string | null };

/** One model the composer can offer (free models only). */
export interface OpencodeModel {
  /** `provider/model` value for `session/set_config_option` (`model`). */
  value: string;
  /** Display name from opencode, e.g. "opencode/MiMo-V2.6-Flash Free". */
  label: string;
}

/** Model list for the composer. `source` tells whether opencode answered. */
export interface OpencodeModelList {
  source: "opencode" | "unavailable";
  models: OpencodeModel[];
}

/** One option of an ACP `configOptions` select (grouped options are flattened by the parser). */
export interface AcpConfigSelectValue {
  value: string;
  name: string;
}

/** One entry of `configOptions` as returned by `session/new` / `session/load`. */
export interface AcpConfigOption {
  id: string;
  category?: string;
  currentValue?: string;
  options: AcpConfigSelectValue[];
}

/** Codes of `TurnError.error.code` produced by the opencode engine. */
export type OpencodeErrorCode =
  | "fungu.opencode.notInstalled"
  | "fungu.opencode.authRequired"
  | "fungu.opencode.modelUnavailable"
  | "fungu.opencode.modelNotFound"
  | "fungu.opencode.noFreeModel"
  | "fungu.opencode.processExited"
  | "fungu.opencode.error";

/** How a Fungu session mode maps onto opencode (agent mode + who answers permission requests). */
export interface OpencodePolicy {
  /** opencode agent mode (`mode` config option). */
  agentMode: "build" | "plan";
  /**
   * Who answers `session/request_permission`: `ask` = the user (both edit and shell),
   * `edits` = edits are auto-allowed, shell asks (guarded), `all` = everything is auto-allowed.
   */
  autoAllow: "none" | "edits" | "all";
}
