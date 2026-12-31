// ============================================================
// Agent Tool - Subagent orchestration tool
// ============================================================
// 支持基于配置的子代理和异步启动。

import { z } from "zod";
import type { ToolCallId, TraceId } from "../interfaces/shared.js";
import type { ModelUsage } from "../model/index.js";
import { toToolJsonSchema } from "./json-schema.js";

export const AgentType = {
  GeneralPurpose: "general-purpose",
  Explore: "Explore",
} as const;

export type AgentType = string;

// Agent 总在后台运行时（开关打开，缺省）的输入，没有 run_in_background（07-subagent.md「ZCode 当前实现」）。
// 不能改成 strict：模型和插件指令仍会传这个字段，非 strict 的解析把它丢掉，不报参数错误。
const AgentBaseInputSchema = z.object({
  description: z.string().describe("A short (3-5 word) description of the task"),
  prompt: z.string().describe("The task for the agent to perform"),
  subagent_type: z
    .string()
    .optional()
    .describe("The type of specialized agent to use for this task"),
});

// Fungu C9（docs/fungu/claude-sebagai-model.md）：调用级 model。上游为避免历史 tool call 持续生成
// 旧 override 而不暴露它。C12：主代理可自行按任务选模型与档位；描述要求每次重新判断，不沿用旧值。
const AgentModelInputShape = {
  model: z
    .string()
    .optional()
    .describe(
      "Model and reasoning effort for this agent, as `providerId/modelId$effort`. `$effort` is optional and defaults to medium when the model offers it, otherwise its highest level; a bare model id means the current provider. Choose it yourself per task: a cheaper model for well-specified work, a stronger one or higher effort for hard reasoning, or omit it to use the agent type's own model, else the session model. A model or effort the user names always wins. Do not guess ids or levels: take them from ListModels, and stay on the current provider unless the user names another. If the user names a model where an agent type is expected (for example \"a haiku agent\"), pass it here, not in subagent_type.",
    ),
};

export const AgentInputSchema = AgentBaseInputSchema.extend(AgentModelInputShape);

// 开关关闭时的输入：可选 run_in_background，省略时前台。字段排在最后，与开关出现前的 schema 字节相同。
export const AgentInputWithBackgroundSchema = AgentBaseInputSchema.extend({
  run_in_background: z
    .boolean()
    .optional()
    .describe(
      "Set to true to run this agent in the background. You will be notified when it completes.",
    ),
  ...AgentModelInputShape,
});

export type AgentInput = z.infer<typeof AgentInputWithBackgroundSchema>;

export const AgentInputJsonSchema = toToolJsonSchema(AgentInputSchema);

export const AgentInputWithBackgroundJsonSchema = toToolJsonSchema(AgentInputWithBackgroundSchema);

export interface AgentTextContentBlock {
  type: "text";
  text: string;
}

export interface AgentCompletedOutput {
  status: "completed";
  agentId: string;
  agentType: AgentType;
  description: string;
  prompt: string;
  content: AgentTextContentBlock[];
  totalToolUseCount: number;
  totalDurationMs: number;
  totalTokens?: number;
  usage?: ModelUsage;
}

export interface AgentBackgroundedOutput {
  status: "async_launched";
  isAsync: true;
  agentId: string;
  agentType: AgentType;
  description: string;
  prompt: string;
  childSessionId: string;
  backgroundTaskId: string;
  outputFile: string;
  canReadOutputFile: boolean;
}

export type AgentOutput = AgentCompletedOutput | AgentBackgroundedOutput;

export const AgentTextContentBlockSchema = z
  .object({
    type: z.literal("text"),
    text: z.string(),
  })
  .strict();

export const AgentCompletedOutputSchema = z
  .object({
    status: z.literal("completed"),
    agentId: z.string(),
    agentType: z.string(),
    description: z.string(),
    prompt: z.string(),
    content: z.array(AgentTextContentBlockSchema),
    totalToolUseCount: z.number().int().nonnegative(),
    totalDurationMs: z.number().int().nonnegative(),
    totalTokens: z.number().int().nonnegative().optional(),
    usage: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export const AgentBackgroundedOutputSchema = z
  .object({
    status: z.literal("async_launched"),
    isAsync: z.literal(true),
    agentId: z.string(),
    agentType: z.string(),
    description: z.string(),
    prompt: z.string(),
    childSessionId: z.string(),
    backgroundTaskId: z.string(),
    outputFile: z.string(),
    canReadOutputFile: z.boolean(),
  })
  .strict();

export const AgentOutputSchema = z.union([
  AgentCompletedOutputSchema,
  AgentBackgroundedOutputSchema,
]);

export const AgentOutputJsonSchema = toToolJsonSchema(AgentOutputSchema);

/**
 * 同步子代理开始运行后失败时，runner 交给 Agent 工具、只给模型的交接数据。
 * 挂在抛出的错误上且不可枚举，不放进 `context`：日志序列化 `context`，UI 摘要读 cause 链，
 * 两边都不会带上部分报告。
 */
export const AgentFailureHandbackSchema = z
  .object({
    agentId: z.string(),
    report: z.string().optional(),
    totalToolUseCount: z.number().int().nonnegative(),
    totalDurationMs: z.number().int().nonnegative(),
    totalTokens: z.number().int().nonnegative().optional(),
  })
  .strict();

export type AgentFailureHandback = z.infer<typeof AgentFailureHandbackSchema>;

const AGENT_FAILURE_HANDBACK_PROPERTY = "agentFailureHandback";

/**
 * 在原错误上挂交接数据，返回同一个对象。
 * 修复原因：曾用 `Object.create` + `getOwnPropertyDescriptors` 复制错误再挂数据。Node 的 `stack`
 * 是读原对象内部槽的 accessor，复制品上读到 undefined，`tool_call_error` 与结果里的 stack 随之丢失。
 * 现在只加一个不可枚举属性，不改任何已有字段，错误身份与 stack 不变；对象不可扩展时不挂。
 */
export function withAgentFailureHandback<T extends Error>(
  error: T,
  handback: AgentFailureHandback,
): T {
  Reflect.defineProperty(error, AGENT_FAILURE_HANDBACK_PROPERTY, {
    configurable: true,
    enumerable: false,
    value: handback,
  });
  return error;
}

export function readAgentFailureHandback(error: unknown): AgentFailureHandback | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const parsed = AgentFailureHandbackSchema.safeParse(
    (error as Record<string, unknown>)[AGENT_FAILURE_HANDBACK_PROPERTY],
  );
  return parsed.success ? parsed.data : undefined;
}

export interface AgentToolCall {
  id: ToolCallId;
  name: "Agent";
  input: AgentInput;
  traceId: TraceId;
  startedAt: Date;
}

export interface AgentToolResult {
  toolCallId: ToolCallId;
  output: AgentOutput;
  traceId: TraceId;
  durationMs: number;
}

export const AgentErrorCode = {
  SUBAGENT_UNAVAILABLE: "agent_subagent_unavailable",
  BACKGROUND_UNAVAILABLE: "agent_background_unavailable",
  UNKNOWN_AGENT_TYPE: "agent_unknown_type",
  MODEL_UNRESOLVED: "agent_model_unresolved",
  CHILD_RUNTIME_FAILED: "agent_child_runtime_failed",
} as const;

export type AgentErrorCode = (typeof AgentErrorCode)[keyof typeof AgentErrorCode];
