/**
 * Fungu: Markdown ringan tampilan baca catatan (docs/fungu/catatan-kanvas.md §Tampilan P3).
 *
 * Hanya tiga bentuk yang dikenali, sesuai tujuan P3 — node kecil, bukan editor dokumen:
 * - `[teks](url)` dan URL polos `http(s)://…` menjadi tautan;
 * - baris `- [ ]` / `- [x]` menjadi kotak centang yang bisa diklik;
 * - baris `- ` menjadi butir.
 * Teks lain tampil apa adanya dan baris baru dipertahankan. Mode edit tetap textarea polos
 * (`CanvasNoteEditor`), jadi modul ini tidak menyentuh jalur edit sama sekali.
 *
 * Tanpa dependensi Markdown: parser kecil di bawah cukup untuk tiga bentuk itu dan tidak
 * menambah pustaka baru ke bundle.
 */
import { MentionInlineText } from "@/mentions/mentionChip.js";
import { Fragment, type ReactNode } from "react";
import { useOptionalPlatform } from "@/hooks/usePlatform.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useCanvasNoteStore, type CanvasNote } from "@/project-sidebar/canvas/canvas-note-store.js";

/**
 * Satu lintasan untuk kedua bentuk tautan: `[teks](url)` didahulukan supaya URL di dalam
 * kurung tidak ikut cocok sebagai URL polos. Grup 1/2 = teks/URL Markdown, grup 3 = URL polos.
 * Tanda baca penutup kalimat dan kurung penuh lebar dibuang agar tidak ikut menjadi bagian URL.
 */
const NOTE_LINK_PATTERN =
  /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"'）)。，；：！？、]+)/g;

/** Tanda baca di ujung URL polos yang biasanya milik kalimat, bukan URL. */
const TRAILING_URL_PUNCTUATION = /[.,;:!?。，；：！？、]+$/;

/** Baris kotak centang: `- [ ]` / `- [x]` / `- [X]` dengan indentasi opsional. */
const CHECKBOX_LINE_PATTERN = /^(\s*)-[ \t]+\[([ xX])\](?:[ \t]+(.*))?$/;

/** Baris butir biasa: `- ` di awal baris (indentasi dipertahankan). */
const BULLET_LINE_PATTERN = /^(\s*)-[ \t]+(.*)$/;

type NoteInlineSegment =
  | { kind: "text"; text: string }
  | { kind: "link"; label: string; url: string };

/**
 * Pecah satu baris menjadi potongan teks dan tautan. Potongan teks kosong dibuang supaya tidak
 * menghasilkan node React tanpa isi.
 */
function parseInlineSegments(line: string): NoteInlineSegment[] {
  const segments: NoteInlineSegment[] = [];
  const pattern = new RegExp(NOTE_LINK_PATTERN.source, "g");
  let cursor = 0;
  let match: RegExpExecArray | null = pattern.exec(line);
  while (match !== null) {
    if (match.index > cursor) {
      segments.push({ kind: "text", text: line.slice(cursor, match.index) });
    }
    const markdownLabel = match[1];
    const markdownUrl = match[2];
    if (markdownLabel && markdownUrl) {
      segments.push({ kind: "link", label: markdownLabel, url: markdownUrl });
    } else if (match[3]) {
      const raw = match[3];
      const trimmed = raw.replace(TRAILING_URL_PUNCTUATION, "");
      // URL yang seluruhnya tanda baca tidak mungkin (harus diawali http), tetapi jaga-jaga.
      if (trimmed.length > 0) {
        segments.push({ kind: "link", label: trimmed, url: trimmed });
        if (trimmed.length < raw.length) {
          segments.push({ kind: "text", text: raw.slice(trimmed.length) });
        }
      } else {
        segments.push({ kind: "text", text: raw });
      }
    }
    cursor = match.index + match[0].length;
    match = pattern.exec(line);
  }
  if (cursor < line.length) {
    segments.push({ kind: "text", text: line.slice(cursor) });
  }
  return segments;
}

/**
 * Balik `[ ]` ⇄ `[x]` pada satu baris teks catatan. Mengembalikan `null` bila baris itu bukan
 * kotak centang (pemanggil tidak menyimpan apa pun). Hanya penanda di baris tersebut yang
 * berubah; sisa teks dan baris lain dibiarkan persis supaya edit manual tidak hilang.
 */
export function toggleCanvasNoteCheckbox(text: string, lineIndex: number): string | null {
  const lines = text.split("\n");
  const line = lines[lineIndex];
  if (line === undefined) return null;
  const match = /^(\s*-[ \t]+\[)([ xX])(\])/.exec(line);
  if (!match) return null;
  const marker = match[2] === " " ? "x" : " ";
  lines[lineIndex] =
    line.slice(0, match.index) +
    match[1] +
    marker +
    match[3] +
    line.slice(match.index + match[0].length);
  return lines.join("\n");
}

interface CanvasNoteMarkdownProps {
  note: CanvasNote;
}

/**
 * Tampilan baca isi catatan. Semua bentuk dirender inline (bukan blok) supaya
 * `-webkit-line-clamp` pada `.fungu-canvas-note-text` tetap memotong dengan elipsis dan batas
 * ukuran node tetap berlaku. Baris baru dipisah teks `"\n"` karena induknya `white-space: pre-wrap`.
 */
export function CanvasNoteMarkdown({ note }: CanvasNoteMarkdownProps) {
  const platform = useOptionalPlatform();
  const { intl } = useZCodeIntl();
  const updateNoteText = useCanvasNoteStore((state) => state.updateText);
  const checkboxLabel = intl.formatMessage({ id: "project.canvasNoteToggleCheckbox" });

  // Sama dengan jalur platform lain di aplikasi: Desktop membuka browser default lewat
  // IPlatformService. `window.open` hanya jaring pengaman untuk host tanpa PlatformProvider.
  const openLink = (url: string) => {
    if (platform) {
      platform.openExternal(url);
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  // Hentikan pointer/klik agar tautan dan kotak centang tidak memilih node, menggeser node,
  // atau memicu edit inline (CanvasView mendengarkan pointerdown dan dblclick di kontainer).
  const stopPointer = (event: { stopPropagation(): void }) => event.stopPropagation();

  const renderInline = (segments: NoteInlineSegment[], lineKey: string): ReactNode =>
    segments.map((segment, index) =>
      segment.kind === "link" ? (
        <button
          key={`${lineKey}-link-${index}`}
          type="button"
          className="fungu-canvas-note-link"
          title={segment.url}
          onPointerDown={stopPointer}
          onDoubleClick={stopPointer}
          onClick={(event) => {
            event.stopPropagation();
            openLink(segment.url);
          }}
        >
          {segment.label}
        </button>
      ) : (
        <MentionInlineText key={`${lineKey}-text-${index}`} text={segment.text} />
      ),
    );

  const renderLine = (line: string, lineIndex: number): ReactNode => {
    const lineKey = `note-line-${lineIndex}`;
    const checkbox = CHECKBOX_LINE_PATTERN.exec(line);
    if (checkbox) {
      const [, indent, marker, rest = ""] = checkbox;
      const checked = marker !== " ";
      return (
        <>
          {indent}
          <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            aria-label={checkboxLabel}
            className={
              checked ? "fungu-canvas-note-checkbox is-checked" : "fungu-canvas-note-checkbox"
            }
            onPointerDown={stopPointer}
            onDoubleClick={stopPointer}
            onClick={(event) => {
              event.stopPropagation();
              // Baca teks terbaru dari store, bukan prop render, supaya dua klik cepat pada baris
              // berbeda tidak saling menimpa hasil balik tanda sebelumnya.
              const latest =
                useCanvasNoteStore.getState().notes.find((item) => item.id === note.id)?.text ??
                note.text;
              const next = toggleCanvasNoteCheckbox(latest, lineIndex);
              if (next !== null) updateNoteText(note.id, next);
            }}
          />{" "}
          {renderInline(parseInlineSegments(rest), `${lineKey}-checkbox`)}
        </>
      );
    }

    const bullet = BULLET_LINE_PATTERN.exec(line);
    if (bullet) {
      const [, indent, rest = ""] = bullet;
      return (
        <>
          {indent}
          <span className="fungu-canvas-note-bullet" aria-hidden="true">
            •
          </span>{" "}
          {renderInline(parseInlineSegments(rest), `${lineKey}-bullet`)}
        </>
      );
    }

    return renderInline(parseInlineSegments(line), lineKey);
  };

  const lines = note.text.split("\n");
  return (
    <>
      {lines.map((line, index) => (
        <Fragment key={index}>
          {index > 0 ? "\n" : null}
          {renderLine(line, index)}
        </Fragment>
      ))}
    </>
  );
}
