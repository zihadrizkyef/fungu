import { LoaderCircle, LogInIcon } from "lucide-react";
import { Button } from "@/components/ui/button.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useClaudeLogin } from "./useClaudeLogin.js";

/** Error code from `classifyClaudeChatError` when the Claude CLI is not logged in. */
export const CLAUDE_LOGIN_REQUIRED_ERROR_CODE = "fungu.claude.loginRequired";

/**
 * Login button inside the chat error banner for `fungu.claude.loginRequired`.
 * Starts the official `claude auth login`; after login the banner is dismissed so the user
 * can retry. Renders nothing when the local Host has no `claude-cli-service` (Web, remote).
 */
export function ClaudeLoginErrorAction({ onLoggedIn }: { onLoggedIn?: () => void }) {
  const { intl } = useZCodeIntl();
  const services = useBaseWorkspaceServices();
  const login = useClaudeLogin({
    service: services.claudeCliService,
    onStatus: (status) => {
      if (status.installed && status.login === "logged-in") onLoggedIn?.();
    },
  });
  if (!services.claudeCliService) return null;
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      className="shrink-0 gap-1.5"
      data-testid="chat-error-claude-login"
      disabled={login.pending}
      onClick={login.start}
    >
      {login.pending ? (
        <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <LogInIcon className="size-3.5" aria-hidden="true" />
      )}
      {intl.formatMessage({
        id: login.pending ? "chat.toolbar.claudeLogin.waiting" : "chat.toolbar.claudeLogin",
      })}
    </Button>
  );
}
