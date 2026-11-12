import { memo, type ReactNode } from "react";
import { ChevronDown, ChevronRight, Pencil, Star } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { ControlHintTooltip } from "@/ControlHintTooltip.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { ZCodeStartupLogoBadge } from "@/root/RootStartupLoading.js";
import { formatTaskRelativeTime } from "@/lib/taskListItemPresentation.js";
import {
  MAP_BADGED_STATUSES,
  MAP_PILLED_STATUSES,
  type MapProject,
  type MapTask,
  type MapTaskStatus,
} from "./model.js";
import { basenameOfPath, folderChipOf, formatTokenCount, taskDetailOf } from "./cards.js";
import { previewLayout } from "./preview.js";
import { RESIZE_SIDES, type ResizeSide } from "./resize.js";

/**
 * Cards drawn on the project map (K-72, T-179; canvas engine T-173; cards T-183): the
 * root, one card per project, one card per chat, the `+N chat lainnya` card, plus the
 * toolbar chips and canvas controls. Kept in a separate file from the canvas itself so
 * each file stays small.
 *
 * Interaction lives on the canvas (event delegation, like the legacy `Kanvas.tsx`):
 * a card only carries `data-map-node` / `data-map-key`, the invisible resize handles
 * carry `data-resize-side`, and the canvas decides between select, drag and resize.
 */

/**
 * Status colors, all upstream semantic tokens. `trajectory-tool-call` is the only
 * amber in the palette and already flips to #f59e0b in dark mode, which is exactly
 * the accent the mockup uses for "needs me", the open chat and a selected card.
 */
export const AMBER = "--color-trajectory-tool-call";

export const STATUS_COLOR: Record<MapTaskStatus, string> = {
  attention: `var(${AMBER})`,
  failed: "var(--color-destructive)",
  running: "var(--color-success)",
  waiting: "var(--color-idle-task)",
  draft: "var(--color-foreground-subtlest)",
  idle: "var(--color-foreground-subtlest)",
  done: "var(--color-foreground-subtlest)",
};

/**
 * Layout changes animate over 0.4 s (K-09); dragging and resizing disable the
 * transition through `group-data-[dragging=true]` on the canvas so the card follows
 * the pointer immediately.
 */
const CARD_TRANSITION =
  "transition-[left,top,width,height,border-color,box-shadow] duration-[400ms] ease-[cubic-bezier(0.65,0,0.35,1)] group-data-[dragging=true]:transition-none motion-reduce:transition-none";

function selectionShadow(selected: boolean): string | undefined {
  return selected
    ? `0 0 0 3px color-mix(in srgb, var(${AMBER}) 22%, transparent), 0 1px 2px rgb(0 0 0 / 0.04)`
    : undefined;
}

function attentionShadow(attention: boolean): string | undefined {
  return attention
    ? `0 0 0 3px color-mix(in srgb, var(${AMBER}) 13%, transparent), 0 1px 2px rgb(0 0 0 / 0.04)`
    : undefined;
}

const HANDLE_BASE = "absolute z-[2]";

/** Eight invisible handles (T-092): only the cursor changes, no border or icon. */
const HANDLE_CLASSES: Record<ResizeSide, string> = {
  e: "top-2.5 -right-[5px] bottom-2.5 w-2.5 cursor-ew-resize",
  w: "top-2.5 bottom-2.5 -left-[5px] w-2.5 cursor-ew-resize",
  s: "right-2.5 -bottom-[5px] left-2.5 h-2.5 cursor-ns-resize",
  n: "-top-[5px] right-2.5 left-2.5 h-2.5 cursor-ns-resize",
  se: "-right-1.5 -bottom-1.5 size-4 cursor-nwse-resize",
  nw: "-top-1.5 -left-1.5 size-4 cursor-nwse-resize",
  ne: "-top-1.5 -right-1.5 size-4 cursor-nesw-resize",
  sw: "-bottom-1.5 -left-1.5 size-4 cursor-nesw-resize",
};

export function ResizeHandles() {
  return RESIZE_SIDES.map((side) => (
    <span
      key={side}
      data-resize-side={side}
      aria-hidden="true"
      className={cn(HANDLE_BASE, HANDLE_CLASSES[side])}
    />
  ));
}

export const RootNode = memo(function RootNode({
  nodeKey,
  x,
  y,
  w,
  h,
  title,
  summary,
  selected,
}: {
  nodeKey: string;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  summary: string;
  selected: boolean;
}) {
  return (
    <div
      data-map-node="true"
      data-map-key={nodeKey}
      data-kind="root"
      data-selected={selected ? "true" : undefined}
      data-testid="project-map-root"
      className={cn(
        "absolute flex select-none flex-col justify-center gap-0.5 rounded-[10px] border-[1.5px] border-border bg-card px-3 py-2 shadow-sm",
        CARD_TRANSITION,
      )}
      style={{ left: x, top: y, width: w, height: h, boxShadow: selectionShadow(selected) }}
    >
      <div className="flex items-center gap-1.5">
        <ZCodeStartupLogoBadge size="titlebar" animated={false} />
        <b className="text-ui-base font-semibold text-foreground">{title}</b>
      </div>
      <div className="truncate text-[10.5px] tabular-nums text-foreground-subtlest">{summary}</div>
      <ResizeHandles />
    </div>
  );
});

export const ProjectNode = memo(function ProjectNode({
  nodeKey,
  project,
  x,
  y,
  w,
  h,
  expanded,
  selected,
  showDone,
  toggleLabel,
  onToggle,
  onToggleDone,
}: {
  nodeKey: string;
  project: MapProject;
  x: number;
  y: number;
  w: number;
  h: number;
  expanded: boolean;
  selected: boolean;
  showDone: boolean;
  toggleLabel: string;
  onToggle(): void;
  onToggleDone(): void;
}) {
  const { intl } = useZCodeIntl();
  const counts = project.tasks.reduce<Partial<Record<MapTaskStatus, number>>>((acc, task) => {
    acc[task.status] = (acc[task.status] ?? 0) + 1;
    return acc;
  }, {});
  const total = Math.max(1, project.tasks.length);
  const bars = (Object.keys(STATUS_COLOR) as MapTaskStatus[]).filter((status) => counts[status]);
  const name = project.unassigned ? intl.formatMessage({ id: "map.unassigned" }) : project.name;
  const folder = project.primaryPath ? basenameOfPath(project.primaryPath) : "";
  const preview = expanded ? null : previewLayout(project.tasks, { maxHeight: 42 });
  const doneChip = project.doneCount > 0 && !showDone;
  return (
    <div
      data-map-node="true"
      data-map-key={nodeKey}
      data-kind="project"
      data-selected={selected ? "true" : undefined}
      data-testid="project-map-project"
      role="button"
      tabIndex={0}
      aria-expanded={expanded}
      aria-label={name}
      className={cn(
        "absolute flex cursor-pointer select-none flex-col gap-1 rounded-[9px] border border-border bg-card px-2.5 py-1.5 text-left shadow-sm hover:border-border-hover",
        expanded ? "justify-center" : "justify-start",
        CARD_TRANSITION,
        !project.online && "opacity-60",
      )}
      style={{ left: x, top: y, width: w, height: h, boxShadow: selectionShadow(selected) }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onToggle();
      }}
    >
      <div className="flex min-w-0 shrink-0 items-center gap-1.5">
        <button
          type="button"
          data-no-drag="true"
          aria-label={toggleLabel}
          aria-expanded={expanded}
          className="flex size-3 shrink-0 cursor-pointer items-center justify-center text-foreground-subtlest hover:text-foreground"
          onClick={(event) => {
            event.stopPropagation();
            onToggle();
          }}
        >
          {expanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
        </button>
        <span className="min-w-0 flex-1 truncate text-ui-sm font-semibold text-foreground">
          {name}
        </span>
        {doneChip ? (
          <button
            type="button"
            data-no-drag="true"
            title={intl.formatMessage({ id: "map.doneChipHint" })}
            aria-label={intl.formatMessage(
              { id: "map.doneChipLabel" },
              { count: project.doneCount },
            )}
            onClick={(event) => {
              event.stopPropagation();
              onToggleDone();
            }}
            className="shrink-0 rounded-full border px-1.5 text-[10px] font-semibold tabular-nums"
            style={{
              color: "var(--color-success)",
              borderColor: "color-mix(in srgb, var(--color-success) 45%, transparent)",
              background: "color-mix(in srgb, var(--color-success) 12%, transparent)",
            }}
          >
            ✓ {project.doneCount}
          </button>
        ) : null}
        <span className="flex shrink-0 items-center gap-1.5">
          {MAP_BADGED_STATUSES.filter((status) => counts[status]).map((status) => (
            <span
              key={status}
              className="inline-flex items-center gap-0.5 text-[10px] font-semibold tabular-nums"
              style={{ color: STATUS_COLOR[status] }}
            >
              <span
                className="size-[5px] rounded-full"
                style={{ backgroundColor: STATUS_COLOR[status] }}
                aria-hidden="true"
              />
              {counts[status]}
            </span>
          ))}
        </span>
      </div>
      <div className="flex shrink-0 gap-0.5" style={{ height: 2 }}>
        {bars.map((status) => (
          <span
            key={status}
            className="h-full rounded-full opacity-90"
            style={{
              width: `${((counts[status] ?? 0) / total) * 100}%`,
              backgroundColor: STATUS_COLOR[status],
            }}
          />
        ))}
      </div>
      <div className="flex shrink-0 items-center gap-1 truncate text-[10px] tabular-nums text-foreground-subtlest">
        <span>{intl.formatMessage({ id: "map.chats" }, { count: project.totalChats })}</span>
        {folder ? (
          <span className="min-w-0 truncate" title={project.primaryPath}>
            · {folder}
          </span>
        ) : null}
        {project.rootMissing ? (
          <span
            className="shrink-0 font-semibold"
            style={{ color: "var(--color-destructive)" }}
            title={project.primaryPath}
          >
            · {intl.formatMessage({ id: "map.folderMissing" })}
          </span>
        ) : !project.online ? (
          <span className="shrink-0">· {intl.formatMessage({ id: "map.offline" })}</span>
        ) : null}
      </div>
      {preview && preview.bars.length ? (
        <>
          <div className="grid min-h-0 flex-1 place-items-center overflow-hidden rounded-md border border-border bg-background">
            <svg
              width={preview.width}
              height={preview.height}
              viewBox={`0 0 ${preview.width} ${preview.height}`}
              aria-hidden="true"
              data-testid="project-map-preview"
            >
              {preview.bars.map((bar) => (
                <rect
                  key={bar.key}
                  x={0}
                  y={bar.y}
                  width={preview.width}
                  height={bar.h}
                  rx={bar.h / 2}
                  fill={STATUS_COLOR[bar.status]}
                  opacity={0.85}
                />
              ))}
            </svg>
          </div>
          <div className="shrink-0 text-[10px] text-foreground-subtlest">
            {intl.formatMessage({ id: "map.previewCaption" }, { count: project.totalChats })}
          </div>
        </>
      ) : null}
      <ResizeHandles />
    </div>
  );
});

export const TaskNode = memo(function TaskNode({
  nodeKey,
  task,
  project,
  draftAt,
  x,
  y,
  w,
  h,
  active,
  selected,
  onOpen,
}: {
  nodeKey: string;
  task: MapTask;
  project: MapProject | null;
  /** When the unsent composer draft was last touched (T-183); null when there is none. */
  draftAt: number | null;
  x: number;
  y: number;
  w: number;
  h: number;
  active: boolean;
  selected: boolean;
  onOpen(task: MapTask): void;
}) {
  const { intl } = useZCodeIntl();
  const color = STATUS_COLOR[task.status];
  const attention = task.status === "attention";
  const detail = taskDetailOf(task);
  const folder = folderChipOf(task, project);
  const pill = MAP_PILLED_STATUSES.includes(task.status);
  const time = task.lastActivityAt > 0 ? formatTaskRelativeTime(task.lastActivityAt, intl) : "";
  const shadow = selected
    ? selectionShadow(selected)
    : attention
      ? attentionShadow(true)
      : active
        ? attentionShadow(true)
        : undefined;
  return (
    <button
      type="button"
      data-map-node="true"
      data-map-key={nodeKey}
      data-kind="task"
      data-selected={selected ? "true" : undefined}
      data-testid="project-map-task"
      aria-current={active ? "true" : undefined}
      title={task.title}
      className={cn(
        "absolute flex select-none flex-col justify-center gap-0.5 rounded-[8px] border bg-card px-2.5 py-1.5 text-left shadow-sm",
        attention || active
          ? "border-[color:var(--color-trajectory-tool-call)]"
          : "border-border hover:border-border-hover",
        CARD_TRANSITION,
      )}
      style={{
        left: x,
        top: y,
        width: w,
        height: h,
        boxShadow: shadow,
        ...(attention
          ? {
              background:
                "color-mix(in srgb, var(--color-trajectory-tool-call) 7%, var(--color-card))",
            }
          : {}),
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onOpen(task);
      }}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span
          className="size-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1 truncate text-ui-sm text-foreground">{task.title}</span>
        {task.goalTokens !== undefined ? (
          <span className="shrink-0 rounded-full bg-tag/50 px-1.5 text-[9.5px] tabular-nums text-foreground-subtle">
            {intl.formatMessage(
              { id: "map.tokens" },
              { tokens: formatTokenCount(task.goalTokens) },
            )}
          </span>
        ) : null}
        {task.pinned ? (
          <Star
            className="size-2.5 shrink-0 fill-current"
            style={{ color: `var(${AMBER})` }}
            aria-label={intl.formatMessage({ id: "map.pinned" })}
          />
        ) : null}
        {pill ? (
          <span
            className="shrink-0 rounded-full px-1.5 text-[10px] font-semibold"
            style={{
              color,
              backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
            }}
          >
            {intl.formatMessage({ id: `map.status.${task.status}` })}
          </span>
        ) : active ? (
          <span
            className="shrink-0 text-[9.5px] font-semibold uppercase tracking-[0.02em]"
            style={{ color: `var(${AMBER})` }}
          >
            {intl.formatMessage({ id: "map.openTag" })}
          </span>
        ) : null}
      </span>
      {draftAt !== null ? (
        <span className="flex min-w-0 items-center gap-1 text-[10px] text-foreground-subtlest">
          <Pencil className="size-2.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {intl.formatMessage(
              { id: "map.draftAt" },
              { time: formatTaskRelativeTime(draftAt, intl) },
            )}
          </span>
        </span>
      ) : detail.kind !== "none" ? (
        <span
          className={cn(
            "truncate text-[10px]",
            detail.kind === "error"
              ? "text-[color:var(--color-destructive)]"
              : "text-foreground-subtle",
          )}
        >
          {detail.text}
        </span>
      ) : (
        <span className="flex min-w-0 items-center gap-1 text-[10px] tabular-nums text-foreground-subtlest">
          {time ? <span className="shrink-0">{time}</span> : null}
          {folder ? (
            <span
              className="min-w-0 truncate rounded-full bg-tag/50 px-1.5"
              title={task.workspacePath}
            >
              {folder}
            </span>
          ) : null}
        </span>
      )}
      <ResizeHandles />
    </button>
  );
});

/** Chat-column card that collects everything past `MAP_CHAT_LIMIT` (legacy `+N lainnya`). */
export const MoreNode = memo(function MoreNode({
  nodeKey,
  x,
  y,
  w,
  h,
  count,
}: {
  nodeKey: string;
  x: number;
  y: number;
  w: number;
  h: number;
  count: number;
}) {
  const { intl } = useZCodeIntl();
  return (
    <div
      data-map-node="true"
      data-map-key={nodeKey}
      data-kind="more"
      data-testid="project-map-more"
      role="note"
      title={intl.formatMessage({ id: "map.moreHint" })}
      className={cn(
        "absolute flex select-none items-center gap-1.5 rounded-[8px] border border-dashed border-border bg-card/60 px-2.5 text-ui-sm text-foreground-subtle",
        CARD_TRANSITION,
      )}
      style={{ left: x, top: y, width: w, height: h }}
    >
      <span className="shrink-0 text-foreground-subtlest">＋</span>
      <span className="min-w-0 truncate">
        {intl.formatMessage({ id: "map.moreChats" }, { count })}
      </span>
    </div>
  );
});

export function FilterChip({
  active,
  label,
  count,
  dotColor,
  onClick,
}: {
  active: boolean;
  label: string;
  count?: number;
  dotColor?: string;
  onClick(): void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex h-[25px] shrink-0 items-center gap-1.5 rounded-md px-2 text-ui-xs transition-colors",
        active
          ? "bg-selected font-semibold text-foreground"
          : "text-foreground-subtle hover:bg-hover hover:text-foreground",
      )}
    >
      {dotColor ? (
        <span
          className="size-1.5 rounded-full"
          style={{ backgroundColor: dotColor }}
          aria-hidden="true"
        />
      ) : null}
      {label}
      {count ? (
        <span className="font-medium tabular-nums text-foreground-subtlest">{count}</span>
      ) : null}
    </button>
  );
}

export function LegendItem({ status, label }: { status: MapTaskStatus; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span
        className="size-[5px] rounded-full"
        style={{ backgroundColor: STATUS_COLOR[status] }}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

export function CanvasButton({
  label,
  children,
  disabled,
  onClick,
}: {
  label: string;
  children: ReactNode;
  disabled?: boolean;
  onClick(): void;
}) {
  return (
    <ControlHintTooltip title={label}>
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        className="flex size-[26px] items-center justify-center rounded-md text-[14px] text-foreground-subtle hover:bg-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
        onClick={onClick}
      >
        {children}
      </button>
    </ControlHintTooltip>
  );
}
