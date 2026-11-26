import { CircleIcon, LoaderCircle, RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button.js";
import { Checkbox } from "@/components/ui/checkbox.js";
import { Switch } from "@/components/ui/switch.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { cn } from "@/components/lib/utils.js";
import { SettingsGroupCard, SettingsRow } from "@/settings/SettingsPageParts.js";
import type { ClaudeSubscriptionTone } from "./contract.js";
import { useClaudeSubscription } from "./useClaudeSubscription.js";

const TONE_CLASS: Record<ClaudeSubscriptionTone, string> = {
  ready: "text-success",
  attention: "text-warning",
  error: "text-destructive",
  neutral: "text-foreground-subtlest",
};

/**
 * Settings → Model: "Claude subscription" card (docs/claude-subscription.md). Shown only when
 * the local Host provides `claude-cli-service` (desktop). Fungu never touches the Claude
 * login; the user logs in with `claude auth login` in a terminal.
 */
export function ClaudeSubscriptionCard() {
  const { intl } = useZCodeIntl();
  const claude = useClaudeSubscription();
  if (!claude.available) return null;
  const t = (id: string, values?: Record<string, string>) => intl.formatMessage({ id }, values);

  const status = claude.status;
  const statusText = !status
    ? t("settings.claudeSubscription.status.checking")
    : !status.installed
      ? t(
          status.reason === "not-found"
            ? "settings.claudeSubscription.status.notFound"
            : "settings.claudeSubscription.status.failed",
        )
      : status.login === "logged-in"
        ? t("settings.claudeSubscription.status.ready", { version: status.version ?? "?" })
        : status.login === "unknown"
          ? t("settings.claudeSubscription.status.loginUnknown", { version: status.version ?? "?" })
          : t("settings.claudeSubscription.status.loginRequired");

  return (
    <section className="space-y-3" data-testid="claude-subscription-card">
      <SettingsGroupCard>
        <SettingsRow
          label={
            <span className="flex items-center gap-2">
              <CircleIcon
                aria-hidden="true"
                data-claude-status={claude.tone}
                className={cn("size-2 shrink-0 fill-current", TONE_CLASS[claude.tone])}
              />
              {t("settings.claudeSubscription.title")}
            </span>
          }
          description={t("settings.claudeSubscription.description")}
          control={
            <Switch
              aria-label={t("settings.claudeSubscription.title")}
              checked={claude.enabled}
              disabled={claude.saving}
              onCheckedChange={(checked) => void claude.setEnabled(checked)}
            />
          }
        />
        {claude.enabled ? (
          <SettingsRow
            label={t("settings.claudeSubscription.statusLabel")}
            description={
              <span data-testid="claude-subscription-status">
                {statusText}
                {status && status.installed && status.login !== "logged-in" ? (
                  <>
                    {" "}
                    <code className="rounded bg-surface px-1 py-0.5 text-ui-sm">
                      claude auth login
                    </code>
                  </>
                ) : null}
              </span>
            }
            control={
              <Button
                variant="outline"
                size="sm"
                disabled={claude.checking}
                onClick={() => void claude.recheck()}
              >
                {claude.checking ? (
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCwIcon aria-hidden="true" />
                )}
                {t("settings.claudeSubscription.recheck")}
              </Button>
            }
          />
        ) : null}
        {claude.enabled && claude.models ? (
          <SettingsRow
            label={t("settings.claudeSubscription.modelsLabel")}
            description={t(
              claude.models.source === "cli"
                ? "settings.claudeSubscription.modelsDescription"
                : "settings.claudeSubscription.modelsFallback",
            )}
            control={null}
            detail={
              <ul className="grid gap-1 sm:grid-cols-2" data-testid="claude-subscription-models">
                {claude.models.models.map((model) => {
                  const id = `claude-model-${model.value}`;
                  return (
                    <li key={model.value}>
                      <label
                        htmlFor={id}
                        className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-surface"
                      >
                        <Checkbox
                          id={id}
                          className="mt-0.5"
                          checked={claude.isModelVisible(model.value)}
                          disabled={claude.saving}
                          onCheckedChange={(checked) =>
                            void claude.setModelVisible(model.value, checked === true)
                          }
                        />
                        <span className="min-w-0">
                          <span className="block text-ui-base text-foreground">{model.label}</span>
                          <span className="block truncate text-ui-sm text-foreground-subtle">
                            {model.description || model.value}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            }
          />
        ) : null}
      </SettingsGroupCard>
    </section>
  );
}
