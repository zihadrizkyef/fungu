import { CircleIcon, LoaderCircle, RefreshCwIcon, XIcon } from "lucide-react";
import { CHATGPT_USAGE_URL } from "@zcode/shared/chatgpt";
import { Button } from "@/components/ui/button.js";
import { Checkbox } from "@/components/ui/checkbox.js";
import { cn } from "@/components/lib/utils.js";
import { usePlatform } from "@/hooks/usePlatform.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { SettingsGroupCard, SettingsRow } from "@/settings/SettingsPageParts.js";
import { chatGptErrorMessageId } from "./chatgptErrors.js";
import { ContinueWithChatGptButton } from "./ContinueWithChatGptButton.js";
import type { ChatGptTone, ChatGptUiState } from "./contract.js";

const TONE_CLASS: Record<ChatGptTone, string> = {
  ready: "text-success",
  attention: "text-warning",
  error: "text-destructive",
  neutral: "text-foreground-subtlest",
};

/**
 * Pengaturan → Model → "ChatGPT" (docs/fungu/chatgpt-sebagai-model.md, task C). State dimiliki
 * section Model dan dioper ke sini; daftar navigasi memakai titik warna yang sama.
 */
export function ChatGptCard({ chatGpt }: { chatGpt: ChatGptUiState }) {
  const { intl } = useZCodeIntl();
  const platform = usePlatform();
  const t = (id: string) => intl.formatMessage({ id });

  const { status, models, loginPending } = chatGpt;
  const state = status?.state;
  const accountText = status?.account?.email ?? status?.account?.name;
  const signedIn = Boolean(state) && state !== "signed-out";
  const failure = chatGpt.failure ?? status?.errorCode;

  const statusText = !status
    ? t("settings.chatgpt.status.checking")
    : state === "signed-out"
      ? t("settings.chatgpt.signedOut.description")
      : state === "ready"
        ? t("settings.chatgpt.status.ready")
        : failure
          ? t(chatGptErrorMessageId(failure))
          : "";

  const loginControl = loginPending ? (
    <Button type="button" variant="outline" size="sm" onClick={chatGpt.cancelLogin}>
      <LoaderCircle className="animate-spin" aria-hidden="true" />
      {t("settings.chatgpt.loginWaiting")}
      <XIcon className="ml-0.5 opacity-45" aria-hidden="true" />
    </Button>
  ) : state === "signed-out" || state === "reauth-required" ? (
    <ContinueWithChatGptButton onClick={() => void chatGpt.login()} />
  ) : state === "plan-not-granted" ? (
    <Button type="button" size="sm" onClick={() => void chatGpt.login({ consent: true })}>
      {t("settings.chatgpt.enablePlan")}
    </Button>
  ) : state === "error" ? (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={chatGpt.checking}
      onClick={() => void chatGpt.refresh()}
    >
      <RefreshCwIcon aria-hidden="true" />
      {t("settings.chatgpt.recheck")}
    </Button>
  ) : null;

  return (
    <section className="space-y-3" data-testid="chatgpt-card">
      <SettingsGroupCard>
        <SettingsRow
          label={
            <span className="flex items-center gap-2">
              <CircleIcon
                aria-hidden="true"
                data-chatgpt-status={chatGpt.tone}
                className={cn("size-2 shrink-0 fill-current", TONE_CLASS[chatGpt.tone])}
              />
              {state === "signed-out" ? t("settings.chatgpt.signedOut.title") : "ChatGPT"}
            </span>
          }
          description={
            <span data-testid="chatgpt-status">
              {statusText}
              {chatGpt.failure && (state === "signed-out" || state === "ready") ? (
                <span role="alert" className="mt-1 block text-destructive">
                  {t(chatGptErrorMessageId(chatGpt.failure))}
                </span>
              ) : null}
              {chatGpt.revocationUnconfirmed ? (
                <span role="alert" className="mt-1 block text-warning">
                  {t("settings.chatgpt.revocationUnconfirmed")}
                </span>
              ) : null}
            </span>
          }
          control={loginControl}
          detail={
            // 退出后再登录会沿用已保存的 client_id，换成别的账号会被拒绝；失败时必须给出换账号入口。
            state === "signed-out" && chatGpt.failure && !loginPending ? (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto px-0"
                onClick={() => void chatGpt.login({ newAccount: true })}
              >
                {t("settings.chatgpt.otherAccount")}
              </Button>
            ) : null
          }
        />
        {signedIn ? (
          <SettingsRow
            label={accountText ?? t("settings.chatgpt.accountUnknown")}
            description={
              <span className="flex flex-wrap gap-x-4">
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto px-0"
                  onClick={() => platform.openExternal(CHATGPT_USAGE_URL)}
                >
                  {t("settings.chatgpt.manageUsage")}
                </Button>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto px-0"
                  disabled={loginPending}
                  onClick={() => void chatGpt.login({ newAccount: true })}
                >
                  {t("settings.chatgpt.otherAccount")}
                </Button>
              </span>
            }
            control={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void chatGpt.logout()}
              >
                {t("settings.chatgpt.logout")}
              </Button>
            }
          />
        ) : null}
        {state === "ready" ? (
          <SettingsRow
            label={t("settings.chatgpt.modelsLabel")}
            description={t("settings.chatgpt.modelsDescription")}
            control={
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={chatGpt.checking}
                onClick={() => void chatGpt.refresh()}
              >
                <RefreshCwIcon
                  className={cn(chatGpt.checking && "animate-spin")}
                  aria-hidden="true"
                />
                {t("settings.chatgpt.reloadModels")}
              </Button>
            }
            detail={
              models ? (
                <ul className="grid gap-1 sm:grid-cols-2" data-testid="chatgpt-models">
                  {models.map((model) => {
                    const id = `chatgpt-model-${model.id}`;
                    return (
                      <li key={model.id}>
                        <label
                          htmlFor={id}
                          className="flex cursor-pointer items-start gap-2 px-2 py-1.5"
                        >
                          <Checkbox
                            id={id}
                            className="mt-0.5"
                            checked={chatGpt.isModelVisible(model.id)}
                            disabled={chatGpt.saving}
                            onCheckedChange={(checked) =>
                              void chatGpt.setModelVisible(model.id, checked === true)
                            }
                          />
                          <span className="min-w-0">
                            <span className="block text-ui-base text-foreground">
                              {model.displayName}
                            </span>
                            <span className="block truncate text-ui-sm text-foreground-subtle">
                              {model.description || model.id}
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              ) : null
            }
          />
        ) : null}
      </SettingsGroupCard>
    </section>
  );
}
