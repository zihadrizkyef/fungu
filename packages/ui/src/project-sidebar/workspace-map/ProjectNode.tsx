import { memo } from "react";
import { Star } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  MAP_BADGED_STATUSES,
  doneChipShown,
  type MapFoldPreview,
  type MapProject,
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
  type MapProjectActions,
} from "./card-parts.js";
import { RenameField } from "./TaskNode.js";

/**
 * Project card (T-193, split out of `WorkspaceNodes.tsx`): name, status counts, `✓ N`
 * chip, fold toggle (only when the node has chats), folder chip with a path tooltip,
 * hover icons (new chat, focus) and, when folded, the mini tree of its chats.
 *
 * Since T-267 (K-97) this is the card of *every* map node: one node = one `projects`
 * row, and the synthetic group card is gone. The chip shows the effective folder —
 * its own root, an inherited one dashed, or "Belum ada folder" (K-97 model 4).
 *
 * T-186: the mini tree, the chips and the hover icons follow the zoom level
 * (`detail`), and the card is memoised against stable action bundles so a camera move
 * does not re-render every project.
 */
export const ProjectNode = memo(function ProjectNode({
  nodeKey,
  project,
  preview,
  hasChildren,
  innerCount,
  foldable = true,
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
  foldSide = "right",
  actions,
}: {
  nodeKey: string;
  project: MapProject;
  /** Mini tree when the layout folded this card (T-244: finished chats included). */
  preview?: MapFoldPreview;
  /** The node holds child nodes (K-97); the fold toggle needs them too. */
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
  showDone: boolean;
  /** Inline rename in progress (F2, T-242): the name becomes an input. */
  renaming?: boolean;
  /** The shell gave the map a create-chat handler. */
  canCreateChat: boolean;
  /** Which parts of the card this zoom level draws (T-186). */
  detail: MapDetail;
  /** First time this card is drawn: play the appearance animation. */
  entering: boolean;
  /** Edge the fold dot hangs from ("bagan" puts it under the card, T-262). */
  foldSide?: "right" | "bottom";
  actions: MapProjectActions;
}) {
  const { intl } = useZCodeIntl();
  const counts = project.tasks.reduce<Partial<Record<MapTaskStatus, number>>>((acc, task) => {
    acc[task.status] = (acc[task.status] ?? 0) + 1;
    return acc;
  }, {});
  const name = project.unassigned ? intl.formatMessage({ id: "map.unassigned" }) : project.name;
  // K-97 model 4: the chip shows the *effective* folder — the node's own root written
  // normally, an inherited one dashed, and no folder anywhere as "Belum ada folder".
  const folderPath = project.unassigned ? undefined : project.folder;
  const folder = cardFolderChip(folderPath);
  const folderInherited = Boolean(project.folderInherited);
  // `tasks` here is already filtered (done chats hidden, attention filter), and `totalChats`
  // is the unfiltered count. The fold toggle follows the legacy `punyaAnak`: a node that
  // has chats — or child nodes (K-97) — keeps its chevron even when a filter hides
  // every chat.
  const hasChats = project.totalChats > 0 || project.tasks.length > 0 || hasChildren;
  const doneChip = doneChipShown(project.doneCount, {
    showDone,
    folded: !expanded && Boolean(preview),
  });
  // Legacy card icons (`KartuNode.tsx:205-211`): chat, folder, focus. "Bikin node
  // di dalam" returns with T-268 (`saveProject({ parentId })`).
  const actions_: HoverAction[] = [];
  if (detail.hoverActions) {
    if (canCreateChat) {
      actions_.push({
        id: "add-chat",
        label: intl.formatMessage({ id: "map.action.newChat" }),
        icon: <CardIcon name="chat" />,
        onClick: () => actions.addChat(nodeKey),
      });
    }
    actions_.push({
      id: "set-folder",
      label: intl.formatMessage({ id: "map.action.setFolder" }),
      icon: <CardIcon name="folder" />,
      onClick: () => actions.setFolder(nodeKey),
    });
    actions_.push({
      id: "focus",
      label: intl.formatMessage({ id: "map.action.focus" }),
      icon: <CardIcon name="focus" />,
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
        {hasChats && foldable && !renaming ? (
          <FoldPill
            expanded={expanded}
            count={innerCount}
            label={intl.formatMessage({ id: "map.toggleProject" }, { name })}
            side={foldSide}
            onToggle={() => actions.toggle(nodeKey)}
          />
        ) : null}
        {renaming ? null : (
          <CardMenuButton
            label={intl.formatMessage({ id: "map.cardMenu" }, { name })}
            onMenu={(x, y) => actions.menu(nodeKey, x, y)}
          />
        )}
      </div>
      {/* Every card has the bottom row (legacy `kan-info`, T-090). */}
      <div className="fungu-card-info">
        {detail.chips && project.rootMissing ? (
          <FolderChip
            label={intl.formatMessage({ id: "map.folderMissing" })}
            path={project.primaryPath}
            missing
          />
        ) : detail.chips && folder ? (
          <FolderChip
            label={folder}
            path={folderPath}
            {...(folderInherited ? { inherited: true } : {})}
          />
        ) : detail.chips ? (
          <FolderChip
            label={intl.formatMessage({ id: "map.folderNone" })}
            path={undefined}
          />
        ) : null}
        {!project.online ? (
          <span className="fungu-mini">{intl.formatMessage({ id: "map.offline" })}</span>
        ) : null}
        {renaming ? null : <HoverActions actions={actions_} />}
      </div>
      {renaming ? null : <ResizeHandles />}
    </div>
  );
});
