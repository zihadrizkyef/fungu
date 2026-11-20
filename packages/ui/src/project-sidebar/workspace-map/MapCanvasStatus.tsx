import { LoaderCircle } from "lucide-react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { Camera } from "./gesture.js";
import type { MapEmptyView } from "./map-empty.js";
import { MapEmptyState } from "./MapEmptyState.js";
import { MapSelectionBar, type SelectionBox } from "./MapSelectionBar.js";
import { selectionCanFold, type MapSelectionAction } from "./node-actions.js";
import type { MapNode, MapTaskStatus } from "./model.js";
import { LegendItem } from "./WorkspaceNodes.js";

/**
 * Status overlays of the map canvas (T-261 split out of `WorkspaceMap.tsx` to stay
 * under the 800-line gate): the multi-select bar, the empty-canvas card, the
 * loading/error states and the legend.
 *
 * Pure presentation: the selection and empty-view decisions are made by the hooks
 * (`selection.ts`, `useMapEmpty.ts`); this component only decides when each overlay
 * is allowed to show. The legend disappears under the empty card (P6, legacy
 * `Kanvas.tsx:1452-1495`).
 */

const LEGEND_STATUSES: readonly MapTaskStatus[] = [
  "attention",
  "failed",
  "running",
  "waiting",
  "done",
];

export function MapCanvasStatus({
  selectedCards,
  pinState,
  camera,
  boxes,
  emptyView,
  onEmptyAction,
  onSelectionAction,
  loading,
  error,
  hasNodes,
}: {
  /** Selected cards still drawn; null hides the multi-select bar. */
  selectedCards: readonly MapNode[] | null;
  /** What the pin button does for this selection. */
  pinState: "pin" | "unpin";
  camera: Camera;
  boxes: readonly SelectionBox[];
  emptyView: MapEmptyView | null;
  onEmptyAction(): void;
  onSelectionAction(action: MapSelectionAction): void;
  loading: boolean;
  error: string | null;
  /** The layout has cards: the error line replaces the centred empty states. */
  hasNodes: boolean;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string) => intl.formatMessage({ id: `map.${id}` });

  return (
    <>
      {selectedCards ? (
        <MapSelectionBar
          camera={camera}
          boxes={boxes}
          countLabel={intl.formatMessage(
            { id: "map.selectionCount" },
            { count: selectedCards.length },
          )}
          pinState={pinState}
          hasTasks={selectedCards.some((node) => Boolean(node.task))}
          canFold={selectionCanFold(selectedCards.map((node) => node.kind))}
          labels={{
            fold: t("selectionFold"),
            pin: t("selectionPin"),
            move: t("selectionMove"),
            archive: t("selectionArchive"),
            delete: t("selectionDelete"),
            clear: t("selectionClear"),
          }}
          onAction={onSelectionAction}
        />
      ) : null}

      {emptyView && !loading && !error ? (
        <MapEmptyState view={emptyView} onAction={onEmptyAction} />
      ) : null}
      {!hasNodes && !loading && error ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center">
          <p className="fungu-empty">{error}</p>
        </div>
      ) : null}
      {loading && !hasNodes ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <LoaderCircle className="fungu-faint size-4 animate-spin" />
        </div>
      ) : null}
      {error && hasNodes ? (
        <p
          role="alert"
          className="fungu-map-error absolute inset-x-3 bottom-10 px-2 py-1 text-ui-xs"
        >
          {error}
        </p>
      ) : null}

      {emptyView ? null : (
        <div className="fungu-legend" aria-hidden="true">
          {LEGEND_STATUSES.map((status) => (
            <LegendItem key={status} status={status} label={t(`status.${status}`)} />
          ))}
        </div>
      )}
    </>
  );
}
