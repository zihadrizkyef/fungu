/**
 * Fungu: item menu pohon kanvas (docs/fungu/pohon-kanvas.md §Interaksi): isi menu kelompok, item
 * bersama untuk node project, dan daftar tujuan **Pindahkan ke…** yang bisa dicari.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  FolderInput,
  FolderPlus,
  LogIn,
  MessageSquarePlus,
  Pencil,
  StickyNote,
  Trash2,
} from "lucide-react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type {
  CanvasGroupNode,
  CanvasModel,
  CanvasNode,
} from "@/project-sidebar/canvas/canvas-model.js";
import { canvasNodeLabel } from "@/project-sidebar/canvas/canvas-grouping.js";
import { canMoveCanvasNode, canvasPath } from "@/project-sidebar/canvas/canvas-tree.js";

export interface CanvasTreeMenuActions {
  onEnterBranch(key: string): void;
  onCreateGroup(parent: string): void;
  onCreateNote(node: CanvasNode): void;
  onCreateChat?(node: CanvasNode): void;
  onRenameGroup(node: CanvasGroupNode): void;
  onDeleteGroup(node: CanvasGroupNode): void;
}

export function CanvasMenuItem({
  icon,
  label,
  testId,
  destructive = false,
  onSelect,
}: {
  icon: ReactNode;
  label: string;
  testId: string;
  destructive?: boolean;
  onSelect(): void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className={destructive ? "is-destructive" : undefined}
      data-testid={testId}
      onClick={onSelect}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

/** Chat, Catatan, Kelompok baru di node ini; blok pertama menu kelompok dan menu project. */
export function CanvasCreateMenuItems({
  node,
  actions,
  closeMenu,
}: {
  node: CanvasNode;
  actions: CanvasTreeMenuActions;
  closeMenu(): void;
}) {
  const { intl } = useZCodeIntl();
  const { onCreateChat } = actions;
  const run = (action: () => void) => () => {
    closeMenu();
    action();
  };
  return (
    <>
      {onCreateChat ? (
        <CanvasMenuItem
          icon={<MessageSquarePlus className="size-3.5" aria-hidden="true" />}
          label={intl.formatMessage({ id: "project.canvasNewChat" })}
          testId="fungu-canvas-menu-new-chat"
          onSelect={run(() => onCreateChat(node))}
        />
      ) : null}
      <CanvasMenuItem
        icon={<StickyNote className="size-3.5" aria-hidden="true" />}
        label={intl.formatMessage({ id: "project.canvasNewNote" })}
        testId="fungu-canvas-menu-add-note"
        onSelect={run(() => actions.onCreateNote(node))}
      />
      <CanvasMenuItem
        icon={<FolderPlus className="size-3.5" aria-hidden="true" />}
        label={intl.formatMessage({ id: "project.canvasNewGroup" })}
        testId="fungu-canvas-menu-new-group-inside"
        onSelect={run(() => actions.onCreateGroup(node.key))}
      />
    </>
  );
}

/** Masuk ke cabang; tidak ditampilkan untuk node cabang yang sedang dibuka. */
export function CanvasEnterMenuItem({
  node,
  isBranch,
  actions,
  closeMenu,
}: {
  node: CanvasNode;
  isBranch: boolean;
  actions: CanvasTreeMenuActions;
  closeMenu(): void;
}) {
  const { intl } = useZCodeIntl();
  return isBranch ? null : (
    <CanvasMenuItem
      icon={<LogIn className="size-3.5" aria-hidden="true" />}
      label={intl.formatMessage({ id: "project.canvasEnterBranch" })}
      testId="fungu-canvas-menu-enter"
      onSelect={() => {
        closeMenu();
        actions.onEnterBranch(node.key);
      }}
    />
  );
}

export function CanvasMoveMenuItem({ onSelect }: { onSelect(): void }) {
  const { intl } = useZCodeIntl();
  return (
    <CanvasMenuItem
      icon={<FolderInput className="size-3.5" aria-hidden="true" />}
      label={intl.formatMessage({ id: "project.canvasMoveTo" })}
      testId="fungu-canvas-menu-move"
      onSelect={onSelect}
    />
  );
}

export function CanvasGroupMenuItems({
  node,
  isBranch,
  actions,
  closeMenu,
  onMove,
  colorRow,
}: {
  node: CanvasGroupNode;
  isBranch: boolean;
  actions: CanvasTreeMenuActions;
  closeMenu(): void;
  onMove(): void;
  colorRow: ReactNode;
}) {
  const { intl } = useZCodeIntl();
  const run = (action: () => void) => () => {
    closeMenu();
    action();
  };
  return (
    <>
      <CanvasCreateMenuItems node={node} actions={actions} closeMenu={closeMenu} />
      <hr />
      <CanvasEnterMenuItem
        node={node}
        isBranch={isBranch}
        actions={actions}
        closeMenu={closeMenu}
      />
      <CanvasMenuItem
        icon={<Pencil className="size-3.5" aria-hidden="true" />}
        label={intl.formatMessage({ id: "project.canvasGroupRename" })}
        testId="fungu-canvas-menu-rename-group"
        onSelect={run(() => actions.onRenameGroup(node))}
      />
      <CanvasMoveMenuItem onSelect={onMove} />
      <hr />
      {colorRow}
      <hr />
      <CanvasMenuItem
        icon={<Trash2 className="size-3.5" aria-hidden="true" />}
        label={intl.formatMessage({ id: "project.canvasGroupDelete" })}
        testId="fungu-canvas-menu-delete-group"
        destructive
        onSelect={run(() => actions.onDeleteGroup(node))}
      />
    </>
  );
}

/** Daftar tujuan sah: kelompok dan project mana pun, termasuk yang di luar cabang aktif. */
export function CanvasMoveMenu({
  nodeKeys,
  model,
  onMove,
}: {
  nodeKeys: readonly string[];
  model: CanvasModel;
  onMove(target: string | null): void;
}) {
  const { intl } = useZCodeIntl();
  const noProject = intl.formatMessage({ id: "project.canvasNoProject" });
  const rootLabel = intl.formatMessage({ id: "project.canvasMoveRoot" });

  const targets = useMemo(() => {
    const parents = new Set(nodeKeys.map((key) => model.tree.parentOf.get(key) ?? null));
    // Induk yang sudah sama untuk semua node bukan tujuan; undefined = induknya campur.
    const current = parents.size === 1 ? [...parents][0] : undefined;
    const items: Array<CanvasTargetItem<string | null>> =
      current === null ? [] : [{ key: null, label: rootLabel }];
    for (const node of model.allNodes.values()) {
      if (node.kind !== "group" && node.kind !== "project") continue;
      if (node.key === current) continue;
      if (!nodeKeys.every((key) => canMoveCanvasNode(model.tree, key, node.key))) continue;
      const label = canvasPath(model.tree, node.key)
        .map((key) => canvasNodeLabel(model.allNodes.get(key), { untitled: "", noProject }))
        .join(" › ");
      items.push({ key: node.key, label });
    }
    return items;
  }, [model, noProject, nodeKeys, rootLabel]);

  return (
    <CanvasTargetList
      items={targets}
      searchLabel={intl.formatMessage({ id: "project.canvasMoveSearch" })}
      onSelect={onMove}
    />
  );
}

export interface CanvasTargetItem<Key extends string | null> {
  key: Key;
  label: string;
}

/** Daftar node yang bisa dicari; Enter memilih hasil pertama. */
export function CanvasTargetList<Key extends string | null>({
  items,
  searchLabel,
  onSelect,
}: {
  items: ReadonlyArray<CanvasTargetItem<Key>>;
  searchLabel: string;
  onSelect(key: Key): void;
}) {
  const { intl } = useZCodeIntl();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => inputRef.current?.focus(), []);

  const normalized = query.trim().toLocaleLowerCase();
  const matches = items.filter((item) => item.label.toLocaleLowerCase().includes(normalized));

  return (
    <>
      <input
        ref={inputRef}
        className="fungu-canvas-move-search"
        data-testid="fungu-canvas-move-search"
        value={query}
        placeholder={searchLabel}
        aria-label={searchLabel}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          const first = matches[0];
          if (first) onSelect(first.key);
        }}
      />
      <div className="fungu-canvas-move-list">
        {matches.map((item) => (
          <button
            key={item.key ?? "root"}
            type="button"
            role="menuitem"
            title={item.label}
            onClick={() => onSelect(item.key)}
          >
            <span>{item.label}</span>
          </button>
        ))}
        {matches.length === 0 ? (
          <p>{intl.formatMessage({ id: "project.canvasMoveNone" })}</p>
        ) : null}
      </div>
    </>
  );
}
