import { memo } from "react";
import { ChevronDown, ChevronRight, FolderPlus, Maximize2 } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { MAP_BADGED_STATUSES, type MapGroupView, type MapTaskStatus } from "./model.js";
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
  type MapGroupActions,
} from "./card-parts.js";
import { RenameField } from "./TaskNode.js";

/**
 * Synthetic group card (T-174): the same anatomy as the project card — name, status
 * counts of its subtree, `✓ N` chip, fold toggle, folder chip with a path tooltip,
 * hover icons and, when folded, the mini tree of everything inside — plus the chat
 * card's inline rename (F2). Groups are Fungu display data (`group-store.ts`), so
 * rename and folder live here instead of an upstream editor dialog.
 */
export const GroupNode = memo(function GroupNode({
  nodeKey,
  group,
  hasChildren,
  x,
  y,
  w,
  h,
  expanded,
  selected,
  renaming,
  canAddChat,
  detail,
  entering,
  actions,
}: {
  nodeKey: string;
  group: MapGroupView;
  /** The group holds subgroups or projects (chats are counted separately). */
  hasChildren: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  expanded: boolean;
  selected: boolean;
  /** Inline rename in progress: the title becomes an input (like a chat card). */
  renaming: boolean;
  /** A new chat can be created inside (scoped group); the icon is hidden otherwise. */
  canAddChat: boolean;
  /** Which parts of the card this zoom level draws (T-186). */
  detail: MapDetail;
  /** First time this card is drawn: play the appearance animation. */
  entering: boolean;
  actions: MapGroupActions;
}) {
  const { intl } = useZCodeIntl();
  const counts = group.subtreeChats.reduce<Partial<Record<MapTaskStatus, number>>>((acc, task) => {
    acc[task.status] = (acc[task.status] ?? 0) + 1;
    return acc;
  }, {});
  const hasContent = group.totalChats > 0 || group.subtreeChats.length > 0 || hasChildren;
  const preview = expanded || !detail.preview ? null : previewLayout(group.subtreeChats);
  const doneChip = group.doneCount > 0;
  const actions_: HoverAction[] = [];
  if (detail.hoverActions) {
    if (canAddChat) {
      actions_.push({
        id: "add-chat",
        label: intl.formatMessage({ id: "map.action.newChat" }),
        icon: <FolderPlus className="size-3.5" />,
        onClick: () => actions.addChat(nodeKey),
      });
    }
    actions_.push({
      id: "focus",
      label: intl.formatMessage({ id: "map.action.focusGroup" }),
      icon: <Maximize2 className="size-3.5" />,
      onClick: () => actions.enter(nodeKey),
    });
  }
  return (
    <div
      data-map-node="true"
      data-map-key={nodeKey}
      data-kind="group"
      data-selected={selected ? "true" : undefined}
      data-testid="project-map-group"
      role="button"
      tabIndex={0}
      aria-expanded={expanded}
      aria-label={group.name}
      className={cn(
        "fungu-card fungu-card-group select-none",
        !expanded && "fungu-card-collapsed",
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
            initial={group.name}
            onCommit={(next) => actions.rename(nodeKey, next)}
            onCancel={actions.renameCancel}
          />
        ) : (
          <span className="fungu-card-name">{group.name}</span>
        )}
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
          <span className="fungu-done-chip" title={intl.formatMessage({ id: "map.doneChipHint" })}>
            ✓ {group.doneCount}
          </span>
        ) : null}
        {hasContent && !renaming ? (
          <button
            type="button"
            data-no-drag="true"
            aria-label={intl.formatMessage({ id: "map.toggleProject" }, { name: group.name })}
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
            label={intl.formatMessage({ id: "map.cardMenu" }, { name: group.name })}
            onMenu={(x, y) => actions.menu(nodeKey, x, y)}
          />
        )}
      </div>
      <div className="fungu-card-info">
        {detail.chips && group.folder ? (
          <FolderChip label={basenameOfPath(group.folder)} path={group.folder} />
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
              data-testid="project-map-group-preview"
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
            {intl.formatMessage({ id: "map.previewCaption" }, { count: group.totalChats })}
          </div>
        </>
      ) : null}
      {renaming ? null : <ResizeHandles />}
    </div>
  );
});
