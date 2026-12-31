import type { ReactNode } from "react";
import { type BuiltinModelProviderId, type OAuthProviderId } from "@zcode/shared";
import {
  BotIcon,
  CpuIcon,
  MessageCircleIcon,
  PackageIcon,
  SparklesIcon,
  TerminalIcon,
} from "lucide-react";
import { ProviderLogo } from "./ProviderLogo.js";
import {
  CODING_PLAN_PROVIDER_SPECS,
  PRESET_PROVIDER_SPEC_BY_ID,
  type ModelProviderNavItem,
} from "./constants.js";

/** 左侧导航中「Claude 订阅」入口的固定 key（不属于任何 provider）。 */
export const CLAUDE_SUBSCRIPTION_NODE_KEY = "claude-subscription";

/** Kunci tetap entri "Claude Agent" di navigasi kiri (bukan provider). */
export const CLAUDE_AGENT_NODE_KEY = "claude-agent";

/** Kunci tetap entri "ChatGPT" di navigasi kiri. */
export const CHATGPT_NODE_KEY = "chatgpt";

/** 左侧导航中「Opencode (Free)」入口的固定 key；定义在 opencode-engine 合同里避免重复。 */
export { OPENCODE_FREE_NODE_KEY } from "@/opencode-engine/contract.js";

/** 左侧导航中「Qwen CLI」入口的固定 key；定义在 qwen-cli-engine 合同里避免重复。 */
export { QWEN_CLI_NODE_KEY } from "@/qwen-cli-engine/contract.js";

export function createPresetProviderNodeKey(id: BuiltinModelProviderId): string {
  return `preset:${id}`;
}

export function createCodingPlanProviderNodeKey(id: BuiltinModelProviderId): string {
  return `coding-plan:${id}`;
}

export function createCustomProviderNodeKey(id: string): string {
  return `custom:${id}`;
}

export function resolveOAuthProviderIdByPreset(
  presetId: BuiltinModelProviderId,
): OAuthProviderId | null {
  return (
    PRESET_PROVIDER_SPEC_BY_ID.get(presetId)?.oauthProviderId ??
    CODING_PLAN_PROVIDER_SPECS.find((spec) => spec.id === presetId)?.oauthProviderId ??
    null
  );
}

export function resolveModelProviderNavLogo(item: ModelProviderNavItem) {
  // 品牌主入口沿用 Start 导航 ID，但不能因此显示体验套餐图标。
  if (item.type === "preset") return item.logo;
  return "provider" in item ? item.provider?.config.logo : undefined;
}

export function renderModelProviderNavIcon(item: ModelProviderNavItem): ReactNode {
  if (item.type === "claudeSubscription") {
    return <SparklesIcon className="size-4 shrink-0" />;
  }
  if (item.type === "claudeAgent") {
    return <CpuIcon className="size-4 shrink-0" />;
  }
  if (item.type === "chatgpt") {
    return <MessageCircleIcon className="size-4 shrink-0" />;
  }
  if (item.type === "opencodeFree") {
    return <TerminalIcon className="size-4 shrink-0" />;
  }
  if (item.type === "qwenCli") {
    return <BotIcon className="size-4 shrink-0" />;
  }
  if ("provider" in item && item.provider) {
    return <ProviderLogo logo={resolveModelProviderNavLogo(item)} className="size-4" />;
  }
  return <PackageIcon className="size-4 shrink-0" />;
}

export function fuzzyMatch(text: string, query: string): boolean {
  const normalizedText = text.trim().toLowerCase();
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return true;
  }

  const queryParts = normalizedQuery.split(/\s+/).filter(Boolean);
  return queryParts.every((part) => {
    let searchIndex = 0;
    for (const char of part) {
      const foundIndex = normalizedText.indexOf(char, searchIndex);
      if (foundIndex < 0) {
        return false;
      }
      searchIndex = foundIndex + 1;
    }
    return true;
  });
}

export function handleEndpointSuggestionPopoverOpenAutoFocus({
  keepInputFocus,
  preventDefault,
  focusInput,
}: {
  keepInputFocus: boolean;
  preventDefault: () => void;
  focusInput: () => void;
}): boolean {
  if (!keepInputFocus) {
    return false;
  }

  preventDefault();
  focusInput();
  return true;
}

export function resolveEndpointSuggestionOpenRequest({
  nowMs,
  suppressOpenUntilMs,
}: {
  nowMs: number;
  suppressOpenUntilMs: number;
}): { shouldOpen: boolean } {
  return { shouldOpen: nowMs >= suppressOpenUntilMs };
}
