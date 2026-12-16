import { CircleIcon, LogInIcon, LoaderCircle, RefreshCwIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button.js";
import { Checkbox } from "@/components/ui/checkbox.js";
import { Switch } from "@/components/ui/switch.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { cn } from "@/components/lib/utils.js";
import { SettingsGroupCard, SettingsRow } from "@/settings/SettingsPageParts.js";
import { CLAUDE_SUBSCRIPTION_TONE_CLASS, type ClaudeAgentUiState } from "./contract.js";

/**
 * Settings → Model → "Claude Agent" detail panel (docs/fungu/claude-sebagai-model.md): Claude as a
 * plain model of the ZCode agent. The state is owned by the Model settings section and passed in;
 * the list entry shows the same tone dot. Login starts the official `claude auth login` (browser);
 * Fungu never reads the login itself.
 */
export function ClaudeAgentCard({ claude }: { claude: ClaudeAgentUiState }) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string>) => intl.formatMessage({ id }, values);

  const status = claude.status;
  const statusText = !status
    ? t("settings.claudeAgent.status.checking")
    : status.state === "ready"
      ? t("settings.claudeAgent.status.ready", { version: status.version ?? "?" })
      : status.state === "needs-login"
        ? t("settings.claudeAgent.status.needsLogin")
        : status.state === "needs-update"
          ? t("settings.claudeAgent.status.needsUpdate", { minVersion: status.minVersion })
          : status.state === "not-found"
            ? t("settings.claudeAgent.status.notFound")
            : status.state === "failed"
              ? t("settings.claudeAgent.status.failed")
              : t("settings.claudeAgent.status.unknown", { version: status.version ?? "?" });
  // Login only helps when `claude` is new enough and not logged in; an old version needs an update.
  const showLogin = status?.state === "needs-login";

  return (
    <section className="space-y-3" data-testid="claude-agent-card">
      <SettingsGroupCard>
        <SettingsRow
          label={
            <span className="flex items-center gap-2">
              <CircleIcon
                aria-hidden="true"
                data-claude-status={claude.tone}
                className={cn(
                  "size-2 shrink-0 fill-current",
                  CLAUDE_SUBSCRIPTION_TONE_CLASS[claude.tone],
                )}
              />
              {t("settings.claudeAgent.title")}
            </span>
          }
          description={t("settings.claudeAgent.description")}
          control={
            <Switch
              aria-label={t("settings.claudeAgent.title")}
              checked={claude.enabled}
              disabled={claude.saving}
              onCheckedChange={(checked) => void claude.setEnabled(checked)}
            />
          }
        />
        {claude.enabled ? (
          <SettingsRow
            label={t("settings.claudeAgent.statusLabel")}
            description={<span data-testid="claude-agent-status">{statusText}</span>}
            control={
              <div className="flex items-center gap-2">
                {showLogin ? (
                  <Button
                    variant={claude.loginPending ? "outline" : "default"}
                    size="sm"
                    title={
                      claude.loginPending ? t("settings.claudeSubscription.loginCancel") : undefined
                    }
                    onClick={claude.loginPending ? claude.cancelLogin : claude.startLogin}
                    data-testid="claude-agent-login"
                  >
                    {claude.loginPending ? (
                      <LoaderCircle className="animate-spin" aria-hidden="true" />
                    ) : (
                      <LogInIcon aria-hidden="true" />
                    )}
                    {t(
                      claude.loginPending
                        ? "settings.claudeSubscription.loginWaiting"
                        : "settings.claudeSubscription.login",
                    )}
                    {claude.loginPending ? (
                      <XIcon className="ml-0.5 opacity-45" aria-hidden="true" />
                    ) : null}
                  </Button>
                ) : null}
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
              </div>
            }
          />
        ) : null}
        {claude.enabled && claude.models ? (
          <SettingsRow
            label={t("settings.claudeSubscription.modelsLabel")}
            description={t(
              claude.models.source === "cli"
                ? "settings.claudeAgent.modelsDescription"
                : "settings.claudeSubscription.modelsFallback",
            )}
            control={null}
            detail={
              <ul className="grid gap-1 sm:grid-cols-2" data-testid="claude-agent-models">
                {claude.models.models.map((model) => {
                  const id = `claude-agent-model-${model.value}`;
                  return (
                    <li key={model.value}>
                      <label htmlFor={id} className="flex cursor-pointer items-start gap-2 px-2 py-1.5">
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
