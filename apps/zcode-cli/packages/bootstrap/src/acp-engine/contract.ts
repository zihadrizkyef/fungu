/**
 * Public contract of the generic ACP engine layer inside zcode-cli
 * (docs/fungu/mesin-luar-agnostik.md): sesi, controller, izin, dan
 * stream generik untuk setiap mesin luar yang bicara ACP. Semua perbedaan antar mesin dinyatakan
 * lewat `AcpEngineDescriptor` (spawn/proses, initialize, model, config, policy izin, klasifikasi
 * galat, subagent); no engine name and no provider branch may appear in this module.
 */
export type { AcpActiveTurn, AcpToolRecord } from "./acpTurn.js";
export type { AcpToolInfo } from "./toolInfo.js";
export type { AcpEngineStreamHooks, AcpStreamPort, AcpToolMapping } from "./acpStream.js";
export type { AcpAdmitOptions, AcpSessionOptions } from "./acpSession.js";
export type { AcpControllerSeams } from "./acpController.js";
export type { AcpPermissionOutcome, AcpPermissionPort } from "./acpPermission.js";
export type {
  AcpConfigSnapshot,
  AcpEffortSelectionContext,
  AcpEngineDescriptor,
  AcpErrorPayload,
  AcpModelSelectionContext,
  AcpPermissionOptionFallbacks,
  AcpPolicy,
  AcpProcessHandle,
  AcpStartProcess,
  AcpSubagentContext,
  AcpSubagentHooks,
  AcpSubagentPort,
  AcpSubscriptionQuota,
  StartAcpProcessOptions,
} from "./descriptor.js";
