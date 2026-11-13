import { memo, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronDown, ChevronRight, MoreHorizontal, Pencil, Star } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { ControlHintTooltip } from "@/ControlHintTooltip.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { ZCodeStartupLogoBadge } from "@/root/RootStartupLoading.js";
import { formatTaskRelativeTime } from "@/lib/taskListItemPresentation.js";
import {
  MAP_BADGED_STATUSES,
  MAP_PILLED_STATUSES,
  wirePath,
  type MapEdge,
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

type WireBox = { x: number; y: number; w: number; h: number };

/** Curves with arrowheads from each parent to its children, drawn under the cards. */
export function MapWires({
  edges,
  boxes,
}: {
  edges: readonly MapEdge[];
  boxes: ReadonlyMap<string, WireBox>;
}) {
  return (
    <svg
      className="pointer-events-none absolute left-0 top-0 overflow-visible"
      width={1}
      height={1}
      aria-hidden="true"
    >
      <defs>
        <marker
          id="fungu-map-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <path d="M0,0 L10,5 L0,10 z" className="fungu-edge-arrow" />
        </marker>
      </defs>
      {edges.map((edge) => {
        const from = boxes.get(edge.from);
        const to = boxes.get(edge.to);
        if (!from || !to) return null;
        return (
          <path
            key={`${edge.from}>${edge.to}`}
            d={wirePath(from, to)}
            className="fungu-edge"
            markerEnd="url(#fungu-map-arrow)"
          />
        );
      })}
    </svg>
  );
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
  menuLabel,
  onToggle,
  onDoneChip,
  onMenu,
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
  /** Accessible name of the ⋯ button ("Aksi untuk <nama>"). */
  menuLabel: string;
  onToggle(): void;
  /** The `✓ N` chip opens the panel on the Beres tab (T-184). */
  onDoneChip(): void;
  /** Opens the card menu at the button's screen position (T-184). */
  onMenu(x: number, y: number): void;
}) {
  const { intl } = useZCodeIntl();
  const counts = project.tasks.reduce<Partial<Record<MapTaskStatus, number>>>((acc, task) => {
    acc[task.status] = (acc[task.status] ?? 0) + 1;
    return acc;
  }, {});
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
        <span className="fungu-card-name">{name}</span>
        {project.pinned ? (
          <Star
            className="fungu-star size-2.5 shrink-0 fill-current"
            aria-label={intl.formatMessage({ id: "map.pinned" })}
          />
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
              onDoneChip();
            }}
            className="fungu-done-chip"
          >
            ✓ {project.doneCount}
          </button>
        ) : null}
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
        {/* Legacy groups kept their row action here (T-090); T-184 turns it into the
            card menu so "Ubah proyek" and the rest of the management actions share
            one entry point instead of two icons. */}
        <span className="fungu-card-actions">
          <button
            type="button"
            data-no-drag="true"
            data-testid="project-map-card-menu"
            className="fungu-card-icon"
            title={menuLabel}
            aria-label={menuLabel}
            aria-haspopup="menu"
            onClick={(event) => {
              event.stopPropagation();
              const rect = event.currentTarget.getBoundingClientRect();
              onMenu(rect.left, rect.bottom + 4);
            }}
          >
            <MoreHorizontal className="size-3.5" />
          </button>
        </span>
      </div>
      {/* Bottom row of the legacy group card (`kan-info`): the working folder as a chip. */}
      <div className="fungu-card-info">
        {project.rootMissing ? (
          <span className="fungu-mini fungu-mini-missing" title={project.primaryPath}>
            {intl.formatMessage({ id: "map.folderMissing" })}
          </span>
        ) : folder ? (
          <span className="fungu-mini" title={project.primaryPath}>
            {folder}
          </span>
        ) : null}
        {!project.online ? (
          <span className="fungu-mini">{intl.formatMessage({ id: "map.offline" })}</span>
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
  onRename(title: string): void;
  onRenameCancel(): void;
}) {
  const { intl } = useZCodeIntl();
  const color = STATUS_COLOR[task.status];
  const attention = task.status === "attention";
  const detail = taskDetailOf(task);
  const folder = folderChipOf(task, project);
  const pill = MAP_PILLED_STATUSES.includes(task.status);
  const time = task.lastActivityAt > 0 ? formatTaskRelativeTime(task.lastActivityAt, intl) : "";
  return (
    <div
      role="button"
      tabIndex={0}
      data-map-node="true"
      data-map-key={nodeKey}
      data-kind="task"
      data-selected={selected ? "true" : undefined}
      data-testid="project-map-task"
      aria-current={active ? "true" : undefined}
      title={renaming ? undefined : task.title}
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
        <span className="fungu-status-dot" style={{ backgroundColor: color }} aria-hidden="true" />
        {renaming ? (
          <RenameField initial={task.title} onCommit={onRename} onCancel={onRenameCancel} />
        ) : (
          <span className="fungu-card-name">{task.title}</span>
        )}
        {tokens !== undefined ? (
          <span className="fungu-mini shrink-0 tabular-nums">
            {intl.formatMessage(
              { id: "map.tokens" },
              { tokens: formatTokenCount(tokens) },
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
        {renaming ? null : (
          <span className="fungu-card-actions">
            <button
              type="button"
              data-no-drag="true"
              data-testid="project-map-card-menu"
              className="fungu-card-icon"
              title={menuLabel}
              aria-label={menuLabel}
              aria-haspopup="menu"
              onClick={(event) => {
                event.stopPropagation();
                const rect = event.currentTarget.getBoundingClientRect();
                onMenu(rect.left, rect.bottom + 4);
              }}
            >
              <MoreHorizontal className="size-3.5" />
            </button>
          </span>
        )}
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
    </div>
  );
});

/**
 * Inline title editor (T-184): Enter saves, Esc cancels, blur saves — the legacy
 * `kan-edit` behaviour. Pointer events stay inside the input so the canvas does not
 * start a drag or a selection while the user is typing.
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
  const [text, setText] = useState(initial);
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
  return (
    <input
      ref={inputRef}
      className="fungu-rename"
      data-testid="project-map-rename"
      data-no-drag="true"
      autoComplete="off"
      value={text}
      onChange={(event) => setText(event.target.value)}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onBlur={() => finish(true)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") {
          event.preventDefault();
          finish(true);
        } else if (event.key === "Escape") {
          event.preventDefault();
          finish(false);
        }
      }}
    />
  );
}

/** Chat-column card that collects everything past `MAP_CHAT_LIMIT` (legacy `+N lainnya`). */
export const MoreNode = memo(function MoreNode({
  nodeKey,
  x,
  y,
  w,
  h,
  count,
  hint,
  openLabel,
  onOpen,
}: {
  nodeKey: string;
  x: number;
  y: number;
  w: number;
  h: number;
  count: number;
  hint: string;
  openLabel: string;
  /** Opens the project's chat list, where the folded chats live (T-184). */
  onOpen(): void;
}) {
  const { intl } = useZCodeIntl();
  return (
    <button
      type="button"
      data-map-node="true"
      data-map-key={nodeKey}
      data-kind="more"
      data-testid="project-map-more"
      aria-label={openLabel}
      title={`${intl.formatMessage({ id: "map.moreChats" }, { count })} · ${hint}`}
      className="fungu-card fungu-card-more select-none"
      style={{ left: x, top: y, width: w, height: h }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
      onDoubleClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <span className="shrink-0">＋</span>
      <span className="min-w-0 truncate">
        {intl.formatMessage({ id: "map.moreChats" }, { count })}
      </span>
    </button>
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
