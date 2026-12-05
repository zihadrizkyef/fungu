import bubbleUrl from "@/assets/notification-sounds/task-notification-bubble.mp3";
import bellUrl from "@/assets/notification-sounds/task-notification-bell.mp3";
import chimeUrl from "@/assets/notification-sounds/task-notification-chime.mp3";
import popUrl from "@/assets/notification-sounds/task-notification-pop.mp3";

/**
 * Daftar bunyi notifikasi bawaan.
 *
 * Id stabil dipakai sebagai nilai preferensi di localStorage; label adalah key i18n
 * supaya nama opsi ikut bahasa antarmuka. Aset dibundel lewat impor Vite supaya
 * pemutaran notifikasi tidak bergantung jaringan.
 */
export interface NotificationSoundOption {
  id: string;
  labelId: string;
  url: string;
}

export const DEFAULT_NOTIFICATION_SOUND_ID = "pop";

export const NOTIFICATION_SOUND_OPTIONS: readonly NotificationSoundOption[] = [
  { id: "pop", labelId: "settings.notificationSound.option.pop", url: popUrl },
  { id: "chime", labelId: "settings.notificationSound.option.chime", url: chimeUrl },
  { id: "bubble", labelId: "settings.notificationSound.option.bubble", url: bubbleUrl },
  { id: "bell", labelId: "settings.notificationSound.option.bell", url: bellUrl },
];

export function builtinNotificationSoundUrl(id: string): string | null {
  return NOTIFICATION_SOUND_OPTIONS.find((option) => option.id === id)?.url ?? null;
}

export function isBuiltinNotificationSoundId(id: string): boolean {
  return NOTIFICATION_SOUND_OPTIONS.some((option) => option.id === id);
}

/** Id pilihan bunyi sendiri; disimpan terpisah dari opsi bawaan. */
export const CUSTOM_NOTIFICATION_SOUND_ID = "custom";
