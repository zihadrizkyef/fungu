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
    capabilities: new Set<ExternalEngineCapability>(["effort", "idleReap", "autoTitle"]),
  },
  {
    // Capability persis tabel docs/fungu/qwen-cli.md §Capability (Q1, diperbarui Q15/Q16
    // 2026-12-18): effort ya (`reasoning_effort` configOptions via set_config_option);
    // quotaReactive ya (kuota hanya dari galat prompt `data.subscriptionQuota` saat kredit
    // habis — panel popover tanpa persen). BUKAN `quota`: capability itu berarti kuota akun
    // proaktif + lanjut-otomatis milik Claude (`usesClaudeSubscriptionQuota` menyalakan
    // polling claudeCliService dan akan salah jalan untuk Qwen). login/steer/retry tidak;
    // autoTitle ya (jalur `session_info_update`, berisiko — probe Q0/Q7 tidak mengamati
    // update judul, fallback judul prompt pertama milik core); idleReap ya.
    providerId: QWEN_CLI_PROVIDER_ID,
    capabilities: new Set<ExternalEngineCapability>([
      "effort",
      "quotaReactive",
      "idleReap",
      "autoTitle",
    ]),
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
