import { memo } from "react";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  Maximize2,
  MessageSquarePlus,
  Network,
  Star,
} from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  MAP_BADGED_STATUSES,
  doneChipShown,
  type MapFoldPreview,
  type MapGroupView,
  type MapTaskStatus,
} from "./model.js";
import { cardFolderChip } from "./cards.js";
import type { MapDetail } from "./detail-level.js";
import {
  CardFoldPreview,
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
 * counts of its subtree, `✓ N` chip (opens the "Beres" tab), fold toggle, folder chip
 * with a path tooltip, the legacy hover icons (chat, node inside, folder, focus) and,
 * when folded, the nested mini tree of everything inside (T-244) — plus the chat
 * card's inline rename (F2). Groups are Fungu display data (`group-store.ts`), so
 * rename and folder live here instead of an upstream editor dialog.
 */
export const GroupNode = memo(function GroupNode({
  nodeKey,
  group,
  preview,
  drafts,
  showDone,
  hasChildren,
  x,
  y,
  w,
  h,
  expanded,
  selected,
  renaming,
  renameFresh = false,
  canAddChat,
  detail,
  entering,
  actions,
}: {
  nodeKey: string;
  group: MapGroupView;
  /** Mini tree when the layout folded this card (T-244). */
  preview?: MapFoldPreview;
  /** Chats with an unsent draft: the folded caption counts them (T-244 B10). */
  drafts: ReadonlyMap<string, number>;
  /** Finished chats are on the canvas: the `✓ N` chip steps aside (R6). */
  showDone: boolean;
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
  /** The rename names a card created a moment ago: Esc removes it ("Esc batal", T-246 P4). */
  renameFresh?: boolean;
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
  // Folder chip only when it differs from the name; without it the card is compact (T-246).
  const folder = cardFolderChip(group.name, group.folder);
  const hasContent = group.totalChats > 0 || group.subtreeChats.length > 0 || hasChildren;
  const doneChip = doneChipShown(group.doneCount, {
    showDone,
    folded: !expanded && Boolean(preview),
  });
  const actions_: HoverAction[] = [];
  if (detail.hoverActions) {
    // Legacy `KartuNode` group icons (T-244 B9): chat, node inside, folder, focus.
    if (canAddChat) {
      actions_.push({
        id: "add-chat",
        label: intl.formatMessage({ id: "map.action.newChat" }),
        icon: <MessageSquarePlus className="size-3.5" />,
        onClick: () => actions.addChat(nodeKey),
      });
    }
    actions_.push({
      id: "add-node",
      label: intl.formatMessage({ id: "map.action.addNode" }),
      icon: <Network className="size-3.5" />,
      onClick: () => actions.addNode(nodeKey),
    });
    actions_.push({
      id: "set-folder",
      label: intl.formatMessage({ id: "map.action.setFolder" }),
      icon: <Folder className="size-3.5" />,
      onClick: () => actions.setFolder(nodeKey),
    });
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
            fresh={renameFresh}
            onCommit={(next) => actions.rename(nodeKey, next)}
            onCancel={actions.renameCancel}
          />
        ) : (
          <span className="fungu-card-name">{group.name}</span>
        )}
        {group.pinned && !renaming ? (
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
            className="fungu-done-chip"
            title={intl.formatMessage({ id: "map.doneChipHint" })}
            aria-label={intl.formatMessage({ id: "map.doneChipLabel" }, { count: group.doneCount })}
            onClick={(event) => {
              event.stopPropagation();
              actions.doneChip(nodeKey);
            }}
          >
            ✓ {group.doneCount}
          </button>
        ) : null}
        {!folder && !renaming ? <HoverActions actions={actions_} inline /> : null}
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
      {folder ? (
        <div className="fungu-card-info">
          {detail.chips ? <FolderChip label={folder} path={group.folder} /> : null}
          {renaming ? null : <HoverActions actions={actions_} />}
        </div>
      ) : null}
      {preview && !expanded && detail.preview ? (
        <CardFoldPreview
          preview={preview}
          drafts={drafts}
          testId="project-map-group-preview"
          caption={(count, draftCount) =>
            draftCount > 0
              ? intl.formatMessage(
                  { id: "map.previewCaptionDrafts" },
                  { count, drafts: draftCount },
                )
              : intl.formatMessage({ id: "map.previewCaption" }, { count })
          }
        />
      ) : null}
      {renaming ? null : <ResizeHandles />}
    </div>
  );
});
