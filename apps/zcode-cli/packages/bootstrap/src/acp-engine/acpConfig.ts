/** Penerapan pilihan composer ke sesi ACP sebelum prompt; state config tetap milik sesi. */
import { readAcpThoughtLevel } from "@zcode/shared/acp";
import type { AcpConfigSnapshot, AcpEngineDescriptor, AcpProcessHandle } from "./descriptor.js";

export interface AcpConfigTarget {
  client: AcpProcessHandle["client"];
  sessionId: string;
  agentMode: string;
  /** Snapshot terkini milik sesi; dibaca dan ditulis lewat accessor. */
  config: AcpConfigSnapshot;
  applyResult(result: Record<string, unknown>): void;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

/** Opsi effort setelah sebuah respons engine; respons tanpa `configOptions` tidak mengubahnya. */
export function nextThoughtLevel(
  result: Record<string, unknown>,
  previous: AcpConfigSnapshot,
): AcpConfigSnapshot["thoughtLevel"] {
  return Array.isArray(result.configOptions) && result.configOptions.length > 0
    ? readAcpThoughtLevel(result.configOptions)
    : previous.thoughtLevel;
}

/**
 * Applies the composer's model (through the descriptor), the session's agent mode, and the
 * composer's effort (only when the active model reports a `thought_level` option). The mode
 * switch is generic ACP behavior (`session/set_config_option` `configId:"mode"`); the
 * agent-mode vocabulary comes from the policy mapping. Returns the effective model id.
 */
export async function applyAcpConfig(
  descriptor: AcpEngineDescriptor,
  target: AcpConfigTarget,
  modelId: string | undefined,
  effort: string | undefined,
): Promise<string | null> {
  const { client, sessionId } = target;
  const effective = await descriptor.selectModel({
    client,
    sessionId,
    requestedModelId: modelId,
    config: target.config,
    applyResult: (result) => target.applyResult(result),
  });
  if (effective !== null && target.config.currentModelId !== effective) {
    target.config = { ...target.config, currentModelId: effective };
  }
  const mode = target.agentMode;
  if (target.config.currentModeId !== null && mode !== target.config.currentModeId) {
    const response = asRecord(
      await client.request("session/set_config_option", {
        sessionId,
        configId: "mode",
        value: mode,
      }),
    );
    target.applyResult(response);
    if (target.config.currentModeId !== mode) {
      target.config = { ...target.config, currentModeId: mode };
    }
  }
  // Effort setelah model: engine tertentu menyetel ulang thinking strength saat model
  // diganti (qwen-code `synchronizeSubscriptionThinkingStrength`), jadi nilai model yang
  // menang harus sudah aktif sebelum effort diterapkan.
  // Level yang tidak ditawarkan model aktif (mis. pilihan lama setelah ganti model) dilewati:
  // turn tidak boleh gagal hanya karena effort.
  const option = target.config.thoughtLevel;
  if (effort && option && effort !== option.currentValue && option.levels.includes(effort)) {
    const response = asRecord(
      await client.request("session/set_config_option", {
        sessionId,
        configId: option.configId,
        value: effort,
      }),
    );
    target.applyResult(response);
  }
  return effective;
}
