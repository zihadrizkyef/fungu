import { readableTitleText } from "@zcode/shared/session-title-text";
import type { ZCodePromptAttachment } from "@zcode/shared";

export function deriveSessionTitle(
  content: string,
  attachments: readonly ZCodePromptAttachment[],
): string {
  if (content.length > 0) {
    // Fungu: link mention jadi nama sebelum dipotong (docs/fungu/mention-skill-tampil-nama.md).
    const text = readableTitleText(content);
    return text.slice(0, 50) + (text.length > 50 ? "..." : "");
  }

  const firstAttachment = attachments[0];
  if (!firstAttachment) {
    return "";
  }

  const extraCount = attachments.length - 1;
  return extraCount > 0 ? `${firstAttachment.filename} +${extraCount}` : firstAttachment.filename;
}
