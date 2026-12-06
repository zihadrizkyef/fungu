/**
 * Fungu「Draf prompt」的附件序列化（docs/fungu/draft-prompt.md § Penyimpanan）。
 *
 * 草稿存在 localStorage，不能放 File/base64。这里只保存「路径引用」：已经有 localPath 的附件
 * 直接记录；仍在内存里的 File（粘贴图片、白板导出、Web picker）先经平台落成宿主临时文件再记录。
 * 平台不支持落盘（Web/手机远控）或读取失败时返回 null，由调用方拒绝保存并保留 composer 内容。
 */
import type { IPlatformService } from "@zcode/shared";
import {
  createChatComposerPathAttachment,
  type ChatComposerAttachment,
} from "@/lib/chatAttachments.js";

export interface PromptDraftAttachment {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  localPath: string;
  sourceKind?: "clipboard-text" | "topic-history";
  messageCount?: number;
  lineCount?: number;
  charCount?: number;
}

export function isPromptDraftAttachment(value: unknown): value is PromptDraftAttachment {
  if (!value || typeof value !== "object") return false;
  const attachment = value as Record<string, unknown>;
  return (
    typeof attachment.filename === "string" &&
    typeof attachment.mimeType === "string" &&
    typeof attachment.sizeBytes === "number" &&
    Number.isFinite(attachment.sizeBytes) &&
    typeof attachment.localPath === "string" &&
    attachment.localPath.trim().length > 0 &&
    (attachment.sourceKind === undefined ||
      attachment.sourceKind === "clipboard-text" ||
      attachment.sourceKind === "topic-history") &&
    (attachment.messageCount === undefined || typeof attachment.messageCount === "number") &&
    (attachment.lineCount === undefined || typeof attachment.lineCount === "number") &&
    (attachment.charCount === undefined || typeof attachment.charCount === "number")
  );
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("读取附件失败"));
        return;
      }
      const commaIndex = reader.result.indexOf(",");
      resolve(commaIndex >= 0 ? reader.result.slice(commaIndex + 1) : "");
    };
    reader.onerror = () => reject(reader.error ?? new Error("读取附件失败"));
    reader.readAsDataURL(file);
  });
}

type ChipMetadata = Pick<
  PromptDraftAttachment,
  "sourceKind" | "messageCount" | "lineCount" | "charCount"
>;

function copyChipMetadata(attachment: ChipMetadata): ChipMetadata {
  return {
    ...(attachment.sourceKind ? { sourceKind: attachment.sourceKind } : {}),
    ...(attachment.messageCount !== undefined ? { messageCount: attachment.messageCount } : {}),
    ...(attachment.lineCount !== undefined ? { lineCount: attachment.lineCount } : {}),
    ...(attachment.charCount !== undefined ? { charCount: attachment.charCount } : {}),
  };
}

/**
 * 把当前 composer 附件转换成可持久化草稿附件。
 * 返回 null 表示至少一个附件既没有路径也无法落盘；此时调用方必须整体放弃保存，
 * 不能只保存一部分，否则用户会以为附件已经在草稿里。
 */
export async function capturePromptDraftAttachments(
  attachments: readonly ChatComposerAttachment[],
  platform: IPlatformService,
): Promise<PromptDraftAttachment[] | null> {
  const captured: PromptDraftAttachment[] = [];
  for (const attachment of attachments) {
    let localPath = attachment.localPath;
    let filename = attachment.filename;
    let mimeType = attachment.mimeType;
    let sizeBytes = attachment.sizeBytes;
    if (!localPath) {
      const createTempPasteAttachment = platform.createTempPasteAttachment;
      if (!createTempPasteAttachment || !attachment.file) return null;
      try {
        const dataBase64 = await readFileAsBase64(attachment.file);
        if (!dataBase64) return null;
        const result = await createTempPasteAttachment({
          dataBase64,
          mimeType,
          ...(attachment.file.name ? { filename: attachment.file.name } : {}),
        });
        if (!result.localPath.trim()) return null;
        localPath = result.localPath;
        // 展示名保持用户看到的文件名；只有落盘结果补全了缺失项时才采用。
        filename = attachment.filename || result.filename;
        mimeType = result.mimeType;
        sizeBytes = result.sizeBytes;
      } catch {
        return null;
      }
    }
    captured.push({
      filename,
      mimeType,
      sizeBytes,
      localPath,
      ...copyChipMetadata(attachment),
    });
  }
  return captured;
}

/** 草稿附件恢复成 composer 附件：只有路径，不带 File；发送时按 localPath 引用上传。 */
export function composerAttachmentsFromDraft(
  attachments: readonly PromptDraftAttachment[],
): ChatComposerAttachment[] {
  return attachments.map((attachment) => {
    const base = createChatComposerPathAttachment(attachment.localPath);
    return {
      ...base,
      filename: attachment.filename || base.filename,
      mimeType: attachment.mimeType || base.mimeType,
      sizeBytes: attachment.sizeBytes,
      ...copyChipMetadata(attachment),
    };
  });
}
