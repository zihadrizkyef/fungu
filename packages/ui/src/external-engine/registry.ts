/**
 * Registry UI mesin luar: descriptor statis per mesin. Hanya data dan predicate; tidak ada status.
 * Komponen bertanya ke sini (lewat capability), bukan membandingkan providerId konkret.
 */
import { CLAUDE_CLI_PROVIDER_ID } from "@zcode/shared/claude-cli";
import { OPENCODE_PROVIDER_ID } from "@zcode/shared/opencode";
import { QWEN_CLI_PROVIDER_ID } from "@zcode/shared/qwen-cli";
import { decodeCustomModelValue } from "@/lib/zcodeCustomModelValue.js";
import type { ExternalEngineCapability, ExternalEngineUiDescriptor } from "./contract.js";

export const EXTERNAL_ENGINE_UI_DESCRIPTORS: readonly ExternalEngineUiDescriptor[] = [
  {
    providerId: CLAUDE_CLI_PROVIDER_ID,
    capabilities: new Set<ExternalEngineCapability>([
      "effort",
      "steer",
      "quota",
      "login",
      "autoTitle",
      "idleReap",
    ]),
  },
  {
    providerId: OPENCODE_PROVIDER_ID,
    capabilities: new Set<ExternalEngineCapability>(["idleReap", "autoTitle"]),
  },
  {
    // Capability persis tabel docs/fungu/qwen-cli.md §Capability (keputusan Q1): effort/quota/
    // login/steer/retry tidak; autoTitle ya (jalur `session_info_update`, berisiko — probe Q0/Q7
    // tidak mengamati update judul, fallback judul prompt pertama milik core); idleReap ya.
    providerId: QWEN_CLI_PROVIDER_ID,
    capabilities: new Set<ExternalEngineCapability>(["idleReap", "autoTitle"]),
  },
];

export function getExternalEngineDescriptor(
  providerId: string | null | undefined,
): ExternalEngineUiDescriptor | undefined {
  if (!providerId) return undefined;
  return EXTERNAL_ENGINE_UI_DESCRIPTORS.find((descriptor) => descriptor.providerId === providerId);
}

/** `true` for providers run by an external engine (Claude CLI, opencode). */
export function isExternalEngineProvider(providerId: string | null | undefined): boolean {
  return getExternalEngineDescriptor(providerId) !== undefined;
}

/** `false` for providers that are not external engines. */
export function externalEngineHas(
  providerId: string | null | undefined,
  capability: ExternalEngineCapability,
): boolean {
  return getExternalEngineDescriptor(providerId)?.capabilities.has(capability) ?? false;
}

export function isExternalEngineModelValue(value: string): boolean {
  return isExternalEngineProvider(decodeCustomModelValue(value)?.providerId);
}
