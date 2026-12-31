import { Fragment, type ReactNode } from "react";
import { EyeOff } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { splitHighlight } from "@/project-sidebar/focus-dialog-model.js";

/** Fungu: baris dialog History (docs/fungu/history.md). */

export function Highlight({ text, words }: { text: string; words: readonly string[] }) {
  return splitHighlight(text, words).map((part, index) =>
    index % 2 ? <mark key={index}>{part}</mark> : <Fragment key={index}>{part}</Fragment>,
  );
}

export function SectionHeader({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <h3
      className={cn(
        "sticky top-0 z-10 px-2.5 pt-3 pb-1.5 text-ui-sm font-semibold text-foreground-subtle",
        className,
      )}
    >
      {children}
    </h3>
  );
}

/** Callback ref tingkat modul: dipanggil hanya saat sorotan berpindah ke baris ini. */
function revealRow(row: HTMLElement | null) {
  const box = row?.closest("[data-focus-scroll]");
  if (!row || !box) return;
  const rowRect = row.getBoundingClientRect();
  const boxRect = box.getBoundingClientRect();
  // Sisakan ruang untuk header bagian yang menempel di atas kolom.
  const header = 36;
  if (rowRect.bottom > boxRect.bottom) box.scrollTop += rowRect.bottom - boxRect.bottom + 8;
  else if (rowRect.top < boxRect.top + header) box.scrollTop -= boxRect.top + header - rowRect.top;
}

export function TaskRow({
  taskId,
  title,
  ownerName,
  age,
  words,
  onCanvasLabel,
  highlighted,
  ownerKey,
  ownerProjectId,
  onOpen,
}: {
  taskId: string;
  title: string;
  /** Hanya diisi pada hasil pencarian. */
  ownerName?: string;
  age: string;
  words: readonly string[];
  /** Hanya diisi bila chat sedang tampil di kanvas. */
  onCanvasLabel?: string;
  highlighted: boolean;
  ownerKey: string;
  ownerProjectId: string;
  onOpen(): void;
}) {
  return (
    <button
      type="button"
      ref={highlighted ? revealRow : undefined}
      data-testid={`focus-task-${taskId}`}
      data-state={onCanvasLabel === undefined ? "unchecked" : "checked"}
      data-owner-key={ownerKey}
      data-owner-project-id={ownerProjectId}
      className={cn(
        "flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left hover:bg-surface-hover",
        highlighted && "fungu-focus-cursor",
      )}
      onClick={onOpen}
    >
      <span className="min-w-0 flex-1 text-ui-base text-pretty text-foreground [overflow-wrap:anywhere]">
        <Highlight text={title} words={words} />
        {ownerName !== undefined ? (
          <span className="block text-ui-sm text-foreground-subtle">
            <Highlight text={ownerName} words={words} />
          </span>
        ) : null}
      </span>
      {onCanvasLabel !== undefined ? (
        <span className="shrink-0 text-[length:calc(var(--ui-font-size)-3px)] font-semibold text-(--fungu-focus-accent)">
          {onCanvasLabel}
        </span>
      ) : null}
      <time className="min-w-[58px] shrink-0 text-right text-ui-sm tabular-nums text-foreground-subtle">
        {age}
      </time>
    </button>
  );
}

export function ProjectRow({
  testId,
  name,
  words,
  count,
  selected,
  hiddenLabel,
  onSelect,
}: {
  testId?: string;
  name: string;
  words: readonly string[];
  count: number;
  selected: boolean;
  /** Hanya diisi bila project tersembunyi dari kanvas. */
  hiddenLabel?: string;
  onSelect(): void;
}) {
  const hidden = hiddenLabel !== undefined;
  return (
    <button
      type="button"
      data-testid={testId}
      data-state={hidden ? "unchecked" : "checked"}
      aria-pressed={selected}
      title={hiddenLabel}
      className={cn(
        "flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left",
        selected ? "fungu-focus-selected" : "hover:bg-surface-hover",
      )}
      onClick={onSelect}
    >
      <span
        className={cn(
          "min-w-0 flex-1 text-ui-base [overflow-wrap:anywhere]",
          !hidden || selected ? "text-foreground" : "text-foreground-subtle",
          selected && "font-semibold",
        )}
      >
        <Highlight text={name} words={words} />
      </span>
      {hidden ? (
        <>
          <EyeOff className="size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
          <span className="sr-only">{hiddenLabel}</span>
        </>
      ) : null}
      <span className="text-ui-sm tabular-nums text-foreground-subtle">{count || ""}</span>
    </button>
  );
}
