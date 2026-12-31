import { LoaderCircle, XIcon } from "lucide-react";
import { CHATGPT_USAGE_URL, type ChatGptErrorCode } from "@zcode/shared/chatgpt";
import { Button } from "@/components/ui/button.js";
import { usePlatform } from "@/hooks/usePlatform.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { ContinueWithChatGptButton } from "./ContinueWithChatGptButton.js";
import { useChatGpt } from "./useChatGpt.js";

/**
 * Tombol di banner galat chat untuk kode `fungu.chatgpt.*`. Login hanya bila Host lokal punya
 * `chatgpt-service`; "Manage usage" tersedia di mana saja.
 */
export function ChatGptErrorAction({
  code,
  onLoggedIn,
  onOpenModelSettings,
}: {
  code: ChatGptErrorCode;
  onLoggedIn?: () => void;
  onOpenModelSettings?: () => void;
}) {
  const { intl } = useZCodeIntl();
  const platform = usePlatform();
  const chatGpt = useChatGpt();
  const t = (id: string) => intl.formatMessage({ id });
  const action = (label: string, onClick: () => void) => (
    <Button type="button" variant="secondary" size="sm" className="shrink-0" onClick={onClick}>
      {label}
    </Button>
  );

  if (code === "fungu.chatgpt.quotaExhausted") {
    return action(t("settings.chatgpt.manageUsage"), () =>
      platform.openExternal(CHATGPT_USAGE_URL),
    );
  }
  if (code === "fungu.chatgpt.planNotGranted" || code === "fungu.chatgpt.modelUnavailable") {
    if (!chatGpt.available || !onOpenModelSettings) return null;
    const reload = code === "fungu.chatgpt.modelUnavailable";
    return action(
      t(reload ? "settings.chatgpt.reloadModels" : "settings.chatgpt.enablePlan"),
      () => {
        if (reload) void chatGpt.refresh();
        onOpenModelSettings();
      },
    );
  }
  const needsLogin =
    code === "fungu.chatgpt.loginRequired" || code === "fungu.chatgpt.sessionRevoked";
  if (!needsLogin || !chatGpt.available) return null;
  if (chatGpt.loginPending) {
    return (
      <Button type="button" variant="secondary" size="sm" onClick={chatGpt.cancelLogin}>
        <LoaderCircle className="animate-spin" aria-hidden="true" />
        {t("settings.chatgpt.loginWaiting")}
        <XIcon className="opacity-45" aria-hidden="true" />
      </Button>
    );
  }
  return (
    <ContinueWithChatGptButton
      onClick={() => void chatGpt.login().then((ready) => (ready ? onLoggedIn?.() : undefined))}
    />
  );
}
