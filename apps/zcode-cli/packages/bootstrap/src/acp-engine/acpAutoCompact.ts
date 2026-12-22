/**
 * Batas auto-compact user untuk mesin ACP (docs/fungu/batas-auto-compact.md): pemakaian konteks
 * dibaca dari `usage_update`, dan `compactCommand` engine dikirim sebelum prompt berikutnya.
 */
import type { Logger } from "@zcode/contracts";
import { acpPromptBlocks } from "@zcode/shared/acp";
import type { AcpProcessHandle } from "./descriptor.js";

export class AcpAutoCompact {
  /** Token konteks terpakai menurut `usage_update` terakhir; `null` = belum diketahui. */
  private used: number | null = null;
  /** `true` selama `compactCommand` berjalan; update engine saat itu tidak masuk transkrip. */
  running = false;

  constructor(
    private readonly options: {
      limit: (() => number | undefined) | undefined;
      command: string;
      label: string;
      logInfo: Record<string, unknown>;
      logger?: Logger;
    },
  ) {}

  observe(update: Record<string, unknown>): void {
    if (update.sessionUpdate === "usage_update" && typeof update.used === "number") {
      this.used = update.used;
    }
  }

  /**
   * Gagal memadatkan tidak boleh menghalangi prompt; proses yang mati tetap dilempar supaya
   * ditangani `onExit` seperti biasa.
   */
  async compactIfOverLimit(proc: AcpProcessHandle, sessionId: string): Promise<void> {
    const { command, label, logInfo, logger } = this.options;
    const limit = this.options.limit?.();
    if (!limit || this.used === null || this.used < limit) return;
    logger?.info(`${label} auto-compact`, { ...logInfo, usedTokens: this.used, limit });
    // Dikosongkan dulu: hanya `usage_update` baru yang boleh memicu pemadatan berikutnya.
    this.used = null;
    this.running = true;
    try {
      await proc.client.request("session/prompt", {
        sessionId,
        prompt: acpPromptBlocks(command, []),
      });
    } catch (error) {
      if (!proc.alive) throw error;
      logger?.warn(`${label} auto-compact failed`, {
        ...logInfo,
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      this.running = false;
    }
  }
}
