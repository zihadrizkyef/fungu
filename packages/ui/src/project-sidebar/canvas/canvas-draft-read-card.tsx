import { readableTitleText } from "@zcode/shared/session-title-text";
import { restoreMentionLinks, toCompactMentionText } from "@/mentions/mentionMarkdown.js";
import { useEffect, useRef, useState } from "react";
import { Paperclip, Play, Trash2, X } from "lucide-react";
import { useZCodeIntl, type IntlInstance } from "@/i18n/IntlProvider.js";
import { firstPromptLine } from "@/project-sidebar/canvas/canvas-model.js";
import { usePromptDraftStore, type PromptDraft } from "@/store/promptDraftStore.js";

/**
 * Umur draf untuk meta kartu baca. Dibuat di sini (bukan di store) supaya nilai selalu dihitung
 * saat kartu dirender dan tidak tersimpan sebagai teks basi di localStorage.
 */
export function formatDraftAge(createdAt: number, intl: IntlInstance): string {
  const minutes = Math.max(0, Math.floor((Date.now() - createdAt) / 60_000));
  if (minutes < 1) return intl.formatMessage({ id: "promptDraft.savedJustNow" });
  if (minutes < 60) {
    return intl.formatMessage({ id: "promptDraft.savedMinutesAgo" }, { minutes: String(minutes) });
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return intl.formatMessage({ id: "promptDraft.savedHoursAgo" }, { hours: String(hours) });
  }
  const days = Math.floor(hours / 24);
  if (days < 7) {
    return intl.formatMessage({ id: "promptDraft.savedDaysAgo" }, { days: String(days) });
  }
  return intl.formatMessage(
    { id: "promptDraft.savedWeeksAgo" },
    { weeks: String(Math.floor(days / 7)) },
  );
}

export interface CanvasDraftReadCardProps {
  draft: PromptDraft;
  /** Nama project tujuan; "Tanpa proyek" untuk draf tanpa project. */
  projectName: string;
  /** Posisi viewport di dalam kanvas (bukan koordinat scene). */
  left: number;
  top: number;
  maxHeight: number;
  onClose(): void;
  onRun(): void;
  onDelete(): void;
}

/**
 * Fungu: kartu baca draf (flow A, docs/fungu/draft-prompt.md §2, Keputusan 6–7).
 *
 * Klik node draf hanya membuka kartu ini — tidak ada chat, Host, atau kuota yang tersentuh.
 * Teks prompt bisa diedit di tempat dan tersimpan otomatis ke store setiap berubah; Jalankan/Hapus
 * tetap aksi eksplisit. Teks tidak boleh kosong: bila dikosongkan, draf tetap menyimpan teks
 * terakhir yang valid dan Jalankan dinonaktifkan. Kartu fokus sendiri saat dibuka supaya pengguna
 * keyboard bisa langsung Tab ke tombolnya.
 */
export function CanvasDraftReadCard({
  draft,
  projectName,
  left,
  top,
  maxHeight,
  onClose,
  onRun,
  onDelete,
}: CanvasDraftReadCardProps) {
  const { intl } = useZCodeIntl();
  const rootRef = useRef<HTMLElement | null>(null);
  const updateDraftText = usePromptDraftStore((state) => state.updateDraftText);
  // Salinan lokal supaya pengguna bisa mengosongkan textarea sementara tanpa menimpa draf.
  // Textarea menampilkan `$skill`; link penuh dipulihkan dari teks awal saat disimpan.
  const [originalText] = useState(draft.text);
  const [text, setText] = useState(() => toCompactMentionText(draft.text));
  const title =
    readableTitleText(firstPromptLine(draft.text)) ||
    intl.formatMessage({ id: "project.canvasUntitled" });
  const attachments = draft.attachments ?? [];
  const attachmentLabel =
    attachments.length === 0
      ? intl.formatMessage({ id: "promptDraft.noAttachments" })
      : attachments.length === 1
        ? intl.formatMessage({ id: "promptDraft.attachmentCountOne" })
        : intl.formatMessage(
            { id: "promptDraft.attachmentCount" },
            { count: String(attachments.length) },
          );

  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section
      ref={rootRef}
      className="fungu-canvas-readcard"
      data-canvas-readcard={draft.id}
      data-testid={`fungu-canvas-draft-card-${draft.id}`}
      aria-label={title}
      tabIndex={-1}
      style={{ left, top, maxHeight }}
      // Kanvas memulai pan/resize dari pointerdown di latar; kartu harus menangkap interaksinya
      // sendiri supaya teks bisa digulir, diseleksi, dan tombolnya bisa diklik.
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
    >
      <header className="fungu-canvas-readcard-head">
        <span className="fungu-canvas-readcard-dot" aria-hidden="true" />
        <span>{intl.formatMessage({ id: "promptDraft.cardTitle" })}</span>
        <button
          type="button"
          className="fungu-canvas-readcard-close"
          data-testid={`fungu-canvas-draft-card-close-${draft.id}`}
          aria-label={intl.formatMessage({ id: "common.close" })}
          title={intl.formatMessage({ id: "common.close" })}
          onClick={onClose}
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </header>

      <div className="fungu-canvas-readcard-body">
        {/* 修复 2026-12-18（docs/fungu/draft-prompt.md 决策 10）：不再渲染单独的标题行，
            它取的就是 prompt 第一行，和下面 textarea 内容重复（同 sticky note 的决定）。 */}
        <div className="fungu-canvas-readcard-meta">
          <span>{formatDraftAge(draft.createdAt, intl)}</span>
          <span aria-hidden="true">·</span>
          <span>{attachmentLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{projectName}</span>
        </div>
        <textarea
          className="fungu-canvas-readcard-text"
          data-testid={`fungu-canvas-draft-card-text-${draft.id}`}
          aria-label={intl.formatMessage({ id: "promptDraft.textLabel" })}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            updateDraftText(draft.id, restoreMentionLinks(event.target.value, originalText));
          }}
          onKeyDown={(event) => {
            // Ketikan tidak boleh sampai ke pintasan kanvas; Esc tetap menutup kartu.
            event.stopPropagation();
            if (event.key === "Escape") onClose();
          }}
        />
        {attachments.length > 0 ? (
          <div className="fungu-canvas-readcard-attachments">
            {attachments.map((attachment, index) => (
              <span
                // 同一路径可能被重复选中（数量以 composer 为准），index 保证 key 唯一。
                key={`${attachment.localPath}:${index}`}
                className="fungu-canvas-readcard-atchip"
                title={attachment.localPath}
              >
                <Paperclip className="size-3" aria-hidden="true" />
                <span>{attachment.filename}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <footer className="fungu-canvas-readcard-foot">
        <button
          type="button"
          className="is-primary"
          data-testid={`fungu-canvas-draft-card-run-${draft.id}`}
          disabled={!text.trim()}
          onClick={onRun}
        >
          <Play className="size-3.5" aria-hidden="true" />
          <span>{intl.formatMessage({ id: "promptDraft.run" })}</span>
        </button>
        <button
          type="button"
          className="is-danger"
          data-testid={`fungu-canvas-draft-card-delete-${draft.id}`}
          onClick={onDelete}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          <span>{intl.formatMessage({ id: "promptDraft.delete" })}</span>
        </button>
      </footer>
    </section>
  );
}
