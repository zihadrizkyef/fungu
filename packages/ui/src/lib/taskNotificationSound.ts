import taskNotificationPopUrl from "@/assets/notification-sounds/task-notification-pop.mp3";
import { isTaskNotificationSoundEnabled } from "@/lib/taskNotificationPreferences.js";

let taskNotificationAudio: HTMLAudioElement | null = null;

function getTaskNotificationAudio(): HTMLAudioElement | null {
  if (typeof Audio === "undefined") {
    return null;
  }

  if (!taskNotificationAudio) {
    taskNotificationAudio = new Audio(taskNotificationPopUrl);
    taskNotificationAudio.preload = "auto";
  }

  return taskNotificationAudio;
}

export async function playTaskNotificationSound(): Promise<void> {
  // Desktop/Web 都会在“通知已展示”后异步触发音效播放；
  // 如果这里不再检查声音子开关，设置页里关闭提示音后运行时仍会继续响，
  // 看起来就像设置没生效。把最终判定收口到播放器入口，能保证所有调用方行为一致。
  if (!isTaskNotificationSoundEnabled()) {
    return;
  }

  const audio = getTaskNotificationAudio();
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
