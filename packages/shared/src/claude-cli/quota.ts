/**
 * Claude subscription quota helpers (docs/fungu/claude-quota-continue.md).
 *
 * Fungu tidak menebak waktu reset: CLI mengirim `rate_limit_event` dengan
 * `rate_limit_info.resetsAt`, dan teks `result` yang gagal biasanya memuat
 * `usage limit reached|<epoch>`. Keduanya dibaca di sini supaya renderer bisa menjadwalkan
 * giliran lanjutan tanpa perubahan protokol.
 */
import type { ClaudeQuotaInfo, ClaudeQuotaLimit } from "./contract.js";

/** Error code shown on the chat error card for an exhausted Claude subscription limit. */
export const CLAUDE_QUOTA_EXHAUSTED_ERROR_CODE = "fungu.claude.quotaExhausted";

/** Reset yang sudah lewat masih masuk akal (jam antar proses sedikit bergeser). */
const QUOTA_RESET_PAST_TOLERANCE_MS = 60_000;
/** Batas atas kewajaran: batas mingguan + margin; di luar itu dianggap tidak dikenal. */
const QUOTA_RESET_MAX_AHEAD_MS = 8 * 24 * 60 * 60_000;

/** Epoch detik yang masuk akal (2001–2096); nilai lain dianggap bukan waktu reset. */
const EPOCH_SECONDS_MIN = 1_000_000_000;
const EPOCH_SECONDS_MAX = 4_000_000_000;

const QUOTA_LIMIT_TEXT_PATTERN =
  /usage limit|limit reached|limit exceeded|5[-_ ]hour|five[-_ ]hour|weekly limit|seven[-_ ]day|opus limit|out of (?:extra )?usage|quota (?:exceeded|reached)/i;

type Obj = Record<string, unknown>;

const asRecord = (value: unknown): Obj | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Obj) : null;

const asNumber = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

/** Apakah teks error menandakan batas langganan Claude (bukan rate limit API biasa). */
export function isClaudeQuotaLimitText(text: string): boolean {
  return QUOTA_LIMIT_TEXT_PATTERN.test(text);
}

/** Jenis batas dari teks atau `rateLimitType` milik CLI. */
export function claudeQuotaWindowFromText(text: string): ClaudeQuotaLimit {
  if (/opus/i.test(text)) return "opus";
  if (/five[-_ ]hour|5[-_ ]hour/i.test(text)) return "five_hour";
  if (/seven[-_ ]day|weekly/i.test(text)) return "weekly";
  return "unknown";
}

function isPlausibleResetAt(resetAt: number | null, now: number): resetAt is number {
  return (
    resetAt !== null &&
    Number.isFinite(resetAt) &&
    resetAt >= now - QUOTA_RESET_PAST_TOLERANCE_MS &&
    resetAt <= now + QUOTA_RESET_MAX_AHEAD_MS
  );
}

/** Detik/detik-fraksional/ms → epoch ms, atau null bila bukan angka waktu yang wajar. */
function normalizeEpochMs(value: number): number | null {
  if (!Number.isFinite(value)) return null;
  if (value >= EPOCH_SECONDS_MIN && value <= EPOCH_SECONDS_MAX) return value * 1000;
  if (value >= EPOCH_SECONDS_MIN * 1000 && value <= EPOCH_SECONDS_MAX * 1000) return value;
  return null;
}

/** `usage limit reached|1759600000` dan varian ber-`resets_at`. */
function epochFromToken(text: string): number | null {
  const matches = [...text.matchAll(/\|(\d{10,13})\b/gu)];
  const last = matches.at(-1)?.[1];
  return last ? normalizeEpochMs(Number(last)) : null;
}

/** ISO-8601 dengan zona waktu eksplisit (yang ditulis classifier Fungu). */
function isoFromText(text: string): number | null {
  const match = text.match(
    /\b(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2}))\b/u,
  );
  if (!match?.[1]) return null;
  const parsed = Date.parse(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

/** `resets_at=1759600000` / `reset at 1759600000`. */
function epochFromResetKey(text: string): number | null {
  const match = text.match(/resets?[_ ]?at\W{0,4}(\d{10,13})\b/iu);
  return match?.[1] ? normalizeEpochMs(Number(match[1])) : null;
}

/** `resets in 2h 10m` / `try again in 45 minutes`. */
function durationFromText(text: string, now: number): number | null {
  const match = text.match(
    /(?:resets?|try again)\s+in\s+(?:(\d+)\s*(?:h|hours?|hrs?))?\s*(?:(\d+)\s*(?:m|mins?|minutes?))?/iu,
  );
  if (!match) return null;
  const hours = match[1] ? Number(match[1]) : 0;
  const minutes = match[2] ? Number(match[2]) : 0;
  if (hours === 0 && minutes === 0) return null;
  return now + hours * 60 * 60_000 + minutes * 60_000;
}

/** `resets at 3pm` / `resets at 15:30` (waktu lokal; ambil kemunculan berikutnya). */
function clockFromText(text: string, now: number): number | null {
  const match = text.match(/resets?\s+at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/iu);
  if (!match?.[1]) return null;
  let hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  const meridiem = match[3]?.toLowerCase();
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  const candidate = new Date(now);
  candidate.setHours(hour, minute, 0, 0);
  const resetAt = candidate.getTime();
  return resetAt <= now - QUOTA_RESET_PAST_TOLERANCE_MS ? resetAt + 24 * 60 * 60_000 : resetAt;
}

/**
 * Waktu reset dari teks error, di luar jendela wajar dianggap tidak dikenal
 * (renderer lalu memakai polling 5 menit).
 */
export function parseClaudeQuotaReset(text: string, now = Date.now()): number | null {
  const candidates = [
    epochFromToken(text),
    isoFromText(text),
    epochFromResetKey(text),
    durationFromText(text, now),
    clockFromText(text, now),
  ];
  for (const candidate of candidates) {
    if (isPlausibleResetAt(candidate, now)) return candidate;
  }
  return null;
}

/**
 * Baca `rate_limit_event` milik CLI. Hanya dipakai sebagai fakta tambahan: `rejected`
 * berarti limit sedang menahan giliran, `allowed_warning` hanya peringatan mendekati limit.
 */
export function readClaudeQuotaEvent(
  raw: Record<string, unknown>,
  now = Date.now(),
): ClaudeQuotaInfo | null {
  const info = asRecord(raw.rate_limit_info) ?? asRecord(raw.rateLimitInfo);
  if (!info) return null;
  const resets = asNumber(info.resetsAt) ?? asNumber(info.resets_at);
  const resetAt = resets === undefined ? null : normalizeEpochMs(resets);
  const rawStatus = typeof info.status === "string" ? info.status.trim().toLowerCase() : "";
  const status =
    rawStatus === "allowed" || rawStatus === "allowed_warning" || rawStatus === "rejected"
      ? rawStatus
      : "unknown";
  const limitType = info.rateLimitType ?? info.rate_limit_type;
  return {
    resetAt: isPlausibleResetAt(resetAt, now) ? resetAt : null,
    limit: claudeQuotaWindowFromText(typeof limitType === "string" ? limitType : ""),
    status,
  };
}
