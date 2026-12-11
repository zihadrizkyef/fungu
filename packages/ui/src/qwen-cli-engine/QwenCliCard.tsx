import { CircleIcon, LoaderCircle, RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button.js";
import { Checkbox } from "@/components/ui/checkbox.js";
import { Switch } from "@/components/ui/switch.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { cn } from "@/components/lib/utils.js";
import { SettingsGroupCard, SettingsRow } from "@/settings/SettingsPageParts.js";
import { QWEN_CLI_TONE_CLASS, type QwenCliSettingsState } from "./contract.js";

/**
 * Settings → Model → panel detail "Qwen CLI" (docs/fungu/qwen-cli.md, Q13). State dimiliki
 * `useQwenCliSettings` dan diteruskan ke sini: sakelar + model tercentang hidup di AppSettings,
 * status binary dan daftar model dari `qwen-cli-service` Host lokal (store yang sama dengan
 * composer). Login Qwen tetap di terminal user — Fungu tidak pernah membaca `~/.qwen/*`,
 * hanya menampilkan petunjuk: jalankan `qwen`, lalu `/auth`, dan PENTING memilih
 * model/provider di dalamnya (kredensial saja tanpa `security.auth.selectedType` tetap
 * ditolak ACP; Temuan Q0, dikunci Q1). Model satu grup datar — Qwen tidak melaporkan
 * provider seperti opencode.
 */
export function QwenCliCard({ qwen }: { qwen: QwenCliSettingsState }) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string>) => intl.formatMessage({ id }, values);

  const status = qwen.status;
  const statusText = !status
    ? t("settings.qwenCli.status.checking")
    : !status.installed
      ? t(
          status.reason === "not-found"
            ? "settings.qwenCli.status.notFound"
            : "settings.qwenCli.status.failed",
        )
      : t("settings.qwenCli.status.ready", { version: status.version ?? "?" });
  const source = qwen.models?.source ?? null;
  const models = source === "qwen" ? qwen.models?.models ?? [] : [];
  // Petunjuk login hanya untuk `needs-login` (-32000 dari session/new); `unavailable`
  // (binary hilang/crash) cukup diwakili baris status + modelsUnavailable.
  const needsLogin = qwen.enabled && qwen.modelsLoaded && source === "needs-login";
  const modelsMissing =
    qwen.enabled &&
    !qwen.checking &&
    qwen.modelsLoaded &&
    source !== "needs-login" &&
    models.length === 0;

  return (
    <section className="space-y-3" data-testid="qwen-cli-card">
      <SettingsGroupCard>
        <SettingsRow
          label={
            <span className="flex items-center gap-2">
              <CircleIcon
                aria-hidden="true"
                data-qwen-status={qwen.tone}
                className={cn("size-2 shrink-0 fill-current", QWEN_CLI_TONE_CLASS[qwen.tone])}
              />
              {t("settings.qwenCli.title")}
            </span>
          }
          description={t("settings.qwenCli.description")}
          control={
            <Switch
              aria-label={t("settings.qwenCli.title")}
              checked={qwen.enabled}
              disabled={qwen.saving}
              onCheckedChange={(checked) => void qwen.setEnabled(checked)}
            />
          }
        />
        {qwen.enabled ? (
          <SettingsRow
            label={t("settings.qwenCli.statusLabel")}
            description={<span data-testid="qwen-cli-status">{statusText}</span>}
            control={
              <Button
                variant="outline"
                size="sm"
                disabled={qwen.checking}
                onClick={() => void qwen.recheck()}
              >
                {qwen.checking ? (
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCwIcon aria-hidden="true" />
                )}
                {t("settings.qwenCli.recheck")}
              </Button>
            }
          />
        ) : null}
        {needsLogin ? (
          <SettingsRow
            label={t("settings.qwenCli.loginLabel")}
            description={
              <span data-testid="qwen-cli-login-hint" className="text-warning">
                {t("settings.qwenCli.loginHint")}
              </span>
            }
            control={null}
          />
        ) : null}
        {qwen.enabled && models.length > 0 ? (
          <SettingsRow
            label={t("settings.qwenCli.modelsLabel")}
            description={t("settings.qwenCli.modelsDescription")}
            control={null}
            detail={
              <div className="space-y-3" data-testid="qwen-cli-models">
                <ul className="grid gap-1 sm:grid-cols-2">
                  {models.map((model) => {
                    const id = `qwen-model-${model.value}`;
                    return (
                      <li key={model.value}>
                        <label
                          htmlFor={id}
                          className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-surface"
                        >
                          <Checkbox
                            id={id}
                            className="mt-0.5"
                            checked={qwen.isModelVisible(model.value)}
                            disabled={qwen.saving}
                            onCheckedChange={(checked) =>
                              void qwen.setModelVisible(model.value, checked === true)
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
            }
          />
        ) : null}
        {modelsMissing ? (
          <SettingsRow
            label={t("settings.qwenCli.modelsLabel")}
            description={t("settings.qwenCli.modelsUnavailable")}
            control={null}
          />
        ) : null}
      </SettingsGroupCard>
    </section>
  );
}
