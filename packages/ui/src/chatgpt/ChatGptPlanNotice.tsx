import { CHATGPT_USAGE_URL } from "@zcode/shared/chatgpt";
import { Button } from "@/components/ui/button.js";
import { usePlatform } from "@/hooks/usePlatform.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { isChatGptProvider } from "./chatgptProvider.js";

/** "Using ChatGPT plan" di bawah composer selama model `chatgpt/*` dipilih (desktop dan ponsel). */
export function ChatGptPlanNotice({ providerId }: { providerId: string | undefined }) {
  const { intl } = useZCodeIntl();
  const platform = usePlatform();
  if (!isChatGptProvider(providerId)) return null;
  return (
    <div
      data-testid="chatgpt-plan-notice"
      className="flex flex-wrap items-center justify-end gap-x-2 px-2 pt-1 text-ui-sm text-foreground-subtle"
    >
      <span>{intl.formatMessage({ id: "chatgpt.composer.usingPlan" })}</span>
      <Button
        type="button"
        variant="link"
        size="sm"
        className="h-auto px-0 text-ui-sm"
        onClick={() => platform.openExternal(CHATGPT_USAGE_URL)}
      >
        {intl.formatMessage({ id: "settings.chatgpt.manageUsage" })}
      </Button>
    </div>
  );
}
