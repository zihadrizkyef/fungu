import { MessageSquareTextIcon, QuoteIcon } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import type { AttachmentHoverCardContentProps } from "@/components/ai-elements/attachments.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  isConversationSelectionReference,
  type ConversationSelectionDisplayReference,
} from "@/lib/conversationSelectionReference.js";
import { ContextAttachmentPill } from "@/v4/composer/ContextAttachmentPill.js";

/**
 * 只读的注释 chip：排队消息与群来源引用使用。composer 与已发送消息改用
 * ConversationAnnotationList（docs/fungu/anotasi-composer.md）。
 */
export function ConversationSelectionReferenceChip({
  references,
  contentAlign = "start",
}: {
  references: readonly ConversationSelectionDisplayReference[];
  contentAlign?: AttachmentHoverCardContentProps["align"];
}) {
  const { intl, locale } = useZCodeIntl();
  if (references.length === 0) return null;
  const filePath = references.length === 1 ? references[0]?.path : undefined;
  const hasComment = references.some((reference) => reference.comment?.trim());
  // 文件引用沿用共用 pill，但不能被注释计数隐藏来源。
  const label = filePath
    ? intl.formatMessage(
        { id: "chat.selections.file" },
        { name: filePath.split(/[\\/]/).pop() ?? filePath },
      )
    : intl.formatMessage(
        {
          id: references.some((reference) => reference.path)
            ? "chat.selections.mixedCount"
            : "chat.selections.count",
        },
        { count: String(references.length) },
      );
  return (
    <ContextAttachmentPill
      contentAlign={contentAlign}
      icon={
        hasComment ? (
          <MessageSquareTextIcon className="size-4 shrink-0 text-foreground-subtle" />
        ) : (
          <QuoteIcon className="size-4 shrink-0 text-foreground-subtle" />
        )
      }
      label={label}
      removeLabel={intl.formatMessage({ id: "chat.selections.removeAll" })}
      triggerProps={{
        "data-conversation-selection-reference-count": references.length,
      }}
    >
      {references.map((reference, index) => {
        const id = isConversationSelectionReference(reference) ? reference.id : null;
        const comment = reference.comment?.trim();
        return (
          <div
            key={id ?? `${index}:${reference.text}`}
            data-conversation-annotation-row={id ?? undefined}
            className="flex gap-2 rounded-lg px-2 py-1.5 text-ui-base hover:bg-menu-hover"
          >
            <QuoteIcon className="mt-0.5 size-4 shrink-0 text-foreground-subtle" />
            <div className="min-w-0 flex-1">
              {reference.senderName || reference.senderId || reference.sentAt ? (
                <div className="mb-1 text-ui-sm text-foreground-subtle">
                  {reference.senderName ||
                    (reference.senderId
                      ? `${reference.senderId.slice(0, 8)}…${reference.senderId.slice(-4)}`
                      : "")}
                  {reference.sentAt ? (
                    <>
                      {" "}
                      ·{" "}
                      {new Date(reference.sentAt).toLocaleTimeString(locale, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </>
                  ) : null}
                </div>
              ) : null}
              {/* 原文每行都完整保留，最多两行，悬停看全文；有评论时原文降为次级色。 */}
              <div
                title={reference.text}
                className={cn(
                  "line-clamp-2 whitespace-pre-wrap break-words",
                  comment && "text-foreground-subtle",
                )}
              >
                {reference.text}
              </div>
              {comment ? (
                // 评论是用户自己的话，加重字重显示在原文下方，避免读成原文的一部分。
                <div
                  data-conversation-selection-comment="true"
                  className="mt-1 whitespace-pre-wrap break-words font-medium"
                >
                  {comment}
                </div>
              ) : null}
              {reference.path || isConversationSelectionReference(reference) ? (
                <div className="mt-0.5 break-words text-ui-sm text-foreground-subtlest">
                  {reference.path ? (
                    reference.path
                  ) : isConversationSelectionReference(reference) &&
                    reference.contentType === "markdown" ? (
                    reference.sourceTitle
                  ) : isConversationSelectionReference(reference) &&
                    reference.contentType !== "markdown" ? (
                    <>
                      {intl.formatMessage({ id: `chat.selections.type.${reference.contentType}` })}{" "}
                      · #{reference.sourceRowId}
                      {reference.agent ? ` · ${reference.agent}` : null}
                    </>
                  ) : null}
                </div>
              ) : reference.agent ? (
                <div className="mt-0.5 text-ui-sm text-foreground-subtlest">{reference.agent}</div>
              ) : null}
            </div>
          </div>
        );
      })}
    </ContextAttachmentPill>
  );
}
