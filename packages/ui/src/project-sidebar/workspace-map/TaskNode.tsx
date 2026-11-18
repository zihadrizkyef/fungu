import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { Archive, Pencil, Star, Trash2 } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { formatTaskRelativeTime } from "@/lib/taskListItemPresentation.js";
import type { MapProject, MapTask } from "./model.js";
import { folderChipOf, formatTokenCount, isPlaceholderTitle, taskDetailOf } from "./cards.js";
import type { MapDetail } from "./detail-level.js";
import { validMapName } from "./node-actions.js";
import {
  CardMenuButton,
  FolderChip,
  HoverActions,
  ResizeHandles,
  STATUS_COLOR,
  type HoverAction,
  type MapTaskActions,
} from "./card-parts.js";
import { useTitleReveal } from "./useTitleReveal.js";

/**
 * Chat card (T-193, split out of `WorkspaceNodes.tsx`), anatomy of the legacy
 * `KartuNode`: a status pill for every status, a dim and italic title while the chat
 * has none (the real one fades in when it arrives), a finished chat dimmed to 0.6, the
 * draft row and the detail row together, and a bottom row with time, folder chip (path
 * tooltip) and the hover icons (archive, delete).
 *
 * T-186: the detail/draft rows, chips, time and hover icons follow the zoom level
 * (`detail`); the card is memoised against a stable action bundle so a camera move
 * does not re-render every chat.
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
  detail,
  entering,
  actions,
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
  /** Which parts of the card this zoom level draws (T-186). */
  detail: MapDetail;
  /** First time this card is drawn: play the appearance animation. */
  entering: boolean;
  actions: MapTaskActions;
}) {
  const { intl } = useZCodeIntl();
  const color = STATUS_COLOR[task.status];
  const attention = task.status === "attention";
  const detailRow = detail.rows ? taskDetailOf(task) : null;
  const folder = detail.chips ? folderChipOf(task, project) : null;
  const time =
    detail.time && task.lastActivityAt > 0 ? formatTaskRelativeTime(task.lastActivityAt, intl) : "";
  const untitled = isPlaceholderTitle(task.title);
  const reveal = useTitleReveal(task.title);
  const title = untitled ? intl.formatMessage({ id: "map.untitled" }) : task.title;
  const actions_: HoverAction[] = detail.hoverActions
    ? [
        {
          id: "archive",
          label: intl.formatMessage({ id: "map.action.archive" }),
          icon: <Archive className="size-3.5" />,
          onClick: () => actions.archive(nodeKey),
        },
        {
          id: "delete",
          label: intl.formatMessage({ id: "map.action.delete" }),
          icon: <Trash2 className="size-3.5" />,
          danger: true,
          onClick: () => actions.delete(nodeKey),
        },
      ]
    : [];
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
        entering && "fungu-card-enter",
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
        actions.open(task);
      }}
    >
      <span className="fungu-card-title">
        {renaming ? (
          <RenameField
            initial={task.title}
            onCommit={(next) => actions.rename(nodeKey, next)}
            onCancel={actions.renameCancel}
          />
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
        {renaming ? null : (
          <CardMenuButton
            label={intl.formatMessage({ id: "map.cardMenu" }, { name: title })}
            onMenu={(x, y) => actions.menu(nodeKey, x, y)}
          />
        )}
      </span>
      {/* Legacy order (`KartuNode.tsx:333-340`): summary, then the info row, then the draft
          marker — all three visible at once when the chat has them. */}
      {detailRow && detailRow.kind !== "none" ? (
        <span className={cn("fungu-card-detail", detailRow.kind === "error" && "fungu-danger")}>
          {detailRow.text}
        </span>
      ) : null}
      <div className="fungu-card-info">
        {detail.chips && tokens !== undefined ? (
          <span className="fungu-mini shrink-0 tabular-nums">
            {intl.formatMessage({ id: "map.tokens" }, { tokens: formatTokenCount(tokens) })}
          </span>
        ) : null}
        {folder ? <FolderChip label={folder} path={task.workspacePath} /> : null}
        {time ? <span className="fungu-time">{time}</span> : null}
        {renaming ? null : <HoverActions actions={actions_} />}
      </div>
      {detail.rows && draftAt !== null ? (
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
 *
 * Shared with the group card (T-174), which renames inline the same way.
 */
export function RenameField({
  initial,
  fresh = false,
  onCommit,
  onCancel,
}: {
  initial: string;
  /** A just-created node: Esc throws it away ("batal"); otherwise Esc goes back ("kembali"). */
  fresh?: boolean;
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
        {intl.formatMessage({ id: fresh ? "map.renameCancel" : "map.renameBack" })}
      </span>
    </>
  );
}
