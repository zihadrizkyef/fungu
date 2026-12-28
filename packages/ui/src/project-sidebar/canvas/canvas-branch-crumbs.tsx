/**
 * Fungu: isi breadcrumb cabang (docs/fungu/pohon-kanvas.md §Aturan cabang, §Tampilan gabungan):
 * tombol keluar, jalur cabang atau keping node pilihan, dan daftar untuk menambah node.
 */
import { Fragment, useMemo, useRef } from "react";
import { ArrowLeft, ChevronRight, X } from "lucide-react";
import { ChatPanelCloseHoldRing, useChatPanelEscapeKeys } from "@/chat-panel-escape/index.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  isCombinedCanvasBranch,
  isInCanvasBranch,
} from "@/project-sidebar/canvas/canvas-combined.js";
import { canvasNodeLabel } from "@/project-sidebar/canvas/canvas-grouping.js";
import type { CanvasModel } from "@/project-sidebar/canvas/canvas-model.js";
import { canvasPath } from "@/project-sidebar/canvas/canvas-tree.js";
import {
  CanvasTargetList,
  type CanvasTargetItem,
} from "@/project-sidebar/canvas/canvas-tree-menu.js";

function useNodeLabel(model: CanvasModel): (key: string) => string {
  const { intl } = useZCodeIntl();
  return useMemo(() => {
    const labels = {
      untitled: intl.formatMessage({ id: "project.canvasUntitled" }),
      noProject: intl.formatMessage({ id: "project.canvasNoProject" }),
    };
    return (key) => canvasNodeLabel(model.allNodes.get(key), labels);
  }, [intl, model.allNodes]);
}

export function CanvasBranchCrumbs({
  model,
  chatPanelHidden,
  onEnter,
  onLeave,
  onRemove,
}: {
  model: CanvasModel;
  chatPanelHidden: boolean;
  onEnter(key: string | null): void;
  onLeave(): void;
  onRemove(key: string): void;
}) {
  const { intl } = useZCodeIntl();
  const labelOf = useNodeLabel(model);
  const noColumnRef = useRef<HTMLElement | null>(null);
  // Selama panel chat terlihat, tahan Esc milik panel itu (docs/fungu/esc-panel-chat.md).
  const escape = useChatPanelEscapeKeys({
    floating: true,
    visible: chatPanelHidden,
    columnRef: noColumnRef,
    conversationRef: noColumnRef,
    onClose: onLeave,
  });
  const combined = isCombinedCanvasBranch(model.branch);
  const leaveLabel = intl.formatMessage({ id: "project.canvasLeaveBranch" });

  return (
    <nav
      className="fungu-canvas-crumbs"
      aria-label={intl.formatMessage({ id: "project.canvasBranch" })}
    >
      <button
        type="button"
        className="fungu-canvas-crumb-icon"
        data-testid="fungu-canvas-leave-branch"
        aria-label={leaveLabel}
        title={leaveLabel}
        onClick={onLeave}
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        <ChatPanelCloseHoldRing controller={escape} />
      </button>
      <button type="button" data-testid="fungu-canvas-crumb-all" onClick={() => onEnter(null)}>
        {intl.formatMessage({ id: "project.canvasBranchAll" })}
      </button>
      {combined ? <ChevronRight className="size-3" aria-hidden="true" /> : null}
      {(combined ? model.roots : canvasPath(model.tree, model.branch)).map((key, index) => {
        const name = labelOf(key);
        if (!combined) {
          return (
            <Fragment key={key}>
              <ChevronRight className="size-3" aria-hidden="true" />
              <button
                type="button"
                title={name}
                aria-current={key === model.branch ? "page" : undefined}
                onClick={() => onEnter(key)}
              >
                {name}
              </button>
            </Fragment>
          );
        }
        const kind = model.allNodes.get(key)?.kind;
        const canEnter = kind === "group" || kind === "project" || kind === "unassigned";
        const removeLabel = intl.formatMessage({ id: "project.canvasBranchRemove" }, { name });
        return (
          <Fragment key={key}>
            {index > 0 ? <span aria-hidden="true">+</span> : null}
            <span className="fungu-canvas-crumb-item" data-testid="fungu-canvas-crumb-item">
              <button
                type="button"
                title={name}
                aria-current="page"
                disabled={!canEnter}
                onClick={() => onEnter(key)}
              >
                {name}
              </button>
              <button
                type="button"
                className="fungu-canvas-crumb-icon"
                data-testid="fungu-canvas-crumb-remove"
                aria-label={removeLabel}
                title={removeLabel}
                onClick={() => onRemove(key)}
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </span>
          </Fragment>
        );
      })}
    </nav>
  );
}

/** Kelompok dan project yang belum tampil di cabang ini. */
export function CanvasBranchAddList({
  model,
  onSelect,
}: {
  model: CanvasModel;
  onSelect(key: string): void;
}) {
  const { intl } = useZCodeIntl();
  const labelOf = useNodeLabel(model);
  const items: Array<CanvasTargetItem<string>> = [];
  for (const node of model.allNodes.values()) {
    if (node.kind !== "group" && node.kind !== "project") continue;
    if (!model.tree.parentOf.has(node.key) || isInCanvasBranch(model, node.key)) continue;
    items.push({
      key: node.key,
      label: canvasPath(model.tree, node.key).map(labelOf).join(" › "),
    });
  }
  return (
    <CanvasTargetList
      items={items}
      searchLabel={intl.formatMessage({ id: "project.canvasBranchAddSearch" })}
      onSelect={onSelect}
    />
  );
}
