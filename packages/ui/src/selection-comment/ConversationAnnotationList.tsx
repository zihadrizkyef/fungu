import { useEffect, useRef, useState } from "react";
import { QuoteIcon, XIcon } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { Button } from "@/components/ui/button.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  CONVERSATION_SELECTION_MAX_COMMENT_LENGTH,
  isConversationSelectionReference,
  setHoveredConversationAnnotation,
  subscribeHoveredConversationAnnotation,
  type ConversationSelectionDisplayReference,
} from "@/lib/conversationSelectionReference.js";
import { PresenceItem, PresenceList } from "@/motion-presence/index.js";
import { AnnotationNumber, annotationVariant } from "@/selection-comment/AnnotationNumber.js";

type AnchorPoint = { center: number; top: number; bottom: number };

interface AnnotationActions {
  onRemove?: (id: string) => void;
  /** Bila ada, komentar bisa diedit di tempat; string kosong = hanya kutipan. */
  onCommentChange?: (id: string, comment: string) => void;
  /** Klik nomor: buka editor di kalimatnya; fallback dipakai bila kalimat itu tidak termuat. */
  onLocate?: (id: string, fallback: AnchorPoint) => void;
}

/**
 * Fungu: daftar anotasi yang selalu terbaca, dipakai composer dan pesan terkirim
 * (docs/fungu/anotasi-composer.md). Data tetap milik scope referensi; yang disimpan di sini
 * hanya teks yang sedang diketik.
 */
export function ConversationAnnotationList({
  references,
  numbered = false,
  className,
  onRemoveAll,
  onRemove,
  onCommentChange,
  onLocate,
}: AnnotationActions & {
  references: readonly ConversationSelectionDisplayReference[];
  /** Nomor hanya untuk composer utama, tempat nomornya sama dengan penanda di jawaban. */
  numbered?: boolean;
  className?: string;
  onRemoveAll?: () => void;
}) {
  const { intl } = useZCodeIntl();
  const scrollRef = useRef<HTMLDivElement>(null);
  const countRef = useRef(references.length);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  useEffect(
    () => (numbered ? subscribeHoveredConversationAnnotation(setHoveredId) : undefined),
    [numbered],
  );
  // Anotasi baru ada di urutan terakhir; tanpa ini ia bisa muncul di luar area gulir.
  // Tingginya tumbuh lewat animasi, jadi posisi diikuti sampai isi berhenti bertambah.
  useEffect(() => {
    const grew = references.length > countRef.current;
    countRef.current = references.length;
    const element = scrollRef.current;
    if (!grew || !element) return;
    const last = element.lastElementChild;
    if (!last) return;
    const observer = new ResizeObserver(() => {
      element.scrollTop = element.scrollHeight;
    });
    observer.observe(last);
    const stop = () => observer.disconnect();
    element.addEventListener("wheel", stop, { once: true, passive: true });
    element.addEventListener("pointerdown", stop, { once: true });
    return () => {
      stop();
      element.removeEventListener("wheel", stop);
      element.removeEventListener("pointerdown", stop);
    };
  }, [references.length]);

  if (references.length === 0) return null;
  const count = { count: String(references.length) };
  return (
    <div
      role="group"
      aria-label={intl.formatMessage(
        {
          id: references.some((reference) => reference.path)
            ? "chat.selections.mixedCount"
            : "chat.selections.count",
        },
        count,
      )}
      data-conversation-selection-reference-count={references.length}
      className={cn("min-w-0 text-ui-base text-foreground", className)}
    >
      {onRemoveAll && references.length > 1 ? (
        <div className="flex items-center justify-between gap-2 pl-2 text-ui-sm text-foreground-subtle">
          <span className="truncate">
            {intl.formatMessage({ id: "chat.selections.listHeader" }, count)}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="shrink-0 rounded-full text-ui-sm text-foreground-subtle hover:text-foreground"
            onClick={onRemoveAll}
          >
            {intl.formatMessage({ id: "chat.selections.removeAll" })}
          </Button>
        </div>
      ) : null}
      <div ref={scrollRef} className={cn(onRemove && "max-h-52 overflow-y-auto")}>
        <PresenceList>
          {references.map((reference, index) => {
            const id = isConversationSelectionReference(reference) ? reference.id : null;
            // Kutipan dari file tidak punya komentar yang bisa diedit di sini.
            const fromFile = reference.path !== undefined;
            return (
              <PresenceItem key={id ?? `${index}:${reference.text}`} variant="collapse">
                <AnnotationRow
                  reference={reference}
                  id={id}
                  number={numbered ? index + 1 : undefined}
                  highlighted={numbered && id !== null && hoveredId === id}
                  onRemove={onRemove}
                  onCommentChange={fromFile ? undefined : onCommentChange}
                  onLocate={fromFile ? undefined : onLocate}
                />
              </PresenceItem>
            );
          })}
        </PresenceList>
      </div>
    </div>
  );
}

function AnnotationRow({
  reference,
  id,
  number,
  highlighted,
  onRemove,
  onCommentChange,
  onLocate,
}: AnnotationActions & {
  reference: ConversationSelectionDisplayReference;
  id: string | null;
  number?: number;
  highlighted: boolean;
}) {
  const { intl } = useZCodeIntl();
  const rowRef = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const comment = reference.comment?.trim();
  const editable = Boolean(onCommentChange && id);
  const numbered = number !== undefined;
  const source =
    reference.path ??
    (isConversationSelectionReference(reference) && reference.contentType === "markdown"
      ? reference.sourceTitle
      : undefined);
  const removeLabel = intl.formatMessage({ id: "chat.selections.remove" });
  const locateLabel = intl.formatMessage({ id: "chat.selections.locate" });
  const badge = numbered ? (
    <AnnotationNumber value={number} variant={annotationVariant(comment)} />
  ) : (
    <QuoteIcon className="size-4 text-foreground-subtle" />
  );
  const quote = (
    <span
      title={reference.text}
      className={cn("block truncate", (comment || editable) && "text-ui-sm text-foreground-subtle")}
    >
      {reference.text}
    </span>
  );
  // 修复：行内顺序应为「原文引用 → 评论」，与选区弹窗编辑器一致；
  // 此前评论在上、引用在下，读起来像先有评论后有被评论的原文。
  const content = (
    <>
      {quote}
      {comment ? (
        <span
          data-conversation-selection-comment="true"
          title={onRemove ? comment : undefined}
          className={cn(
            "whitespace-pre-wrap break-words",
            // Di composer dua baris cukup untuk mengenali; pesan terkirim menampilkan semuanya.
            onRemove ? "line-clamp-2" : "block",
          )}
        >
          {comment}
        </span>
      ) : editable ? (
        <span data-conversation-annotation-add-comment="true" className="block text-icon-blue">
          {intl.formatMessage({ id: "chat.selections.commentAdd" })}
        </span>
      ) : null}
    </>
  );
  return (
    <div
      ref={rowRef}
      data-conversation-annotation-row={id ?? undefined}
      className={cn(
        "flex items-start gap-2 rounded-xl py-1.5",
        onRemove && "px-2",
        highlighted && "bg-surface-hover",
      )}
      onMouseEnter={numbered && id ? () => setHoveredConversationAnnotation(id) : undefined}
      onMouseLeave={numbered && id ? () => setHoveredConversationAnnotation(null) : undefined}
    >
      {onLocate && id && numbered ? (
        <button
          type="button"
          className="mt-0.5 flex shrink-0 cursor-pointer rounded-full"
          aria-label={`${locateLabel} (${number})`}
          title={locateLabel}
          data-conversation-annotation-locate="true"
          onClick={(event) => {
            const rect = (rowRef.current ?? event.currentTarget).getBoundingClientRect();
            onLocate(id, {
              center: rect.left + rect.width / 2,
              top: rect.top,
              bottom: rect.bottom,
            });
          }}
        >
          {badge}
        </button>
      ) : (
        <span className="mt-0.5 flex shrink-0">{badge}</span>
      )}
      <div className="min-w-0 flex-1">
        {editing && onCommentChange && id ? (
          <>
            {quote}
            <AnnotationCommentInput
              initialValue={comment ?? ""}
              onFinish={(value, restoreFocus) => {
                setEditing(false);
                if (value !== null) onCommentChange(id, value);
                if (!restoreFocus) return;
                requestAnimationFrame(() =>
                  rowRef.current
                    ?.querySelector<HTMLElement>("[data-conversation-annotation-edit]")
                    ?.focus(),
                );
              }}
            />
          </>
        ) : editable ? (
          <button
            type="button"
            className="block w-full cursor-text rounded-md text-left"
            data-conversation-annotation-edit="true"
            onClick={() => setEditing(true)}
          >
            {content}
          </button>
        ) : (
          content
        )}
        {source ? (
          <span className="block break-words text-ui-sm text-foreground-subtle">{source}</span>
        ) : null}
      </div>
      {onRemove && id ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="size-5 shrink-0 rounded-full text-foreground-subtle hover:text-foreground"
          aria-label={removeLabel}
          title={removeLabel}
          onClick={() => onRemove(id)}
        >
          <XIcon className="size-3.5" />
        </Button>
      ) : null}
    </div>
  );
}

function AnnotationCommentInput({
  initialValue,
  onFinish,
}: {
  initialValue: string;
  /** `value` null = batal. */
  onFinish: (value: string | null, restoreFocus: boolean) => void;
}) {
  const { intl } = useZCodeIntl();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const finishedRef = useRef(false);
  const [value, setValue] = useState(initialValue);
  useEffect(() => {
    const input = inputRef.current;
    input?.focus({ preventScroll: true });
    input?.setSelectionRange(input.value.length, input.value.length);
  }, []);
  // Enter dan Esc melepas input, yang bisa memicu blur; hasil hanya boleh dikirim sekali.
  const finish = (next: string | null, restoreFocus: boolean) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish(next, restoreFocus);
  };
  const placeholder = intl.formatMessage({ id: "chat.selections.commentPlaceholder" });
  return (
    <textarea
      ref={inputRef}
      rows={1}
      value={value}
      maxLength={CONVERSATION_SELECTION_MAX_COMMENT_LENGTH}
      aria-label={placeholder}
      placeholder={placeholder}
      data-conversation-annotation-comment-input="true"
      className="field-sizing-content mb-0.5 block max-h-32 w-full resize-none rounded-md border border-input-border-focused bg-background px-2 py-1 text-ui-base text-foreground outline-none placeholder:text-foreground-subtle max-md:text-mobile-input-safe"
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(value.trim(), false)}
      // Tempel dan tombol di sini milik komentar, bukan lampiran atau pintasan composer.
      onPaste={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        // Enter untuk memilih kandidat IME bukan perintah simpan.
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === "Escape") {
          event.preventDefault();
          finish(null, true);
        } else if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          finish(value.trim(), true);
        }
      }}
    />
  );
}
