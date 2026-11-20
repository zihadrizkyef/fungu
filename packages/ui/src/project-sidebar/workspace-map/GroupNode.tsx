import { memo } from "react";
import { Star } from "lucide-react";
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
  CardIcon,
  CardMenuButton,
  FoldPill,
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
  innerCount,
  foldable = true,
  x,
  y,
  w,
  h,
  expanded,
  selected,
  /** This group is the entered branch: the focus icon becomes the way back out. */
  focused = false,
  renaming,
  renameFresh = false,
  canAddChat,
  detail,
  entering,
  foldSide = "right",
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
  /** Cards directly inside: the number on the fold pill. */
  innerCount: number;
  /** False for a top-level card: no ▾/▸, like a legacy root (T-257). */
  foldable?: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  expanded: boolean;
  selected: boolean;
  /** This group is the entered branch: its "focus" icon turns into "leave group". */
  focused?: boolean;
  /** Inline rename in progress: the title becomes an input (like a chat card). */
  renaming: boolean;
  /** The rename names a card created a moment ago: Esc removes it ("Esc batal", T-246 P4). */
  renameFresh?: boolean;
  /** The shell gave the map a create-chat handler (T-265: also on map-level groups). */
  canAddChat: boolean;
  /** Which parts of the card this zoom level draws (T-186). */
  detail: MapDetail;
  /** First time this card is drawn: play the appearance animation. */
  entering: boolean;
  /** Edge the fold dot hangs from ("bagan" puts it under the card, T-262). */
  foldSide?: "right" | "bottom";
  actions: MapGroupActions;
}) {
  const { intl } = useZCodeIntl();
  const counts = group.subtreeChats.reduce<Partial<Record<MapTaskStatus, number>>>((acc, task) => {
    acc[task.status] = (acc[task.status] ?? 0) + 1;
    return acc;
  }, {});
  // Own folder, else the inherited one (legacy `ChipFolder` shows both, T-257).
  const folderPath = group.folder ?? group.inheritedFolder;
  const folder = cardFolderChip(folderPath);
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
        icon: <CardIcon name="chat" />,
        onClick: () => actions.addChat(nodeKey),
      });
    }
    actions_.push({
      id: "add-node",
      label: intl.formatMessage({ id: "map.action.addNode" }),
      icon: <CardIcon name="node" />,
      onClick: () => actions.addNode(nodeKey),
    });
    actions_.push({
      id: "set-folder",
      label: intl.formatMessage({ id: "map.action.setFolder" }),
      icon: <CardIcon name="folder" />,
      onClick: () => actions.setFolder(nodeKey),
    });
    actions_.push(
      focused
        ? {
            id: "exit-focus",
            label: intl.formatMessage({ id: "map.action.exitGroup" }),
            icon: <CardIcon name="exit" />,
            onClick: () => actions.exit(),
          }
        : {
            id: "focus",
            label: intl.formatMessage({ id: "map.action.focusGroup" }),
            icon: <CardIcon name="focus" />,
            onClick: () => actions.enter(nodeKey),
          },
    );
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
        {hasContent && foldable && !renaming ? (
          <FoldPill
            expanded={expanded}
            count={innerCount}
            label={intl.formatMessage({ id: "map.toggleProject" }, { name: group.name })}
            side={foldSide}
            onToggle={() => actions.toggle(nodeKey)}
          />
        ) : null}
        {renaming ? null : (
          <CardMenuButton
            label={intl.formatMessage({ id: "map.cardMenu" }, { name: group.name })}
            onMenu={(x, y) => actions.menu(nodeKey, x, y)}
          />
        )}
      </div>
      {/* Every card has the bottom row (legacy `kan-info`, T-090). */}
      <div className="fungu-card-info">
        {detail.chips && folder ? <FolderChip label={folder} path={folderPath} /> : null}
        {renaming ? null : <HoverActions actions={actions_} />}
      </div>
      {renaming ? null : <ResizeHandles />}
    </div>
  );
});
