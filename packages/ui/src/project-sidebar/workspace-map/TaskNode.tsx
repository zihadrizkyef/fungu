import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { Archive, Pencil, Star, Trash2 } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { formatTaskRelativeTime } from "@/lib/taskListItemPresentation.js";
import type { MapProject, MapTask } from "./model.js";
import { folderChipOf, formatTokenCount, isPlaceholderTitle, taskDetailOf } from "./cards.js";
import { validMapName } from "./node-actions.js";
import {
  CardMenuButton,
  FolderChip,
  HoverActions,
  ResizeHandles,
  STATUS_COLOR,
  type HoverAction,
} from "./card-parts.js";
import { useTitleReveal } from "./useTitleReveal.js";

/**
 * Chat card (T-193, split out of `WorkspaceNodes.tsx`), anatomy of the legacy
 * `KartuNode`: a status pill for every status, a dim and italic title while the chat
 * has none (the real one fades in when it arrives), a finished chat dimmed to 0.6, the
 * draft row and the detail row together, and a bottom row with time, folder chip (path
 * tooltip) and the hover icons (archive, delete).
 */
export const TaskNode = memo(function TaskNode({
  nodeKey,
  task,
  project,
  draftAt,
  tokens,
  x,
  y,
  w,
  h,
  active,
  selected,
  renaming,
  menuLabel,
  onOpen,
  onMenu,
  onArchive,
  onDelete,
  onRename,
  onRenameCancel,
}: {
  nodeKey: string;
  task: MapTask;
  project: MapProject | null;
  /** When the unsent composer draft was last touched (T-183); null when there is none. */
  draftAt: number | null;
  /** Total tokens of the chat when known (usage db, else the goal's own count). */
  tokens: number | undefined;
  x: number;
  y: number;
  w: number;
  h: number;
  active: boolean;
  selected: boolean;
  /** Inline rename in progress (T-184): the title becomes an input. */
  renaming: boolean;
  menuLabel: string;
  onOpen(task: MapTask): void;
  onMenu(x: number, y: number): void;
  onArchive(): void;
  onDelete(): void;
  onRename(title: string): void;
  onRenameCancel(): void;
}) {
  const { intl } = useZCodeIntl();
  const color = STATUS_COLOR[task.status];
  const attention = task.status === "attention";
  const detail = taskDetailOf(task);
  const folder = folderChipOf(task, project);
  const time = task.lastActivityAt > 0 ? formatTaskRelativeTime(task.lastActivityAt, intl) : "";
  const untitled = isPlaceholderTitle(task.title);
  const reveal = useTitleReveal(task.title);
  const title = untitled ? intl.formatMessage({ id: "map.untitled" }) : task.title;
  const actions: HoverAction[] = [
    {
      id: "archive",
      label: intl.formatMessage({ id: "map.action.archive" }),
      icon: <Archive className="size-3.5" />,
      onClick: onArchive,
    },
    {
      id: "delete",
      label: intl.formatMessage({ id: "map.action.delete" }),
      icon: <Trash2 className="size-3.5" />,
      danger: true,
      onClick: onDelete,
    },
  ];
  return (
    <div
      role="button"
      tabIndex={0}
      data-map-node="true"
      data-map-key={nodeKey}
      data-kind="task"
      data-status={task.status}
      data-selected={selected ? "true" : undefined}
      data-testid="project-map-task"
      aria-current={active ? "true" : undefined}
      title={renaming ? undefined : title}
      className={cn(
        "fungu-card fungu-card-task select-none",
        attention && "fungu-attention",
        active && "fungu-open",
        renaming && "fungu-editing",
      )}
      style={
        {
          left: x,
          top: y,
          width: w,
          height: h,
          "--c": color,
        } as CSSProperties
      }
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onOpen(task);
      }}
    >
      <span className="fungu-card-title">
        {renaming ? (
          <RenameField initial={task.title} onCommit={onRename} onCancel={onRenameCancel} />
        ) : (
          <span
            // A new key restarts the fade when the automatic title arrives.
            key={reveal ? `title-${task.title}` : undefined}
            data-map-title="true"
            title={intl.formatMessage({ id: "map.renameHint" })}
            className={cn(
              "fungu-card-name",
              untitled && "fungu-untitled",
              reveal && "fungu-title-reveal",
            )}
          >
            {title}
          </span>
        )}
        {task.pinned ? (
          <Star
            className="fungu-star size-2.5 shrink-0 fill-current"
            aria-label={intl.formatMessage({ id: "map.pinned" })}
          />
        ) : null}
        {renaming ? null : (
          <span className="fungu-pill">
            {intl.formatMessage({ id: `map.status.${task.status}` })}
          </span>
        )}
        {renaming ? null : <CardMenuButton label={menuLabel} onMenu={onMenu} />}
      </span>
      {/* Legacy order (`KartuNode.tsx:333-340`): summary, then the info row, then the draft
          marker — all three visible at once when the chat has them. */}
      {detail.kind !== "none" ? (
        <span className={cn("fungu-card-detail", detail.kind === "error" && "fungu-danger")}>
          {detail.text}
        </span>
      ) : null}
      <div className="fungu-card-info">
        {tokens !== undefined ? (
          <span className="fungu-mini shrink-0 tabular-nums">
            {intl.formatMessage({ id: "map.tokens" }, { tokens: formatTokenCount(tokens) })}
          </span>
        ) : null}
        {folder ? <FolderChip label={folder} path={task.workspacePath} /> : null}
        {time ? <span className="fungu-time">{time}</span> : null}
        {renaming ? null : <HoverActions actions={actions} />}
      </div>
      {draftAt !== null ? (
        <span className="fungu-draft">
          <Pencil className="size-2.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {intl.formatMessage(
              { id: "map.draftAt" },
              { time: formatTaskRelativeTime(draftAt, intl) },
            )}
          </span>
        </span>
      ) : null}
      {renaming ? null : <ResizeHandles />}
    </div>
  );
});

/**
 * Inline title editor (T-184, legacy `IsianNama`): Enter saves, Esc cancels, blur
 * saves only when the name is valid. An empty or over-long name turns the field red
 * and keeps it open on Enter (T-194), matching `KartuNode.tsx:111-124`; blurring an
 * invalid field falls back to the old name instead of trapping the user.
 */
function RenameField({
  initial,
  onCommit,
  onCancel,
}: {
  initial: string;
  onCommit(title: string): void;
  onCancel(): void;
}) {
  const { intl } = useZCodeIntl();
  const [text, setText] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  const done = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    if (commit) onCommit(text);
    else onCancel();
  };
  const save = () => {
    if (validMapName(text) === null) {
      setInvalid(true);
      inputRef.current?.focus();
      return;
    }
    finish(true);
  };
  return (
    <>
      <input
        ref={inputRef}
        className={cn("fungu-rename", invalid && "fungu-rename-invalid")}
        data-testid="project-map-rename"
        data-no-drag="true"
        autoComplete="off"
        aria-invalid={invalid || undefined}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setInvalid(false);
        }}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onBlur={() => finish(validMapName(text) !== null)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") {
            event.preventDefault();
            save();
          } else if (event.key === "Escape") {
            event.preventDefault();
            finish(false);
          }
        }}
      />
      <span className="fungu-rename-hint">
        <kbd>Enter</kbd> {intl.formatMessage({ id: "map.renameSave" })} · <kbd>Esc</kbd>{" "}
        {intl.formatMessage({ id: "map.renameCancel" })}
      </span>
    </>
  );
}
