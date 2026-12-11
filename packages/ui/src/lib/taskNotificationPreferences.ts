import { getMediaPreviewFormat } from "@zcode/shared";

import {
  DEFAULT_NOTIFICATION_SOUND_ID,
  isBuiltinNotificationSoundId,
} from "@/lib/notificationSoundCatalog.js";

const TASK_NOTIFICATION_ENABLED_STORAGE_KEY = "zcode-notification-enabled";
const TASK_NOTIFICATION_SOUND_ENABLED_STORAGE_KEY = "zcode-notification-sound-enabled";
const TASK_NOTIFICATION_SOUND_ID_STORAGE_KEY = "zcode-notification-sound-id";
const TASK_NOTIFICATION_CUSTOM_SOUND_NAME_STORAGE_KEY = "zcode-notification-sound-custom-name";

/** Batas ukuran file bunyi sendiri; menjaga IndexedDB tetap wajar dan pemutaran cepat. */
export const MAX_CUSTOM_NOTIFICATION_SOUND_BYTES = 5 * 1024 * 1024;

function readStoredBoolean(key: string, defaultValue: boolean): boolean {
  try {
    const value = localStorage.getItem(key);
    if (value == null) {
      return defaultValue;
    }

    return value !== "false";
  } catch {
    return defaultValue;
  }
}

function persistStoredBoolean(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // localStorage 不可用时静默忽略，保持 UI 主流程可继续工作。
  }
}

export function isTaskNotificationEnabled(): boolean {
  return readStoredBoolean(TASK_NOTIFICATION_ENABLED_STORAGE_KEY, true);
}

export function isTaskNotificationSoundPreferenceEnabled(): boolean {
  return readStoredBoolean(TASK_NOTIFICATION_SOUND_ENABLED_STORAGE_KEY, true);
}

export function isTaskNotificationSoundEnabled(): boolean {
  // 通知声音是任务通知的子能力，之前只有一个总开关时，
  // UI 无法表达“保留桌面通知但关闭提示音”，运行时也不知道声音必须依附通知存在。
  // 这里把声音偏好拆出来，但读取最终生效值时仍强制叠加通知总开关，
  // 保证设置页禁用态和实际播放行为一致，不会出现“通知关了却还能响”的错位。
  // jam tenang 也在这里叠加：bunyi dibungkam, tetapi sakelar di Pengaturan tidak ikut berubah.
  return (
    isTaskNotificationEnabled() &&
    isTaskNotificationSoundPreferenceEnabled() &&
    !isTaskNotificationQuietNow()
  );
}

// ---- Jam tenang (docs/fungu/notifikasi-pengaturan.md) ----
// Jam tenang hanya membungkam notifikasi sistem dan bunyi. Kartu izin/pertanyaan di dalam app
// tetap tampil. Notifikasi yang terjadi di jam tenang dilewati, tidak ditunda.

export interface TaskNotificationQuietHours {
  enabled: boolean;
  /** Format "HH:mm" (24 jam, waktu perangkat). */
  start: string;
  /** Format "HH:mm" (24 jam, waktu perangkat). */
  end: string;
}

export const DEFAULT_QUIET_HOURS_START = "22:00";
export const DEFAULT_QUIET_HOURS_END = "07:00";

const TASK_NOTIFICATION_QUIET_HOURS_ENABLED_STORAGE_KEY = "zcode-notification-quiet-hours-enabled";
const TASK_NOTIFICATION_QUIET_HOURS_START_STORAGE_KEY = "zcode-notification-quiet-hours-start";
const TASK_NOTIFICATION_QUIET_HOURS_END_STORAGE_KEY = "zcode-notification-quiet-hours-end";

const QUIET_HOURS_TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidQuietHoursTime(value: string): boolean {
  return QUIET_HOURS_TIME_PATTERN.test(value);
}

function quietHoursTimeToMinutes(value: string): number | null {
  const match = QUIET_HOURS_TIME_PATTERN.exec(value);
  if (!match) {
    return null;
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Apakah `now` berada di dalam jam tenang [start, end).
 * Jika end < start, jendela melewati tengah malam (mis. 22:00–07:00).
 * Jika start == end atau format tidak valid, jam tenang dianggap tidak aktif.
 */
export function isWithinQuietHours(start: string, end: string, now: Date): boolean {
  const from = quietHoursTimeToMinutes(start);
  const to = quietHoursTimeToMinutes(end);
  if (from == null || to == null || from === to) {
    return false;
  }
  const current = now.getHours() * 60 + now.getMinutes();
  return from < to ? current >= from && current < to : current >= from || current < to;
}

export function getTaskNotificationQuietHours(): TaskNotificationQuietHours {
  const start = readStoredString(TASK_NOTIFICATION_QUIET_HOURS_START_STORAGE_KEY)?.trim() ?? "";
  const end = readStoredString(TASK_NOTIFICATION_QUIET_HOURS_END_STORAGE_KEY)?.trim() ?? "";
  return {
    enabled: readStoredBoolean(TASK_NOTIFICATION_QUIET_HOURS_ENABLED_STORAGE_KEY, false),
    start: isValidQuietHoursTime(start) ? start : DEFAULT_QUIET_HOURS_START,
    end: isValidQuietHoursTime(end) ? end : DEFAULT_QUIET_HOURS_END,
  };
}

/** Hanya nilai yang valid yang disimpan; draft jam yang belum lengkap tetap di UI. */
export function persistTaskNotificationQuietHours(hours: TaskNotificationQuietHours): void {
  persistStoredBoolean(TASK_NOTIFICATION_QUIET_HOURS_ENABLED_STORAGE_KEY, hours.enabled);
  if (isValidQuietHoursTime(hours.start)) {
    persistStoredString(TASK_NOTIFICATION_QUIET_HOURS_START_STORAGE_KEY, hours.start);
  }
  if (isValidQuietHoursTime(hours.end)) {
    persistStoredString(TASK_NOTIFICATION_QUIET_HOURS_END_STORAGE_KEY, hours.end);
  }
}

/** Gerbang tunggal jam tenang untuk notifikasi sistem dan bunyi. */
export function isTaskNotificationQuietNow(now: Date = new Date()): boolean {
  const hours = getTaskNotificationQuietHours();
  return hours.enabled && isWithinQuietHours(hours.start, hours.end, now);
}

export function persistTaskNotificationEnabled(enabled: boolean): void {
  persistStoredBoolean(TASK_NOTIFICATION_ENABLED_STORAGE_KEY, enabled);
}

export function persistTaskNotificationSoundEnabled(enabled: boolean): void {
  persistStoredBoolean(TASK_NOTIFICATION_SOUND_ENABLED_STORAGE_KEY, enabled);
}

function readStoredString(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function persistStoredString(key: string, value: string | null): void {
  try {
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch {
    // localStorage 不可用时静默忽略；pemutaran tetap memakai nilai default.
  }
}

/**
 * Id bunyi terpilih. Nilai yang tidak dikenal (mis. data lama/rusak) dikembalikan ke
 * bunyi bawaan supaya notifikasi tidak pernah diam karena preferensi yang salah.
 * Id `custom` tetap dikembalikan walau blob-nya hilang; pemutar yang memutuskan fallback.
 */
export function getTaskNotificationSoundId(): string {
  const stored = readStoredString(TASK_NOTIFICATION_SOUND_ID_STORAGE_KEY)?.trim() ?? "";
  if (stored === "custom" || isBuiltinNotificationSoundId(stored)) {
    return stored;
  }
  return DEFAULT_NOTIFICATION_SOUND_ID;
}

export function persistTaskNotificationSoundId(id: string): void {
  persistStoredString(TASK_NOTIFICATION_SOUND_ID_STORAGE_KEY, id);
}

export function getCustomNotificationSoundFileName(): string | null {
  const stored = readStoredString(TASK_NOTIFICATION_CUSTOM_SOUND_NAME_STORAGE_KEY)?.trim();
  return stored ? stored : null;
}

export function persistCustomNotificationSoundFileName(fileName: string | null): void {
  persistStoredString(TASK_NOTIFICATION_CUSTOM_SOUND_NAME_STORAGE_KEY, fileName);
}

/**
 * Bunyi sendiri hanya menerima berkas audio yang juga didukung preview media.
 * Ekstensi diprioritaskan, lalu MIME sebagai cadangan untuk berkas tanpa ekstensi.
 */
export function isSupportedNotificationSoundFile(file: File): boolean {
  const byExtension = getMediaPreviewFormat(file.name);
  if (byExtension) {
    return byExtension.kind === "audio";
  }
  return file.type.startsWith("audio/");
}
