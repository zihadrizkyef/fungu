import {
  CUSTOM_NOTIFICATION_SOUND_ID,
  DEFAULT_NOTIFICATION_SOUND_ID,
  builtinNotificationSoundUrl,
} from "@/lib/notificationSoundCatalog.js";
import { loadCustomNotificationSoundBlob } from "@/lib/notificationSoundStore.js";
import {
  getTaskNotificationSoundId,
  isTaskNotificationSoundEnabled,
} from "@/lib/taskNotificationPreferences.js";

const audioByUrl = new Map<string, HTMLAudioElement>();

let customSoundUrl: string | null = null;
let customSoundLoad: Promise<string | null> | null = null;

function getAudio(url: string): HTMLAudioElement | null {
  if (typeof Audio === "undefined") {
    return null;
  }

  const cached = audioByUrl.get(url);
  if (cached) {
    return cached;
  }

  const audio = new Audio(url);
  audio.preload = "auto";
  audioByUrl.set(url, audio);
  return audio;
}

async function resolveCustomSoundUrl(): Promise<string | null> {
  if (customSoundUrl) {
    return customSoundUrl;
  }

  if (!customSoundLoad) {
    customSoundLoad = (async () => {
      const blob = await loadCustomNotificationSoundBlob();
      if (!blob) {
        return null;
      }
      // Object URL dipertahankan sampai blob diganti; revoke dilakukan di
      // resetCustomNotificationSoundCache agar Audio yang masih memutar tidak rusak.
      customSoundUrl = URL.createObjectURL(blob);
      return customSoundUrl;
    })().finally(() => {
      customSoundLoad = null;
    });
  }

  return customSoundLoad;
}

/** Dipanggil setelah blob bunyi sendiri diganti/dihapus supaya object URL lama tidak dipakai. */
export function resetCustomNotificationSoundCache(): void {
  if (customSoundUrl) {
    const staleAudio = audioByUrl.get(customSoundUrl);
    if (staleAudio) {
      staleAudio.pause();
      audioByUrl.delete(customSoundUrl);
    }
    URL.revokeObjectURL(customSoundUrl);
  }
  customSoundUrl = null;
  customSoundLoad = null;
}

async function resolveSoundUrl(soundId: string): Promise<string> {
  if (soundId === CUSTOM_NOTIFICATION_SOUND_ID) {
    const customUrl = await resolveCustomSoundUrl();
    if (customUrl) {
      return customUrl;
    }
    // Blob hilang/rusak (profil dibersihkan) bukan alasan membuat notifikasi senyap;
    // bunyi bawaan tetap terdengar dan preferensi tidak diubah diam-diam.
  }

  return (
    builtinNotificationSoundUrl(soundId) ??
    builtinNotificationSoundUrl(DEFAULT_NOTIFICATION_SOUND_ID) ??
    ""
  );
}

async function playResolvedSound(soundId: string): Promise<void> {
  const url = await resolveSoundUrl(soundId);
  if (!url) {
    return;
  }

  const audio = getAudio(url);
  if (!audio) {
    return;
  }

  try {
    // 同一个 Audio 实例在后台通知里反复复用时，若不先回到起点，
    // 新一轮通知经常会因为还停留在上次播放结束态而直接静默。
    // 这里显式重置播放位置，并吞掉自动播放限制异常，避免音效失败反过来影响通知主链路。
    audio.pause();
    audio.currentTime = 0;
    await audio.play();
  } catch {
    // 音效属于增强体验，播放失败时不打断通知主流程。
  }
}

export async function playTaskNotificationSound(): Promise<void> {
  // Desktop/Web 都会在“通知已展示”后异步触发音效播放；
  // 如果这里不再检查声音子开关，设置页里关闭提示音后运行时仍会继续响，
  // 看起来就像设置没生效。把最终判定收口到播放器入口，能保证所有调用方行为一致。
  if (!isTaskNotificationSoundEnabled()) {
    return;
  }

  await playResolvedSound(getTaskNotificationSoundId());
}

/**
 * Putar percobaan dari Pengaturan. Sengaja tidak membaca sakelar bunyi:
 * user yang menekan tombol ini sedang meminta mendengar bunyi terpilih.
 */
export async function previewTaskNotificationSound(soundId: string): Promise<void> {
  await playResolvedSound(soundId);
}

const MAX_ANNOUNCED_INTERACTION_SOUNDS = 200;
// 同一张交互卡片会被两条链路先后看到：当前对话的快照（立即）与 sessions-index（含后台
// 会话）。两处都可以请求提示音，用 interactionId 去重保证一张卡只响一次。
const announcedInteractionSoundIds = new Set<string>();

/** 新交互卡片出现时播放提示音；同一 interactionId 只响一次。 */
export function playTaskNotificationSoundForInteraction(interactionId: string): void {
  const id = interactionId.trim();
  if (!id || announcedInteractionSoundIds.has(id)) {
    return;
  }
  announcedInteractionSoundIds.add(id);
  if (announcedInteractionSoundIds.size > MAX_ANNOUNCED_INTERACTION_SOUNDS) {
    const oldest = announcedInteractionSoundIds.values().next().value;
    if (oldest !== undefined) {
      announcedInteractionSoundIds.delete(oldest);
    }
  }
  void playTaskNotificationSound();
}
