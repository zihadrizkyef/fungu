import { useEffect, useRef, useState } from "react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { formatQuotaResetTime } from "@/lib/codingPlanQuotaPresentation.js";
import { useWorkspaceSidebarFooterUsageSummaryState } from "@/WorkspaceSidebarFooterUsageSummary.js";
import { mapQuotaView, quotaPercentText, quotaTone } from "./map-quota.js";
import { MapQuotaPopover } from "./MapQuotaPopover.js";

/**
 * Plan quota chip of the map bar (T-185, detail popover T-195).
 *
 * Upstream already tracks the coding-plan entitlement for the sidebar footer; the map
 * reuses that snapshot instead of inventing a second usage query. Renders nothing
 * when the current provider has no plan numbers (custom gateway, API key), which is
 * the honest state: the map must not show a fake "100%".
 *
 * The chip is a glance; clicking it now opens the legacy-style detail popover instead
 * of jumping to Settings (the popover has that door itself).
 */
export function MapQuotaChip({
  workspacePath,
  workspaceIdentity,
  onOpenSettings,
}: {
  workspacePath: string;
  workspaceIdentity?: string;
  onOpenSettings(): void;
}) {
  const { intl, locale } = useZCodeIntl();
  const summary = useWorkspaceSidebarFooterUsageSummaryState({
    enabled: true,
    workspacePath,
    ...(workspaceIdentity ? { workspaceIdentity } : {}),
  });
  const snapshot = summary.usageState?.visibleSnapshot?.quota ?? null;
  const view = mapQuotaView(snapshot);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Close on a click outside and on Escape, like the legacy chip.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!view) return null;

  const percent = quotaPercentText(view);
  const reset = formatQuotaResetTime({
    locale,
    value: view.resetAt,
    format: "adaptive",
    compactToday: true,
  });
  const title = intl.formatMessage(
    { id: reset ? "map.quota.title" : "map.quota.titleNoReset" },
    {
      level: view.level ?? intl.formatMessage({ id: "map.quota.unknownPlan" }),
      percent,
      ...(reset ? { reset } : {}),
    },
  );

  return (
    <div className="fungu-quota" ref={rootRef}>
      <button
        type="button"
        data-testid="project-map-quota"
        className="fungu-chip fungu-chip-quota"
        title={title}
        aria-label={title}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span
          className="fungu-chip-dot"
          style={{ backgroundColor: `var(--fungu-${quotaTone(view.remainingPercent)})` }}
          aria-hidden="true"
        />
        {intl.formatMessage({ id: "map.quota.chip" }, { percent })}
      </button>
      {open ? (
        <MapQuotaPopover
          snapshot={snapshot}
          level={view.level}
          onOpenSettings={() => {
            setOpen(false);
            onOpenSettings();
          }}
        />
      ) : null}
    </div>
  );
}
