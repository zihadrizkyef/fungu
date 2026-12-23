/**
 * Fungu: breadcrumb cabang dan penanda chat luar cabang (docs/fungu/pohon-kanvas.md §Aturan cabang).
 * Hanya menampilkan model; perpindahan cabang ditulis CanvasView lewat store pohon.
 */
import { Fragment, useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type {
  CanvasModel,
  CanvasNode,
  CanvasTaskNode,
} from "@/project-sidebar/canvas/canvas-model.js";
import { canvasPath } from "@/project-sidebar/canvas/canvas-tree.js";

function holderName(node: CanvasNode | undefined, noProject: string): string {
  if (!node) return "";
  if (node.kind === "unassigned") return noProject;
  return node.kind === "group" || node.kind === "project" ? node.name : "";
}

export function CanvasBranchBar({
  model,
  onEnter,
  onOpenTask,
}: {
  model: CanvasModel;
  onEnter(key: string | null): void;
  onOpenTask(node: CanvasTaskNode): void;
}) {
  const { intl } = useZCodeIntl();
  const [listOpen, setListOpen] = useState(false);
  const outsideRef = useRef<HTMLDivElement | null>(null);
  const outside = model.outsideAttention;

  useEffect(() => {
    if (!listOpen) return;
    const closeOnPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && outsideRef.current?.contains(event.target)) return;
      setListOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setListOpen(false);
    };
    window.addEventListener("pointerdown", closeOnPointer, true);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", closeOnPointer, true);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [listOpen]);

  // Di tampilan Semua tidak ada yang perlu dijelaskan; bilah hanya muncul saat berada di cabang.
  if (model.branch === null) return null;
  const path = canvasPath(model.tree, model.branch);
  const noProject = intl.formatMessage({ id: "project.canvasNoProject" });
  const untitled = intl.formatMessage({ id: "project.canvasUntitled" });

  return (
    <div className="fungu-canvas-branch-bar" data-testid="fungu-canvas-branch-bar">
      <nav
        className="fungu-canvas-crumbs"
        aria-label={intl.formatMessage({ id: "project.canvasBranch" })}
      >
        <button type="button" data-testid="fungu-canvas-crumb-all" onClick={() => onEnter(null)}>
          {intl.formatMessage({ id: "project.canvasBranchAll" })}
        </button>
        {path.map((key) => {
          const name = holderName(model.allNodes.get(key), noProject);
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
        })}
      </nav>
      {outside.length > 0 ? (
        <div ref={outsideRef} className="fungu-canvas-outside">
          <button
            type="button"
            data-testid="fungu-canvas-outside"
            aria-expanded={listOpen}
            onClick={() => setListOpen((open) => !open)}
          >
            <span className="fungu-canvas-status is-attention" aria-hidden="true" />
            {intl.formatMessage(
              { id: "project.canvasOutsideAttention" },
              { count: String(outside.length) },
            )}
          </button>
          {listOpen ? (
            <div className="fungu-canvas-menu">
              {outside.map((node) => (
                <button
                  key={node.key}
                  type="button"
                  onClick={() => {
                    setListOpen(false);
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
  );
}
