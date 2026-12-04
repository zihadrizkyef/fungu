/**
 * Parser keluaran `claude -p /usage` (docs/fungu/kuota-claude-akun.md).
 *
 * Murni: tanpa I/O dan tanpa state. Kunci ke label baris (`Current session`,
 * `Current week (all models)`) dan pola `N% used`; baris lain diabaikan.
 * Tidak pernah melempar: masukan yang tidak dikenali menghasilkan `null`.
 */
import type { ClaudeQuotaSnapshot, ClaudeQuotaWindow } from "./contract.js";

const SESSION_LABEL = /^\s*Current session\b/i;
const WEEK_LABEL = /^\s*Current week \(all models\)/i;
const USED_PERCENT = /(\d+(?:\.\d+)?)%\s+used/i;
const RESETS_PREFIX = /\bresets\s+(.*)$/i;
/**
 * Bagian setelah `resets`: `Dec 4, 9:20am (Asia/Jakarta)` atau `9:20am (Asia/Jakarta)`.
 * Tanggal dan tahun opsional; teks di belakang zona diabaikan.
 */
const RESET_TEXT =
  /^(?:([A-Za-z]{3,9})\s+(\d{1,2})(?:,?\s*(\d{4}))?,?\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\s*\(([^()]+)\)/i;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

interface ZoneParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** Komponen waktu-dinding `ms` di zona IANA, atau `null` bila zona tidak dikenal. */
function zoneParts(ms: number, zone: string): ZoneParts | null {
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    const values: Record<string, number> = {};
    for (const part of formatter.formatToParts(new Date(ms))) {
      if (part.type !== "literal") values[part.type] = Number(part.value);
    }
    const { year, month, day, hour, minute, second } = values;
    if ([year, month, day, hour, minute, second].some((v) => v === undefined || Number.isNaN(v))) {
      return null;
    }
    return {
      year: year!,
      month: month!,
      day: day!,
      hour: hour!,
      minute: minute!,
      second: second!,
    };
  } catch {
    return null;
  }
}

/** Offset zona (ms) pada instan `ms`: waktu-dinding dikurangi instan UTC. */
function zoneOffsetMs(ms: number, zone: string): number | null {
  const p = zoneParts(ms, zone);
  if (!p) return null;
  const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return wallAsUtc - Math.floor(ms / 1000) * 1000;
}

/**
 * Waktu-dinding di zona IANA → epoch ms. Offset dihitung dua kali agar benar
 * di sekitar transisi DST (tanpa library baru).
 */
function wallClockToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  zone: string,
): number | null {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const offset1 = zoneOffsetMs(guess, zone);
  if (offset1 === null) return null;
  let utc = guess - offset1;
  const offset2 = zoneOffsetMs(utc, zone);
  if (offset2 === null) return null;
  if (offset2 !== offset1) utc = guess - offset2;
  return utc;
}

/** Menolak tanggal yang tidak ada (mis. 31 Feb), termasuk tahun kabisat. */
function isRealDate(year: number, month: number, day: number): boolean {
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/** Teks setelah `resets` → ISO 8601, atau `null` bila tidak bisa di-parse. */
function parseResetAt(rest: string, now: Date): string | null {
  const match = RESET_TEXT.exec(rest.trim());
  if (!match) return null;
  const [, monthName, dayText, yearText, hourText, minuteText, meridiem, zone] = match;
  if (!hourText || !meridiem || !zone) return null;

  const hour12 = Number(hourText);
  const minute = minuteText ? Number(minuteText) : 0;
  if (hour12 < 1 || hour12 > 12 || minute > 59) return null;
  // 12 jam → 24 jam: 12am = 00, 12pm = 12, selain itu pm menambah 12.
  const hour = (hour12 % 12) + (meridiem.toLowerCase() === "pm" ? 12 : 0);

  const zoneName = zone.trim();
  const nowMs = now.getTime();
  const nowInZone = zoneParts(nowMs, zoneName);
  if (!nowInZone) return null;

  let resolved: number | null = null;

  if (monthName && dayText) {
    // Dengan tanggal: tahun dari teks bila ada; tanpa tahun, kejadian terdekat di masa depan.
    const month = MONTHS.indexOf(monthName.slice(0, 3).toLowerCase()) + 1;
    const day = Number(dayText);
    if (month === 0 || day < 1 || day > 31) return null;

    if (yearText) {
      const year = Number(yearText);
      if (!isRealDate(year, month, day)) return null;
      resolved = wallClockToUtc(year, month, day, hour, minute, zoneName);
    } else {
      for (const year of [nowInZone.year, nowInZone.year + 1]) {
        if (!isRealDate(year, month, day)) continue;
        const candidate = wallClockToUtc(year, month, day, hour, minute, zoneName);
        if (candidate === null || candidate < nowMs) continue;
        if (resolved === null || candidate < resolved) resolved = candidate;
      }
    }
  } else {
    // Tanpa tanggal: hari ini di zona itu, atau besok bila sudah lewat.
    resolved = wallClockToUtc(
      nowInZone.year,
      nowInZone.month,
      nowInZone.day,
      hour,
      minute,
      zoneName,
    );
    if (resolved !== null && resolved < nowMs) {
      const tomorrow = new Date(Date.UTC(nowInZone.year, nowInZone.month - 1, nowInZone.day + 1));
      resolved = wallClockToUtc(
        tomorrow.getUTCFullYear(),
        tomorrow.getUTCMonth() + 1,
        tomorrow.getUTCDate(),
        hour,
        minute,
        zoneName,
      );
    }
  }

  return resolved === null ? null : new Date(resolved).toISOString();
}

/** Satu jendela dari baris yang labelnya cocok; `null` bila baris atau persennya tidak ada. */
function readWindow(lines: string[], label: RegExp, now: Date): ClaudeQuotaWindow | null {
  const line = lines.find((candidate) => label.test(candidate));
  if (!line) return null;
  const percent = USED_PERCENT.exec(line);
  if (!percent?.[1]) return null;
  const usedPercent = Math.min(100, Math.max(0, Math.round(Number(percent[1]))));
  const resets = RESETS_PREFIX.exec(line);
  const resetAt = resets?.[1] ? parseResetAt(resets[1], now) : null;
  return { usedPercent, resetAt };
}

/**
 * Teks `/usage` → snapshot kuota. `null` bila kedua jendela tidak ditemukan.
 * Bila hanya salah satu ditemukan, jendela lain bernilai `null`.
 */
export function parseClaudeUsageText(text: string, now: Date): ClaudeQuotaSnapshot | null {
  try {
    if (typeof text !== "string" || !(now instanceof Date) || Number.isNaN(now.getTime())) {
      return null;
    }
    const lines = text.split(/\r?\n/);
    const fiveHour = readWindow(lines, SESSION_LABEL, now);
    const sevenDay = readWindow(lines, WEEK_LABEL, now);
    if (!fiveHour && !sevenDay) return null;

    // Status ditolak bila salah satu jendela sudah mencapai 100%.
    const rejected = [fiveHour, sevenDay].some(
      (window) => window !== null && window.usedPercent >= 100,
    );
    return {
      status: rejected ? "rejected" : "allowed",
      fiveHour,
      sevenDay,
      updatedAt: now.toISOString(),
    };
  } catch {
    // Penjaga terakhir: parser tidak boleh melempar ke pemanggil (aturan 4).
    return null;
  }
}
