import { z } from "zod";

export const appToolSearchModeSchema = z.enum(["auto", "local", "off"]);
export type AppToolSearchMode = z.infer<typeof appToolSearchModeSchema>;
/**
 * App 设置缺省的 ToolSearch 模式：设置 schema、Host 偏好响应与设置页初始显示都读这一处。
 * 独立 CLI 不读 App 设置，默认值另行定义；旧 Host 协议响应缺字段时仍按 off 解析。
 */
export const DEFAULT_APP_TOOL_SEARCH_MODE: AppToolSearchMode = "off";

export const APP_RUNTIME_PREFERENCES_CHANGED_BROADCAST_CHANNEL = "settings:app-runtime-preferences";
export const ASK_USER_QUESTION_E2E_CLOCK_SCALE_ENV = "ZCODE_E2E_ASK_USER_QUESTION_CLOCK_SCALE";

export const appRuntimePreferencesChangedBroadcastPayloadSchema = z
  .object({
    askUserQuestionAutoResolutionEnabled: z.boolean(),
    modelIoFullRetentionEnabled: z.boolean().default(false),
    pluginAutoRecommendationEnabled: z.boolean().default(false),
    // Fungu: docs/fungu/batas-auto-compact.md
    externalEngineAutoCompactTokens: z.number().int().nonnegative().optional(),
  })
  .strict();

export type AppRuntimePreferencesChangedBroadcastPayload = z.infer<
  typeof appRuntimePreferencesChangedBroadcastPayloadSchema
>;

/** Fungu: batas token auto-compact mesin luar (docs/fungu/batas-auto-compact.md). `0` = ikuti mesin. */
export const DEFAULT_EXTERNAL_ENGINE_AUTO_COMPACT_TOKENS = 400_000;

export const EXTERNAL_ENGINE_AUTO_COMPACT_TOKEN_OPTIONS: readonly number[] = [
  0,
  100_000,
  200_000,
  300_000,
  DEFAULT_EXTERNAL_ENGINE_AUTO_COMPACT_TOKENS,
  500_000,
  600_000,
  800_000,
  1_000_000,
];
