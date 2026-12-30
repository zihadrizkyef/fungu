import { Fragment, type ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox.js";
import { cn } from "@/components/lib/utils.js";
import { splitHighlight } from "@/project-sidebar/focus-dialog-model.js";

/** Fungu: baris dialog Fokus (docs/project-focus.md). */
const checkboxClass = "size-[17px]";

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
  checked,
  highlighted,
  ownerKey,
  ownerProjectId,
  onChange,
}: {
  taskId: string;
  title: string;
  /** Hanya diisi pada hasil pencarian. */
  ownerName?: string;
  age: string;
  words: readonly string[];
  checked: boolean;
  highlighted: boolean;
  ownerKey: string;
  ownerProjectId: string;
  onChange(checked: boolean): void;
}) {
  return (
    <label
      ref={highlighted ? revealRow : undefined}
      data-testid={`focus-task-${taskId}`}
      data-state={checked ? "checked" : "unchecked"}
      data-owner-key={ownerKey}
      data-owner-project-id={ownerProjectId}
      className={cn(
        "flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 hover:bg-surface-hover",
        highlighted && "fungu-focus-cursor",
      )}
    >
      <Checkbox
        className={checkboxClass}
        checkIconStrokeWidth={2.5}
        checked={checked}
        onCheckedChange={(value) => onChange(value === true)}
      />
      <span
        className={cn(
          "min-w-0 flex-1 text-ui-base text-pretty [overflow-wrap:anywhere]",
          checked ? "text-foreground" : "text-foreground-subtle",
        )}
      >
        <Highlight text={title} words={words} />
        {ownerName !== undefined ? (
          <span className="block text-ui-sm text-foreground-subtle">
            <Highlight text={ownerName} words={words} />
          </span>
        ) : null}
      </span>
      <time className="shrink-0 text-ui-sm tabular-nums text-foreground-subtle">{age}</time>
    </label>
  );
}

export function ProjectRow({
  testId,
  name,
  words,
  count,
  selected,
  focused,
  onSelect,
  checkbox,
}: {
  testId?: string;
  name: string;
  words: readonly string[];
  count: number;
  selected: boolean;
  focused: boolean;
  onSelect(): void;
  /** Tidak ada untuk "Semua project" dan "Tanpa project". */
  checkbox?: { testId: string; label: string; onChange(checked: boolean): void };
}) {
  return (
    <div
      className={cn(
        "flex items-center rounded-lg",
        selected ? "fungu-focus-selected" : "hover:bg-surface-hover",
      )}
    >
      {checkbox ? (
        <label
          data-testid={checkbox.testId}
          data-state={focused ? "checked" : "unchecked"}
          className="grid size-9 shrink-0 cursor-pointer place-items-center"
        >
          <Checkbox
            className={checkboxClass}
            checkIconStrokeWidth={2.5}
            aria-label={checkbox.label}
            checked={focused}
            onCheckedChange={(value) => checkbox.onChange(value === true)}
          />
        </label>
      ) : null}
      <button
        type="button"
        data-testid={testId}
        aria-pressed={selected}
        className={cn(
          "flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg py-1.5 pr-2.5 text-left",
          !checkbox && "pl-2.5",
        )}
        onClick={onSelect}
      >
        <span
          className={cn(
            "min-w-0 flex-1 text-ui-base [overflow-wrap:anywhere]",
            focused || selected ? "text-foreground" : "text-foreground-subtle",
            selected && "font-semibold",
          )}
        >
          <Highlight text={name} words={words} />
        </span>
        <span className="text-ui-sm tabular-nums text-foreground-subtle">{count || ""}</span>
      </button>
    </div>
  );
}
