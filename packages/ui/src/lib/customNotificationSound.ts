import {
  CUSTOM_NOTIFICATION_SOUND_ID,
  DEFAULT_NOTIFICATION_SOUND_ID,
} from "@/lib/notificationSoundCatalog.js";
import {
  deleteCustomNotificationSoundBlob,
  saveCustomNotificationSoundBlob,
} from "@/lib/notificationSoundStore.js";
import { resetCustomNotificationSoundCache } from "@/lib/taskNotificationSound.js";
import {
  MAX_CUSTOM_NOTIFICATION_SOUND_BYTES,
  isSupportedNotificationSoundFile,
  persistCustomNotificationSoundFileName,
  persistTaskNotificationSoundId,
} from "@/lib/taskNotificationPreferences.js";

export type CustomNotificationSoundFailure = "unsupported" | "too-large" | "save-failed";

export type CustomNotificationSoundResult =
  | { ok: true; fileName: string }
  | { ok: false; reason: CustomNotificationSoundFailure };

/**
 * Simpan berkas audio user sebagai bunyi notifikasi.
 *
 * Validasi dilakukan sebelum menyentuh IndexedDB supaya berkas yang ditolak tidak
 * mengubah pilihan lama. Blob disimpan dulu, baru preferensi diubah; bila penyimpanan
 * gagal, preferensi tetap menunjuk bunyi sebelumnya.
 */
export async function setCustomNotificationSound(
  file: File,
): Promise<CustomNotificationSoundResult> {
  if (!isSupportedNotificationSoundFile(file)) {
    return { ok: false, reason: "unsupported" };
  }
  if (file.size > MAX_CUSTOM_NOTIFICATION_SOUND_BYTES) {
    return { ok: false, reason: "too-large" };
  }

  try {
    await saveCustomNotificationSoundBlob(file);
  } catch {
    return { ok: false, reason: "save-failed" };
  }

  resetCustomNotificationSoundCache();
  persistCustomNotificationSoundFileName(file.name);
  persistTaskNotificationSoundId(CUSTOM_NOTIFICATION_SOUND_ID);
  return { ok: true, fileName: file.name };
}

/** Hapus bunyi sendiri dan kembalikan pilihan ke bunyi bawaan. */
export async function clearCustomNotificationSound(): Promise<void> {
  await deleteCustomNotificationSoundBlob();
  resetCustomNotificationSoundCache();
  persistCustomNotificationSoundFileName(null);
  persistTaskNotificationSoundId(DEFAULT_NOTIFICATION_SOUND_ID);
}
