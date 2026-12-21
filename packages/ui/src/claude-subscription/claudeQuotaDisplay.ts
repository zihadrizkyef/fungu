/**
 * Fungu: pilih sumber kuota Claude yang ditampilkan di popover context
 * (docs/fungu/kuota-claude-akun.md aturan 9).
 *
 * Kuota akun (`getUsage`) tetap sumber utama dan snapshot sesi (`usage.claudeQuota`) cadangan.
 * Bila keduanya ada, yang `updatedAt`-nya lebih baru menang; bila sama/tidak valid,
 * status `rejected` menang supaya indikator "habis" tidak tertutup nilai lama. Tidak ada
 * penggabungan per-field antar dua sumber.
 */
import type { ChatClaudeQuotaSnapshot } from "./ClaudeSubscriptionQuota.js";

export function selectClaudeQuotaForDisplay(
  accountQuota: ChatClaudeQuotaSnapshot | null | undefined,
  sessionQuota: ChatClaudeQuotaSnapshot | null | undefined,
): ChatClaudeQuotaSnapshot | null {
  if (!accountQuota) return sessionQuota ?? null;
  if (!sessionQuota) return accountQuota;
  const accountAt = Date.parse(accountQuota.updatedAt);
  const sessionAt = Date.parse(sessionQuota.updatedAt);
  if (Number.isNaN(accountAt) || Number.isNaN(sessionAt) || accountAt === sessionAt) {
    return sessionQuota.status === "rejected" ? sessionQuota : accountQuota;
  }
  return sessionAt > accountAt ? sessionQuota : accountQuota;
}
