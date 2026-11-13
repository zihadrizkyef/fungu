import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { formatQuotaResetTime } from "@/lib/codingPlanQuotaPresentation.js";
import { useWorkspaceSidebarFooterUsageSummaryState } from "@/WorkspaceSidebarFooterUsageSummary.js";
import { mapQuotaView, quotaPercentText } from "./map-quota.js";

/**
 * Plan quota chip of the map bar (T-185).
 *
 * Upstream already tracks the coding-plan entitlement for the sidebar footer; the map
 * reuses that snapshot instead of inventing a second usage query. Renders nothing
 * when the current provider has no plan numbers (custom gateway, API key), which is
 * the honest state: the map must not show a fake "100%".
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
  const view = mapQuotaView(summary.usageState?.visibleSnapshot?.quota ?? null);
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
  const color =
    view.remainingPercent >= 50
      ? "var(--fungu-run)"
      : view.remainingPercent >= 20
        ? "var(--fungu-ask)"
        : "var(--fungu-err)";

  return (
    <button
      type="button"
      data-testid="project-map-quota"
      className="fungu-chip fungu-chip-quota"
      title={title}
      aria-label={title}
      onClick={onOpenSettings}
    >
      <span className="fungu-chip-dot" style={{ backgroundColor: color }} aria-hidden="true" />
      {intl.formatMessage({ id: "map.quota.chip" }, { percent })}
    </button>
  );
}
