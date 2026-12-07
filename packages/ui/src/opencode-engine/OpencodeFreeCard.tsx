import { CircleIcon, LoaderCircle, RefreshCwIcon } from "lucide-react";
import { groupOpencodeModels } from "@zcode/shared/opencode";
import { Button } from "@/components/ui/button.js";
import { Checkbox } from "@/components/ui/checkbox.js";
import { Switch } from "@/components/ui/switch.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { cn } from "@/components/lib/utils.js";
import { SettingsGroupCard, SettingsRow } from "@/settings/SettingsPageParts.js";
import { OPENCODE_FREE_TONE_CLASS, type OpencodeFreeState } from "./contract.js";

/**
 * Settings → Model → "Opencode CLI" detail panel (docs/fungu/opencode-subscription.md). The state
 * is owned by the Model settings section and passed in; the list entry shows the same tone dot.
 * Models are grouped per provider like the opencode CLI model picker. Login and account setup stay
 * inside opencode; Fungu never reads them.
 */
export function OpencodeFreeCard({ opencode }: { opencode: OpencodeFreeState }) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string>) => intl.formatMessage({ id }, values);

  const status = opencode.status;
  const statusText = !status
    ? t("settings.opencodeFree.status.checking")
    : !status.installed
      ? t(
          status.reason === "not-found"
            ? "settings.opencodeFree.status.notFound"
            : "settings.opencodeFree.status.failed",
        )
      : t("settings.opencodeFree.status.ready", { version: status.version ?? "?" });
  const hasModels = opencode.models !== null && opencode.models.models.length > 0;
  const modelGroups = opencode.models ? groupOpencodeModels(opencode.models.models) : [];

  return (
    <section className="space-y-3" data-testid="opencode-free-card">
      <SettingsGroupCard>
        <SettingsRow
          label={
            <span className="flex items-center gap-2">
              <CircleIcon
                aria-hidden="true"
                data-opencode-status={opencode.tone}
                className={cn(
                  "size-2 shrink-0 fill-current",
                  OPENCODE_FREE_TONE_CLASS[opencode.tone],
                )}
              />
              {t("settings.opencodeFree.title")}
            </span>
          }
          description={t("settings.opencodeFree.description")}
          control={
            <Switch
              aria-label={t("settings.opencodeFree.title")}
              checked={opencode.enabled}
              disabled={opencode.saving}
              onCheckedChange={(checked) => void opencode.setEnabled(checked)}
            />
          }
        />
        {opencode.enabled ? (
          <SettingsRow
            label={t("settings.opencodeFree.statusLabel")}
            description={<span data-testid="opencode-free-status">{statusText}</span>}
            control={
              <Button
                variant="outline"
                size="sm"
                disabled={opencode.checking}
                onClick={() => void opencode.recheck()}
              >
                {opencode.checking ? (
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCwIcon aria-hidden="true" />
                )}
                {t("settings.opencodeFree.recheck")}
              </Button>
            }
          />
        ) : null}
        {opencode.enabled && hasModels ? (
          <SettingsRow
            label={t("settings.opencodeFree.modelsLabel")}
            description={t("settings.opencodeFree.modelsDescription")}
            control={null}
            detail={
              <div className="space-y-3" data-testid="opencode-free-models">
                {modelGroups.map((group) => (
                  <div key={group.provider} className="space-y-1">
                    <p className="px-2 text-ui-sm font-medium text-foreground-subtle">
                      {group.provider}
                    </p>
                    <ul className="grid gap-1 sm:grid-cols-2">
                      {group.models.map((model) => {
                        const id = `opencode-model-${model.value}`;
                        return (
                          <li key={model.value}>
                            <label
                              htmlFor={id}
                              className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-surface"
                            >
                              <Checkbox
                                id={id}
                                className="mt-0.5"
                                checked={opencode.isModelVisible(model.value)}
                                disabled={opencode.saving}
                                onCheckedChange={(checked) =>
                                  void opencode.setModelVisible(model.value, checked === true)
                                }
                              />
                              <span className="min-w-0">
                                <span className="block text-ui-base text-foreground">
                                  {model.label}
                                </span>
                                <span className="block truncate text-ui-sm text-foreground-subtle">
                                  {model.value}
                                </span>
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            }
          />
        ) : null}
        {opencode.enabled && !opencode.checking && !hasModels ? (
          <SettingsRow
            label={t("settings.opencodeFree.modelsLabel")}
            description={t("settings.opencodeFree.modelsUnavailable")}
            control={null}
          />
        ) : null}
      </SettingsGroupCard>
    </section>
  );
}
