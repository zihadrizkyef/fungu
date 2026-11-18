import { memo } from "react";
import { ChevronDown, ChevronRight, Maximize2, MessageSquarePlus, Star } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { MAP_BADGED_STATUSES, type MapProject, type MapTaskStatus } from "./model.js";
import { basenameOfPath } from "./cards.js";
import type { MapDetail } from "./detail-level.js";
import { previewLayout } from "./preview.js";
import {
  CardMenuButton,
  FolderChip,
  HoverActions,
  ResizeHandles,
  STATUS_COLOR,
  type HoverAction,
  type MapProjectActions,
} from "./card-parts.js";
import { RenameField } from "./TaskNode.js";

/**
 * Project card (T-193, split out of `WorkspaceNodes.tsx`): name, status counts, `✓ N`
 * chip, fold toggle (only when the project has chats), folder chip with a path tooltip,
 * hover icons (new chat, focus) and, when folded, the mini tree of its chats.
 *
 * T-186: the mini tree, the chips and the hover icons follow the zoom level
 * (`detail`), and the card is memoised against stable action bundles so a camera move
 * does not re-render every project.
 */
export const ProjectNode = memo(function ProjectNode({
  nodeKey,
  project,
  drafts,
  hasChildren,
  x,
  y,
  w,
  h,
  expanded,
  selected,
  showDone,
  renaming = false,
  canCreateChat,
  detail,
  entering,
  actions,
}: {
  nodeKey: string;
  project: MapProject;
  /** Chats with an unsent composer draft: the caption counts them (T-193). */
  drafts: ReadonlyMap<string, number>;
  /** The project holds nested groups (T-174); the fold toggle needs them too. */
  hasChildren: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  expanded: boolean;
  selected: boolean;
  showDone: boolean;
  /** Inline rename in progress (F2, T-242): the name becomes an input, like a group card. */
  renaming?: boolean;
  /** The shell gave the map a create-chat handler. */
  canCreateChat: boolean;
  /** Which parts of the card this zoom level draws (T-186). */
  detail: MapDetail;
  /** First time this card is drawn: play the appearance animation. */
  entering: boolean;
  actions: MapProjectActions;
}) {
  const { intl } = useZCodeIntl();
  const counts = project.tasks.reduce<Partial<Record<MapTaskStatus, number>>>((acc, task) => {
    acc[task.status] = (acc[task.status] ?? 0) + 1;
    return acc;
  }, {});
  const name = project.unassigned ? intl.formatMessage({ id: "map.unassigned" }) : project.name;
  const folder = project.primaryPath ? basenameOfPath(project.primaryPath) : "";
  // `tasks` here is already filtered (done chats hidden, attention filter), and `totalChats`
  // is the unfiltered count. The fold toggle follows the legacy `punyaAnak`: a project that
  // has chats — or nested groups (T-174) — keeps its chevron even when a filter hides
  // every chat.
  const hasChats = project.totalChats > 0 || project.tasks.length > 0 || hasChildren;
  const preview = expanded || !detail.preview ? null : previewLayout(project.tasks);
  const draftCount = detail.preview
    ? project.tasks.filter((task) => drafts.has(task.id)).length
    : 0;
  const doneChip = project.doneCount > 0 && !showDone;
  const actions_: HoverAction[] = [];
  if (detail.hoverActions) {
    if (canCreateChat) {
      actions_.push({
        id: "add-chat",
        label: intl.formatMessage({ id: "map.action.newChat" }),
        icon: <MessageSquarePlus className="size-3.5" />,
        onClick: () => actions.addChat(nodeKey),
      });
    }
    actions_.push({
      id: "focus",
      label: intl.formatMessage({ id: "map.action.focus" }),
      icon: <Maximize2 className="size-3.5" />,
      onClick: () => actions.enter(nodeKey),
    });
  }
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
        renaming && "fungu-editing",
        entering && "fungu-card-enter",
      )}
      style={{ left: x, top: y, width: w, height: h }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        actions.toggle(nodeKey);
      }}
    >
      <div className="fungu-card-title">
        {renaming ? (
          <RenameField
            initial={project.name}
            onCommit={(next) => actions.rename(nodeKey, next)}
            onCancel={actions.renameCancel}
          />
        ) : (
          <span className="fungu-card-name">{name}</span>
        )}
        {project.pinned && !renaming ? (
          <Star
            className="fungu-star size-2.5 shrink-0 fill-current"
            aria-label={intl.formatMessage({ id: "map.pinned" })}
          />
        ) : null}
        {renaming ? null : (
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
        )}
        {doneChip && !renaming ? (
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
              actions.doneChip(nodeKey);
            }}
            className="fungu-done-chip"
          >
            ✓ {project.doneCount}
          </button>
        ) : null}
        {hasChats && !renaming ? (
          <button
            type="button"
            data-no-drag="true"
            aria-label={intl.formatMessage(
              { id: "map.toggleProject" },
              { name: project.unassigned ? intl.formatMessage({ id: "map.unassigned" }) : name },
            )}
            aria-expanded={expanded}
            className="fungu-toggle"
            onClick={(event) => {
              event.stopPropagation();
              actions.toggle(nodeKey);
            }}
          >
            {expanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
          </button>
        ) : null}
        {renaming ? null : (
          <CardMenuButton
            label={intl.formatMessage({ id: "map.cardMenu" }, { name })}
            onMenu={(x, y) => actions.menu(nodeKey, x, y)}
          />
        )}
      </div>
      {/* Bottom row of the legacy group card (`kan-info`): folder chip left, icons right. */}
      <div className="fungu-card-info">
        {detail.chips && project.rootMissing ? (
          <FolderChip
            label={intl.formatMessage({ id: "map.folderMissing" })}
            path={project.primaryPath}
            missing
          />
        ) : detail.chips && folder ? (
          <FolderChip label={folder} path={project.primaryPath} />
        ) : null}
        {!project.online ? (
          <span className="fungu-mini">{intl.formatMessage({ id: "map.offline" })}</span>
        ) : null}
        {renaming ? null : <HoverActions actions={actions_} />}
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
      {renaming ? null : <ResizeHandles />}
    </div>
  );
});
