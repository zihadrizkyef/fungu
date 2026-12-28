/**
 * Fungu: pilihan pengelompokan yang muncul di layar saat dibutuhkan (docs/fungu/pohon-kanvas.md
 * §Mengelompokkan tanpa hafalan): zona lepas, label di kursor, kotak, bar pilihan, dan petunjuk alat.
 */
import { useState } from "react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  canvasNodeLabel,
  commonDirectParent,
  removableCanvasKeys,
  type CanvasDropPlan,
} from "@/project-sidebar/canvas/canvas-grouping.js";
import type { CanvasModel } from "@/project-sidebar/canvas/canvas-model.js";
import type { CanvasDragFeedback } from "@/project-sidebar/canvas/canvas-node-drag.js";
import type { CanvasPicks } from "@/project-sidebar/canvas/canvas-picks.js";
import { CanvasMoveMenu } from "@/project-sidebar/canvas/canvas-tree-menu.js";

export function CanvasGroupingOverlay({
  model,
  feedback,
  picks,
  onShowOnly,
  onGroup,
  onMove,
}: {
  model: CanvasModel;
  feedback: CanvasDragFeedback | null;
  picks: CanvasPicks;
  onShowOnly(keys: readonly string[]): void;
  onGroup(keys: readonly string[]): void;
  onMove(keys: readonly string[], target: string | null): void;
}) {
  const { intl } = useZCodeIntl();
  const text = (id: string, values?: Record<string, string>) => intl.formatMessage({ id }, values);
  const labels = {
    untitled: text("project.canvasUntitled"),
    noProject: text("project.canvasNoProject"),
  };
  const nameOf = (key: string) => canvasNodeLabel(model.allNodes.get(key), labels);
  const outLabel = (keys: readonly string[]) => {
    const parent = commonDirectParent(model, keys);
    return parent
      ? text("project.canvasZoneOut", { name: canvasNodeLabel(parent, labels) })
      : text("project.canvasZoneOutMixed");
  };
  const planLabel = (plan: CanvasDropPlan | null): string => {
    switch (plan?.type) {
      case "into":
        return text("project.canvasPlanInto", { name: nameOf(plan.target) });
      case "stay":
        return text("project.canvasPlanStay", { name: nameOf(plan.target) });
      case "join":
        return text("project.canvasPlanJoin", { name: nameOf(plan.target) });
      case "out":
        return outLabel(plan.keys);
      case "top":
        return text("project.canvasPlanTop");
      default:
        return "";
    }
  };

  if (feedback?.kind === "box") {
    const { from, to, purpose, caught } = feedback;
    const count = String(caught.length);
    const label =
      purpose === "pick"
        ? text("project.canvasBoxPick", { count })
        : caught.length > 0
          ? text("project.canvasBoxGroup", { count })
          : text("project.canvasBoxEmpty");
    return (
      <>
        <div
          className={cn("fungu-canvas-box", purpose === "pick" && "is-pick")}
          data-testid="fungu-canvas-box"
          style={{
            left: Math.min(from.x, to.x),
            top: Math.min(from.y, to.y),
            width: Math.abs(to.x - from.x),
            height: Math.abs(to.y - from.y),
          }}
        />
        <CanvasDragTip point={to} label={label} quiet={caught.length === 0} />
      </>
    );
  }

  if (feedback) {
    const { plan, keys, point } = feedback;
    const removable = removableCanvasKeys(model, keys);
    const hotZone = plan?.type === "zone" ? plan.zone : null;
    return (
      <>
        {model.branch !== null && keys.includes(model.branch) ? null : (
          <div className="fungu-canvas-zones" data-testid="fungu-canvas-zones">
            <div data-canvas-zone="group" className={cn(hotZone === "group" && "is-over")}>
              {text("project.canvasZoneGroup")}
            </div>
            {removable.length > 0 ? (
              <div data-canvas-zone="out" className={cn(hotZone === "out" && "is-over")}>
                <span>{outLabel(removable)}</span>
              </div>
            ) : null}
          </div>
        )}
        <CanvasDragTip
          point={point}
          label={planLabel(plan)}
          quiet={plan?.type === "stay" || plan?.type === "top"}
        />
      </>
    );
  }

  if (picks.toolActive) {
    return (
      <div className="fungu-canvas-pick-bar is-hint" data-testid="fungu-canvas-tool-hint">
        <span>{text("project.canvasGroupToolHint")}</span>
        <button type="button" onClick={() => picks.setToolActive(false)}>
          {text("common.cancel")}
        </button>
      </div>
    );
  }
  if (picks.topKeys.length === 0) return null;
  return (
    <CanvasPickBar
      model={model}
      picks={picks}
      onShowOnly={onShowOnly}
      onGroup={onGroup}
      onMove={onMove}
    />
  );
}

function CanvasDragTip({
  point,
  label,
  quiet,
}: {
  point: { x: number; y: number };
  label: string;
  quiet: boolean;
}) {
  if (!label) return null;
  return (
    <div
      className={cn("fungu-canvas-drag-tip", quiet && "is-quiet")}
      data-testid="fungu-canvas-drag-tip"
      // Tidak boleh masuk ke bawah panel chat yang mengambang di kanan.
      style={{
        left: `min(${point.x + 16}px, calc(100% - var(--fungu-canvas-safe-right, 0px) - 270px))`,
        top: point.y + 20,
      }}
    >
      {label}
    </div>
  );
}

function CanvasPickBar({
  model,
  picks,
  onShowOnly,
  onGroup,
  onMove,
}: {
  model: CanvasModel;
  picks: CanvasPicks;
  onShowOnly(keys: readonly string[]): void;
  onGroup(keys: readonly string[]): void;
  onMove(keys: readonly string[], target: string | null): void;
}) {
  const { intl } = useZCodeIntl();
  const [moveOpen, setMoveOpen] = useState(false);
  const keys = picks.topKeys;
  const [first] = keys;
  const firstKind = first === undefined ? undefined : model.allNodes.get(first)?.kind;
  // Satu chat/draf/catatan tidak bisa menjadi cabang.
  const canShowOnly =
    keys.length > 1 ||
    firstKind === "group" ||
    firstKind === "project" ||
    firstKind === "unassigned";
  return (
    <div
      className="fungu-canvas-pick-bar"
      data-testid="fungu-canvas-pick-bar"
      // Sela di antara tombol bukan latar kanvas: jangan memulai geser atau melepas pilihan.
      onPointerDown={(event) => event.stopPropagation()}
    >
      <span>
        {intl.formatMessage({ id: "project.canvasPickedCount" }, { count: String(keys.length) })}
      </span>
      {canShowOnly ? (
        <button
          type="button"
          data-testid="fungu-canvas-pick-show-only"
          onClick={() => onShowOnly(keys)}
        >
          {intl.formatMessage({ id: "project.canvasPickShowOnly" })}
        </button>
      ) : null}
      <button
        type="button"
        className="is-primary"
        data-testid="fungu-canvas-pick-group"
        onClick={() => onGroup(keys)}
      >
        {intl.formatMessage({ id: "project.canvasPickGroup" })}
      </button>
      <button
        type="button"
        data-testid="fungu-canvas-pick-move"
        aria-expanded={moveOpen}
        onClick={() => setMoveOpen((open) => !open)}
      >
        {intl.formatMessage({ id: "project.canvasMoveTo" })}
      </button>
      <button type="button" data-testid="fungu-canvas-pick-clear" onClick={picks.clear}>
        {intl.formatMessage({ id: "project.canvasPickClear" })}
      </button>
      {moveOpen ? (
        <div className="fungu-canvas-menu" data-canvas-menu="" role="menu">
          <CanvasMoveMenu
            nodeKeys={keys}
            model={model}
            onMove={(target) => {
              setMoveOpen(false);
              onMove(keys, target);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
