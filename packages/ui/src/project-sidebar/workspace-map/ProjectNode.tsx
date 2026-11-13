import { memo } from "react";
import { ChevronDown, ChevronRight, Maximize2, MessageSquarePlus, Star } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { MAP_BADGED_STATUSES, type MapProject, type MapTaskStatus } from "./model.js";
import { basenameOfPath } from "./cards.js";
import { previewLayout } from "./preview.js";
import {
  CardMenuButton,
  FolderChip,
  HoverActions,
  ResizeHandles,
  STATUS_COLOR,
  type HoverAction,
} from "./card-parts.js";

/**
 * Project card (T-193, split out of `WorkspaceNodes.tsx`): name, status counts, `✓ N`
 * chip, fold toggle (only when the project has chats), folder chip with a path tooltip,
 * hover icons (new chat, focus) and, when folded, the mini tree of its chats.
 */
export const ProjectNode = memo(function ProjectNode({
  nodeKey,
  project,
  draftCount,
  x,
  y,
  w,
  h,
  expanded,
  selected,
  showDone,
  canCreateChat,
  toggleLabel,
  menuLabel,
  onToggle,
  onDoneChip,
  onMenu,
  onAddChat,
  onEnter,
}: {
  nodeKey: string;
  project: MapProject;
  /** Chats of this project that have an unsent composer draft. */
  draftCount: number;
  x: number;
  y: number;
  w: number;
  h: number;
  expanded: boolean;
  selected: boolean;
  showDone: boolean;
  /** The shell gave the map a create-chat handler. */
  canCreateChat: boolean;
  toggleLabel: string;
  /** Accessible name of the ⋯ button ("Aksi untuk <nama>"). */
  menuLabel: string;
  onToggle(): void;
  /** The `✓ N` chip opens the panel on the Beres tab (T-184). */
  onDoneChip(): void;
  /** Opens the card menu at the button's screen position (T-184). */
  onMenu(x: number, y: number): void;
  onAddChat(): void;
  onEnter(): void;
}) {
  const { intl } = useZCodeIntl();
  const counts = project.tasks.reduce<Partial<Record<MapTaskStatus, number>>>((acc, task) => {
    acc[task.status] = (acc[task.status] ?? 0) + 1;
    return acc;
  }, {});
  const name = project.unassigned ? intl.formatMessage({ id: "map.unassigned" }) : project.name;
  const folder = project.primaryPath ? basenameOfPath(project.primaryPath) : "";
  const hasChats = project.tasks.length > 0;
  const preview = expanded ? null : previewLayout(project.tasks);
  const doneChip = project.doneCount > 0 && !showDone;
  const actions: HoverAction[] = [];
  if (canCreateChat) {
    actions.push({
      id: "add-chat",
      label: intl.formatMessage({ id: "map.action.newChat" }),
      icon: <MessageSquarePlus className="size-3.5" />,
      onClick: onAddChat,
    });
  }
  actions.push({
    id: "focus",
    label: intl.formatMessage({ id: "map.action.focus" }),
    icon: <Maximize2 className="size-3.5" />,
    onClick: onEnter,
  });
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
        {hasChats ? (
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
        ) : null}
        <CardMenuButton label={menuLabel} onMenu={onMenu} />
      </div>
      {/* Bottom row of the legacy group card (`kan-info`): folder chip left, icons right. */}
      <div className="fungu-card-info">
        {project.rootMissing ? (
          <FolderChip
            label={intl.formatMessage({ id: "map.folderMissing" })}
            path={project.primaryPath}
            missing
          />
        ) : folder ? (
          <FolderChip label={folder} path={project.primaryPath} />
        ) : null}
        {!project.online ? (
          <span className="fungu-mini">{intl.formatMessage({ id: "map.offline" })}</span>
        ) : null}
        <HoverActions actions={actions} />
      </div>
      {preview && preview.bars.length ? (
        <>
          <div className="fungu-embed">
            <svg
              width={preview.width}
              height={preview.height}
              viewBox={`0 0 ${preview.naturalWidth} ${preview.naturalHeight}`}
              aria-hidden="true"
              data-testid="project-map-preview"
            >
              {preview.wires.map((wire) => (
                <path
                  key={wire.key}
                  d={wire.d}
                  stroke="var(--fungu-edge)"
                  strokeWidth={1 / preview.scale}
                  fill="none"
                />
              ))}
              {preview.bars.map((bar) => (
                <rect
                  key={bar.key}
                  x={bar.x}
                  y={bar.y + bar.h * 0.3}
                  width={bar.w}
                  height={bar.h * 0.4}
                  rx={bar.h * 0.2}
                  fill={bar.status ? STATUS_COLOR[bar.status] : "var(--fungu-group)"}
                />
              ))}
            </svg>
          </div>
          <div className="fungu-embed-cap">
            {draftCount > 0
              ? intl.formatMessage(
                  { id: "map.previewCaptionDrafts" },
                  { count: project.totalChats, drafts: draftCount },
                )
              : intl.formatMessage({ id: "map.previewCaption" }, { count: project.totalChats })}
          </div>
        </>
      ) : null}
      <ResizeHandles />
    </div>
  );
});
