import { memo, type CSSProperties, type ReactNode } from "react";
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
 * Cards drawn on the project map (K-72, T-179; canvas engine T-173; cards T-183;
 * legacy skin T-187): the root, one card per project, one card per chat, the
 * `+N chat lainnya` card, plus the toolbar chips and canvas controls.
 *
 * The skin follows the legacy Fungu canvas (K-74): a 2 px status-colored border,
 * a 10% tint of that color over the node surface, solid status pills and count
 * badges, and the dashed `+N` card. All visual rules live in `map-theme.css`;
 * this file only carries the markup and the Fungu palette variables.
 *
 * Interaction lives on the canvas (event delegation, like the legacy
 * `Kanvas.tsx`): a card only carries `data-map-node` / `data-map-key`, the
 * invisible resize handles carry `data-resize-side`, and the canvas decides
 * between select, drag and resize. The map theme follows the app `.dark` class.
 */

/**
 * Status colors, from the Fungu palette (same values in light and dark, like the
 * legacy `WARNA_STATUS`). `--fungu-ask` is the amber for "butuh kamu".
 */
export const AMBER = "--fungu-ask";

export const STATUS_COLOR: Record<MapTaskStatus, string> = {
  attention: `var(${AMBER})`,
  failed: "var(--fungu-err)",
  running: "var(--fungu-run)",
  waiting: "var(--fungu-idle)",
  draft: "var(--fungu-idle)",
  idle: "var(--fungu-idle)",
  done: "var(--fungu-done)",
};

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
      className="fungu-card fungu-card-root select-none"
      style={{ left: x, top: y, width: w, height: h }}
    >
      <div className="fungu-card-title">
        <ZCodeStartupLogoBadge size="titlebar" animated={false} />
        <b className="fungu-card-name" title={title}>
          {title}
        </b>
      </div>
      <div className="fungu-card-root-summary">{summary}</div>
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
  onEdit,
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
  /** Opens the upstream project editor (T-181); hidden for the unassigned branch. */
  onEdit?(): void;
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
        "fungu-card fungu-card-project select-none",
        !expanded && "fungu-card-collapsed",
        !project.online && "fungu-card-offline",
      )}
      style={{ left: x, top: y, width: w, height: h }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onToggle();
      }}
    >
      <div className="fungu-card-title">
        <button
          type="button"
          data-no-drag="true"
          aria-label={toggleLabel}
          aria-expanded={expanded}
          className="fungu-toggle"
          onClick={(event) => {
            event.stopPropagation();
            onToggle();
          }}
        >
          {expanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
        </button>
        <span className="fungu-card-name">{name}</span>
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
            className="fungu-done-chip"
          >
            ✓ {project.doneCount}
          </button>
        ) : null}
        <span className="fungu-counts">
          {MAP_BADGED_STATUSES.filter((status) => counts[status]).map((status) => (
            <span
              key={status}
              className="fungu-count"
              style={{ background: STATUS_COLOR[status] }}
              title={intl.formatMessage({ id: `map.status.${status}` })}
            >
              {counts[status]}
            </span>
          ))}
        </span>
        {/* Legacy groups kept their row action here (T-090). T-184 grows this into the
            card menu; T-181 only needs the way into the project editor. */}
        {onEdit ? (
          <span className="fungu-card-actions">
            <button
              type="button"
              data-no-drag="true"
              data-testid="project-map-edit-project"
              className="fungu-card-icon"
              title={intl.formatMessage({ id: "map.editProject" })}
              aria-label={intl.formatMessage({ id: "map.editProject" })}
              onClick={(event) => {
                event.stopPropagation();
                onEdit();
              }}
            >
              <Pencil className="size-3" />
            </button>
          </span>
        ) : null}
      </div>
      <div className="fungu-card-bar">
        {bars.map((status) => (
          <span
            key={status}
            className="fungu-card-bar-part"
            style={{
              width: `${((counts[status] ?? 0) / total) * 100}%`,
              backgroundColor: STATUS_COLOR[status],
            }}
          />
        ))}
      </div>
      <div className="fungu-card-sub">
        <span className="shrink-0">
          {intl.formatMessage({ id: "map.chats" }, { count: project.totalChats })}
        </span>
        {folder ? (
          <span className="min-w-0 truncate" title={project.primaryPath}>
            · {folder}
          </span>
        ) : null}
        {project.rootMissing ? (
          <span className="fungu-danger min-w-0 shrink-0 truncate" title={project.primaryPath}>
            · {intl.formatMessage({ id: "map.folderMissing" })}
          </span>
        ) : !project.online ? (
          <span className="shrink-0">· {intl.formatMessage({ id: "map.offline" })}</span>
        ) : null}
      </div>
      {preview && preview.bars.length ? (
        <>
          <div className="fungu-embed">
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
          <div className="fungu-embed-cap">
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
        "fungu-card fungu-card-task select-none",
        attention && "fungu-attention",
        active && "fungu-open",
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
        <span className="fungu-status-dot" style={{ backgroundColor: color }} aria-hidden="true" />
        <span className="fungu-card-name">{task.title}</span>
        {task.goalTokens !== undefined ? (
          <span className="fungu-mini shrink-0 tabular-nums">
            {intl.formatMessage(
              { id: "map.tokens" },
              { tokens: formatTokenCount(task.goalTokens) },
            )}
          </span>
        ) : null}
        {task.pinned ? (
          <Star
            className="fungu-star size-2.5 shrink-0 fill-current"
            aria-label={intl.formatMessage({ id: "map.pinned" })}
          />
        ) : null}
        {pill ? (
          <span className="fungu-pill">
            {intl.formatMessage({ id: `map.status.${task.status}` })}
          </span>
        ) : active ? (
          <span className="fungu-open-tag">{intl.formatMessage({ id: "map.openTag" })}</span>
        ) : null}
      </span>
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
      ) : detail.kind !== "none" ? (
        <span className={cn("fungu-card-detail", detail.kind === "error" && "fungu-danger")}>
          {detail.text}
        </span>
      ) : (
        <span className="fungu-card-meta">
          {time ? <span className="shrink-0">{time}</span> : null}
          {folder ? (
            <span className="fungu-mini min-w-0 truncate" title={task.workspacePath}>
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
      className="fungu-card fungu-card-more select-none"
      style={{ left: x, top: y, width: w, height: h }}
    >
      <span className="shrink-0">＋</span>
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
    <button type="button" aria-pressed={active} onClick={onClick} className="fungu-chip">
      {dotColor ? (
        <span className="fungu-chip-dot" style={{ backgroundColor: dotColor }} aria-hidden="true" />
      ) : null}
      {label}
      {count ? <span className="fungu-chip-count">{count}</span> : null}
    </button>
  );
}

export function LegendItem({ status, label }: { status: MapTaskStatus; label: string }) {
  return (
    <span className="fungu-legend-item">
      <span
        className="fungu-legend-dot"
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
        className="fungu-control"
        onClick={onClick}
      >
        {children}
      </button>
    </ControlHintTooltip>
  );
}
