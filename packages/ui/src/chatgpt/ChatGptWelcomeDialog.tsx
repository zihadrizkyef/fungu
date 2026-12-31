import { Button } from "@/components/ui/button.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { logger } from "@/logger.js";
import { useChatGptStore } from "./chatgptStore.js";

/** Modal sekali saat paket ChatGPT pertama kali aktif. */
export function ChatGptWelcomeDialog() {
  const { intl } = useZCodeIntl();
  const services = useBaseWorkspaceServices();
  const { settings, update } = useSettings({ services });
  const ready = useChatGptStore((state) => state.status?.state === "ready");
  const open =
    Boolean(services.chatGptService) && ready && Boolean(settings) && !settings?.chatgptWelcomeSeen;
  const dismiss = (): void => {
    void update({ chatgptWelcomeSeen: true }).catch((cause: unknown) => {
      logger.warn("[chatgpt] saving settings failed", { error: String(cause) });
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : dismiss())}>
      <DialogContent className="max-w-md" data-testid="chatgpt-welcome">
        <DialogHeader>
          <DialogTitle>{intl.formatMessage({ id: "chatgpt.welcome.title" })}</DialogTitle>
          <DialogDescription>
            {intl.formatMessage({ id: "chatgpt.welcome.description" })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" onClick={dismiss}>
            {intl.formatMessage({ id: "chatgpt.welcome.confirm" })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
