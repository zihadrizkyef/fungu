/**
 * Fakta kuota langganan Claude per giliran (docs/fungu/claude-quota-continue.md).
 *
 * CLI mengirim `rate_limit_event` di tengah stream; event itu tidak mengubah giliran, tetapi
 * membawa jendela 5 jam/mingguan dengan `utilization` dan `resetsAt`. Pembacaan bentuk event
 * memakai `readClaudeQuota` milik fitur meter (docs/fungu/kuota-claude.md); di sini hanya
 * dipilih jendela yang paling menahan giliran dan disimpan untuk satu giliran.
 */
import {
  readClaudeQuota,
  readClaudeQuotaEvent,
  type ClaudeChatErrorContext,
  type ClaudeQuotaInfo,
} from "@zcode/shared/claude-cli";

export class ClaudeQuotaTracker {
  private last: ClaudeQuotaInfo | null = null;

  /** Dibuat ulang setiap giliran baru; fakta kuota tidak boleh terbawa antar giliran. */
  reset(): void {
    this.last = null;
  }

  /** Baca satu baris `rate_limit_event`; baris lain diabaikan. */
  observe(raw: Record<string, unknown>, now = Date.now()): void {
    const snapshot = readClaudeQuota(raw, new Date(now).toISOString());
    if (snapshot) {
      const windows = [
        ...(snapshot.fiveHour ? [{ limit: "five_hour" as const, ...snapshot.fiveHour }] : []),
        ...(snapshot.sevenDay ? [{ limit: "weekly" as const, ...snapshot.sevenDay }] : []),
      ];
      // Jendela dengan pemakaian tertinggi adalah yang paling mungkin menahan giliran.
      const used = windows.sort((left, right) => right.usedPercent - left.usedPercent)[0];
      const resetAt = used?.resetAt === null || used?.resetAt === undefined
        ? null
        : Date.parse(used.resetAt);
      this.last = {
        resetAt: resetAt !== null && Number.isFinite(resetAt) ? resetAt : null,
        limit: used?.limit ?? "unknown",
        status:
          snapshot.status === "rejected"
            ? "rejected"
            : snapshot.status === "allowed_warning"
              ? "allowed_warning"
              : "allowed",
      };
      return;
    }
    // Cadangan untuk versi CLI yang mengirim reset di akar `rate_limit_info`.
    const flat = readClaudeQuotaEvent(raw, now);
    if (flat) this.last = flat;
  }

  /** Konteks untuk `classifyClaudeChatError` saat giliran berakhir dengan error. */
  errorContext(): ClaudeChatErrorContext {
    return {
      quotaResetAt: this.last?.resetAt ?? null,
      quotaLimit: this.last?.limit ?? null,
      quotaRejected: this.last?.status === "rejected",
    };
  }
}
