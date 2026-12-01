import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { getZCodeDataRootDir } from "@zcode/services/node";
import type {
  CreateTempPasteAttachmentRequest,
  CreateTempPasteAttachmentResult,
  CreateTempTextAttachmentRequest,
  CreateTempTextAttachmentResult,
} from "@zcode/shared";

const TEMP_TEXT_ATTACHMENT_DIR = "paste-attachments";
const MIME_TYPE = "text/plain" as const;
/** 粘贴截图远小于此值；上限只用来挡住异常 payload 撑爆宿主临时目录。 */
const MAX_TEMP_PASTE_ATTACHMENT_BYTES = 64 * 1024 * 1024;

const PASTE_ATTACHMENT_EXTENSIONS: Record<string, string> = {
  "image/avif": ".avif",
  "image/bmp": ".bmp",
  "image/gif": ".gif",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/svg+xml": ".svg",
  "image/webp": ".webp",
};

export async function createTempTextAttachment(
  payload: CreateTempTextAttachmentRequest,
): Promise<CreateTempTextAttachmentResult> {
  if (typeof payload.text !== "string" || payload.text.length === 0) {
    throw new Error("Temporary text attachment content is empty");
  }

  const now = new Date();
  const dateDir = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join("-");
  const rootDir = join(getZCodeDataRootDir(), "tmp", TEMP_TEXT_ATTACHMENT_DIR, dateDir);
  await mkdir(rootDir, { recursive: true });

  const filename = buildTempTextAttachmentFilename(payload.filename);
  const localPath = join(rootDir, filename);
  const content = Buffer.from(payload.text, "utf8");
  await writeFile(localPath, content, { flag: "wx" });

  return {
    filename,
    localPath,
    mimeType: MIME_TYPE,
    sizeBytes: content.byteLength,
  };
}

function buildTempTextAttachmentFilename(filename: string | undefined): string {
  const rawBase = filename?.trim() || "pasted-text.txt";
  const normalized = rawBase.replaceAll("\0", "-").replace(/[\\/:]/gu, "-");
  const safeName = normalized.endsWith(".txt") ? normalized : `${normalized}.txt`;
  const suffix = randomUUID().slice(0, 8);
  const dotIndex = safeName.lastIndexOf(".");
  if (dotIndex <= 0) {
    return `${safeName}-${suffix}.txt`;
  }
  return `${safeName.slice(0, dotIndex)}-${suffix}${safeName.slice(dotIndex)}`;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * 粘贴图片（剪贴板 File 没有本地路径）落成宿主临时文件。
 *
 * 原因：上传事务必须绑定 sessionId，而 worktree 草稿要等首条消息才建会话；没有路径的
 * 粘贴图片只能等上传，于是永远停在 waitingSession（UI 显示 0%）并让发送按钮不可用。
 * 落成文件后按 zero-copy 路径引用发出，和选择器/拖拽附件同一条链路。
 * 详见 docs/fungu/lampiran-paste.md。
 */
export async function createTempPasteAttachment(
  payload: CreateTempPasteAttachmentRequest,
): Promise<CreateTempPasteAttachmentResult> {
  const mimeType = payload.mimeType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  if (!mimeType.startsWith("image/")) {
    throw new Error(`Temporary paste attachment only supports images: ${payload.mimeType}`);
  }
  if (typeof payload.dataBase64 !== "string" || payload.dataBase64.length === 0) {
    throw new Error("Temporary paste attachment content is empty");
  }
  const bytes = Buffer.from(payload.dataBase64, "base64");
  if (bytes.byteLength === 0) {
    throw new Error("Temporary paste attachment content is empty");
  }
  if (bytes.byteLength > MAX_TEMP_PASTE_ATTACHMENT_BYTES) {
    throw new Error("Temporary paste attachment is too large");
  }

  const now = new Date();
  const dateDir = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join("-");
  const rootDir = join(getZCodeDataRootDir(), "tmp", TEMP_TEXT_ATTACHMENT_DIR, dateDir);
  await mkdir(rootDir, { recursive: true });

  const filename = buildTempPasteAttachmentFilename(payload.filename, mimeType);
  const localPath = join(rootDir, filename);
  await writeFile(localPath, bytes, { flag: "wx" });

  return { filename, localPath, mimeType, sizeBytes: bytes.byteLength };
}

function buildTempPasteAttachmentFilename(filename: string | undefined, mimeType: string): string {
  const extension = PASTE_ATTACHMENT_EXTENSIONS[mimeType] ?? ".png";
  const rawBase = filename?.trim() || `pasted-image${extension}`;
  const normalized = rawBase.replaceAll("\0", "-").replace(/[\\/:]/gu, "-");
  const safeName = normalized.includes(".") ? normalized : `${normalized}${extension}`;
  const suffix = randomUUID().slice(0, 8);
  const dotIndex = safeName.lastIndexOf(".");
  if (dotIndex <= 0) {
    return `${safeName}-${suffix}${extension}`;
  }
  return `${safeName.slice(0, dotIndex)}-${suffix}${safeName.slice(dotIndex)}`;
}
