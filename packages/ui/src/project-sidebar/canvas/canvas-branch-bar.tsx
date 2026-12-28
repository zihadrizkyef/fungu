/**
 * Fungu: breadcrumb cabang dan penanda chat luar cabang (docs/fungu/pohon-kanvas.md §Aturan cabang).
 * Hanya menampilkan model; perpindahan cabang ditulis CanvasView lewat store pohon.
 */
import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  CanvasBranchAddList,
  CanvasBranchCrumbs,
} from "@/project-sidebar/canvas/canvas-branch-crumbs.js";
import type { CanvasModel, CanvasTaskNode } from "@/project-sidebar/canvas/canvas-model.js";

export function CanvasBranchBar({
  model,
  chatPanelHidden,
  onEnter,
  onLeave,
  onAdd,
  onRemove,
  onOpenTask,
}: {
  model: CanvasModel;
  chatPanelHidden: boolean;
  onEnter(key: string | null): void;
  onLeave(): void;
  onAdd(key: string): void;
  onRemove(key: string): void;
  onOpenTask(node: CanvasTaskNode): void;
}) {
  const { intl } = useZCodeIntl();
  const [openList, setOpenList] = useState<"add" | "outside" | null>(null);
  const listsRef = useRef<HTMLDivElement | null>(null);
  const outside = model.outsideAttention;

  useEffect(() => {
    if (openList === null) return;
    const closeOnPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && listsRef.current?.contains(event.target)) return;
      setOpenList(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenList(null);
    };
    window.addEventListener("pointerdown", closeOnPointer, true);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", closeOnPointer, true);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [openList]);

  // Di tampilan Semua tidak ada yang perlu dijelaskan; bilah hanya muncul saat berada di cabang.
  if (model.branch === null) return null;
  const untitled = intl.formatMessage({ id: "project.canvasUntitled" });

  const addLabel = intl.formatMessage({ id: "project.canvasBranchAdd" });
  const toggle = (list: "add" | "outside") =>
    setOpenList((current) => (current === list ? null : list));

  return (
    <div className="fungu-canvas-branch-bar" data-testid="fungu-canvas-branch-bar">
      <CanvasBranchCrumbs
        model={model}
        chatPanelHidden={chatPanelHidden}
        onEnter={onEnter}
        onLeave={onLeave}
        onRemove={onRemove}
      />
      <div ref={listsRef} className="fungu-canvas-branch-lists">
        <div className="fungu-canvas-outside">
          <button
            type="button"
            data-testid="fungu-canvas-branch-add"
            aria-label={addLabel}
            title={addLabel}
            aria-expanded={openList === "add"}
            onClick={() => toggle("add")}
          >
            <Plus className="size-3.5" aria-hidden="true" />
          </button>
          {openList === "add" ? (
            <div className="fungu-canvas-menu" data-canvas-menu="" role="menu">
              <CanvasBranchAddList
                model={model}
                onSelect={(key) => {
                  setOpenList(null);
                  onAdd(key);
                }}
              />
            </div>
          ) : null}
        </div>
        {outside.length > 0 ? (
          <div className="fungu-canvas-outside">
            <button
              type="button"
              data-testid="fungu-canvas-outside"
              aria-expanded={openList === "outside"}
              onClick={() => toggle("outside")}
            >
              <span className="fungu-canvas-status is-attention" aria-hidden="true" />
              {intl.formatMessage(
                { id: "project.canvasOutsideAttention" },
                { count: String(outside.length) },
              )}
            </button>
            {openList === "outside" ? (
              <div className="fungu-canvas-menu">
                {outside.map((node) => (
                  <button
                    key={node.key}
                    type="button"
                    onClick={() => {
                      setOpenList(null);
                      onOpenTask(node);
                    }}
                  >
                    <span>{node.task.title.trim() || untitled}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
