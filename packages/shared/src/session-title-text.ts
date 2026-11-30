/**
 * 会话标题用的可读文本。
 *
 * composer 会把 skill/文件 mention 序列化成 Markdown 链接
 * （`[$mulai-sesi](C:\...\SKILL.md)`）。该语法属于消息渲染和解析，对标题只是噪音：
 * `titleFromInput` 直接截断会让侧栏显示 `[$mulai-sesi](C:\Users\...)`，标题 sidecar
 * 也会把整串路径当成素材照抄。这里在生成标题前还原成人类可读的 label
 * （docs/fungu/session-title-skill-mention.md）。
 *
 * 放在 shared 而不是 core：chat Claude 的标题由 bootstrap 发起，但种子文本必须与
 * core 的 `first_input` 用同一份规则，不能再抄一份（docs/fungu/session-title-ai.md）。
 */

const MENTION_LINK_PATTERN = /\[((?:\\.|[^\\\]])*)\]\((?:<((?:\\.|[^>])*?)>|((?:\\.|[^)])*))\)/g;

function unescapeMarkdownLabel(label: string): string {
  return label.replace(/\\([\\()[\]<>])/g, "$1");
}

/** 与聊天气泡的技能显示名保持一致：`mulai-sesi` → `Mulai Sesi`。 */
function formatSkillLabel(slug: string): string {
  const trimmed = slug.trim();
  if (!trimmed) return trimmed;
  if (trimmed.includes(" ") && !trimmed.includes("-") && !trimmed.includes("_")) {
    return trimmed;
  }
  const words = trimmed.split(/[-_]/).filter(Boolean);
  if (words.length === 0) return trimmed;
  return words
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function mentionLabelText(rawLabel: string): string {
  const label = unescapeMarkdownLabel(rawLabel).trim();
  if (label.startsWith("$")) return formatSkillLabel(label.slice(1));
  if (label.startsWith("@") || label.startsWith("#")) return label.slice(1);
  // 文件/目录 mention 使用 label（文件名），丢弃无意义的 destination 路径。
  return label;
}

export function readableTitleText(input: string): string {
  return input.replace(MENTION_LINK_PATTERN, (_match, rawLabel: string) =>
    mentionLabelText(rawLabel),
  );
}
