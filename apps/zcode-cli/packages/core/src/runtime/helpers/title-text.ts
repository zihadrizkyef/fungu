/**
 * 规则只有一份：实现在 `@zcode/shared/session-title-text`，因为 chat Claude 的标题由
 * bootstrap 生成，必须和 core 的 `first_input` 用同一套 mention 还原规则
 * （docs/fungu/session-title-skill-mention.md、docs/fungu/session-title-ai.md）。
 */
export { readableTitleText } from "@zcode/shared/session-title-text";
