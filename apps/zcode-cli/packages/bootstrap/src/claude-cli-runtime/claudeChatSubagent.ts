/**
 * Subagent activity from the Claude CLI stream (docs/fungu/subagent-aktivitas-claude.md).
 *
 * Claude runs its subagents inside the same `claude -p` process, so every line they produce comes
 * on the parent stream tagged with `parent_tool_use_id`. There is no child session to open, so the
 * activity is mapped onto the parent session's `SubagentRow` (spawn / message / stop) — the same
 * events the ZCode runtime emits for its own subagents. The UI renders them in the `Agent` card.
 */
import { SessionEventType, createToolCallId } from "@zcode/contracts";
import type { ClaudeEvent } from "@zcode/shared/claude-cli";
import type { ActiveTurn } from "./claudeChatTurn.js";

const SUBAGENT_TOOL_NAMES = new Set(["Task", "Agent"]);
const HANDBACK_TOOL_NAME = "SubagentHandback";
const HANDBACK_FRAME_START = "[Subagent hand-back]";
const HANDBACK_FRAME_END = "The report follows:";
const HANDBACK_POINTER = "This agent's report was delivered to you as a message from";
const TEXT_LIMIT = 1_200;
/** Batas total aktivitas yang dikirim ke baris subagent (snapshot ikut membawa teks ini). */
const SUMMARY_LIMIT = 12_000;
const TOOL_LINE_LIMIT = 240;
const RESULT_LIMIT = 600;

export interface ClaudeSubagentPort {
  emit(turn: ActiveTurn, type: SessionEventType, payload: unknown): void;
}

interface RunningSubagent {
  agentType: string;
  description: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/** Sama dengan id yang dipakai ToolCallScheduled, sehingga baris subagent bisa dipasangkan. */
function normalizeToolCallId(rawId: string): string {
  return String(createToolCallId(rawId));
}

function truncate(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

/**
 * Membuang bingkai harness Claude Code di depan laporan subagent; teks lain dikembalikan apa adanya.
 * Bingkai bisa didahului teks lain (mis. `<agent-message …>`), jadi penanda dicari di mana saja.
 */
export function stripSubagentHandBack(text: string): string {
  const start = text.indexOf(HANDBACK_FRAME_START);
  if (start === -1) return text;
  const end = text.indexOf(HANDBACK_FRAME_END, start + HANDBACK_FRAME_START.length);
  if (end === -1) return text;
  const report = text
    .slice(end + HANDBACK_FRAME_END.length)
    .replace(/<\/agent-message>\s*$/u, "")
    // Harness meng-indentasi setiap baris laporan; buang indentasi itu.
    .split("\n")
    .map((line) => line.replace(/^ {1,2}/u, ""))
    .join("\n");
  return report.trim();
}

function contentBlocks(raw: Record<string, unknown>): Array<Record<string, unknown>> {
  const message = raw.message;
  if (!isRecord(message) || !Array.isArray(message.content)) return [];
  return message.content.filter(isRecord);
}

function messageIdOf(raw: Record<string, unknown>, fallback: () => string): string {
  const message = raw.message;
  return (isRecord(message) ? nonEmptyString(message.id) : undefined) ?? fallback();
}

/** One-line, human-readable hint for a tool_use block (path/command/pattern/description). */
function toolDetail(block: Record<string, unknown>): string {
  const input = isRecord(block.input) ? block.input : {};
  const detail =
    nonEmptyString(input.description) ??
    nonEmptyString(input.file_path) ??
    nonEmptyString(input.path) ??
    nonEmptyString(input.pattern) ??
    nonEmptyString(input.command) ??
    nonEmptyString(input.query) ??
    nonEmptyString(input.url) ??
    nonEmptyString(input.prompt);
  return detail ? ` · ${truncate(detail.replace(/\s+/gu, " "), 120)}` : "";
}

function textOfBlock(block: Record<string, unknown>): string {
  return nonEmptyString(block.text) ?? "";
}

function toolNameOf(block: Record<string, unknown>): string {
  return nonEmptyString(block.name) ?? "tool";
}

/**
 * Tracks the subagents of one Claude turn. The `agentId` of a subagent is the tool call id of the
 * `Task`/`Agent` call that spawned it, so the v4 projection can pair its row with the tool row by
 * `parentToolCallId`. Nested subagents (a `Task` inside a subagent) share their ancestor's row.
 */
export class ClaudeSubagentTracker {
  /** agentId → launch facts of subagents that have not stopped yet. */
  private readonly running = new Map<string, RunningSubagent>();
  /** Task/Agent tool call id (any nesting level) → the row's agentId. */
  private readonly agentIdByToolCallId = new Map<string, string>();
  /** `${messageId}:${blockIndex}` → characters already emitted (CLI may repeat a message). */
  private readonly emittedTextLength = new Map<string, number>();
  private readonly seenToolCallIds = new Set<string>();
  /** agentId → panjang summaryText yang sudah dikirim (untuk batas SUMMARY_LIMIT). */
  private readonly summaryLength = new Map<string, number>();
  /** agentId → laporan akhir dari tool `SubagentHandback` (dipakai sebagai ringkasan kartu). */
  private readonly handbackByAgentId = new Map<string, string>();
  private anonCounter = 0;

  /** Top-level `Task`/`Agent` tool_use → `SubagentSpawned` on the parent session. */
  onToolUse(port: ClaudeSubagentPort, turn: ActiveTurn, block: Record<string, unknown>): void {
    const toolName = toolNameOf(block);
    if (!SUBAGENT_TOOL_NAMES.has(toolName)) return;
    const rawId = nonEmptyString(block.id);
    if (!rawId) return;
    this.spawn(port, turn, normalizeToolCallId(rawId), block);
  }

  /**
   * Top-level `tool_result` of a `Task`/`Agent` call → `SubagentStopped`. `summaryText` is left
   * alone so the accumulated activity survives; the final answer already sits in the tool row.
   */
  onToolResult(
    port: ClaudeSubagentPort,
    turn: ActiveTurn,
    toolCallId: string,
    toolName: string,
    success: boolean,
    text: string,
  ): void {
    if (!SUBAGENT_TOOL_NAMES.has(toolName)) return;
    const agentId = this.agentIdByToolCallId.get(toolCallId) ?? toolCallId;
    if (!this.running.delete(agentId)) return;
    // Ringkasan kartu: pakai laporan `SubagentHandback` bila ada; kalau tidak, buang bingkai
    // harness dari tool_result (Claude bisa mengirim laporan lewat salah satu dari keduanya).
    const report = this.handbackByAgentId.get(agentId);
    this.handbackByAgentId.delete(agentId);
    const summary =
      text.trimStart().startsWith(HANDBACK_POINTER) && report
        ? report
        : stripSubagentHandBack(text);
    port.emit(turn, SessionEventType.SubagentStopped, {
      agentId,
      parentToolCallId: toolCallId,
      status: success ? "success" : "failed",
      result: truncate(summary, RESULT_LIMIT),
    });
  }

  /**
   * Any stream line tagged `parent_tool_use_id`. Block types are inspected directly instead of
   * trusting the line kind: one assistant message can carry text and tool_use together, and the
   * parser classifies such a line as `tool_use` only.
   */
  onChildEvent(port: ClaudeSubagentPort, turn: ActiveTurn, event: ClaudeEvent): void {
    const parentToolId = event.parentToolId;
    if (!parentToolId) return;
    const agentId = this.agentIdByToolCallId.get(normalizeToolCallId(parentToolId));
    if (!agentId) return;
    const messageId = messageIdOf(event.raw, () => `anon-${(this.anonCounter += 1)}`);
    contentBlocks(event.raw).forEach((block, index) => {
      // Laporan akhir subagent bukan aktivitas yang perlu ditampilkan; simpan untuk ringkasan kartu.
      if (block.type === "tool_use" && toolNameOf(block) === HANDBACK_TOOL_NAME) {
        const input = isRecord(block.input) ? block.input : {};
        const message = nonEmptyString(input.message);
        if (message) this.handbackByAgentId.set(agentId, message);
        return;
      }
      switch (block.type) {
        case "text":
          this.appendText(port, turn, agentId, messageId, index, textOfBlock(block));
          break;
        case "tool_use":
          this.appendToolUse(port, turn, agentId, block);
          break;
        case "tool_result":
          this.markChildToolFinished(port, turn, agentId, block);
          break;
        default:
          // Thinking/redacted blocks are not surfaced (same as the top-level stream).
          break;
      }
    });
  }

  /**
   * Turn end: no subagent may keep a row spinning. Status follows the turn outcome —
   * user stop = cancelled, abnormal end = failed.
   */
  closeRunning(port: ClaudeSubagentPort, turn: ActiveTurn, status: "cancelled" | "failed"): void {
    for (const agentId of [...this.running.keys()]) {
      port.emit(turn, SessionEventType.SubagentStopped, {
        agentId,
        parentToolCallId: agentId,
        status,
      });
    }
    this.running.clear();
    this.summaryLength.clear();
    this.handbackByAgentId.clear();
  }

  private spawn(
    port: ClaudeSubagentPort,
    turn: ActiveTurn,
    toolCallId: string,
    block: Record<string, unknown>,
  ): void {
    this.seenToolCallIds.add(toolCallId);
    const input = isRecord(block.input) ? block.input : {};
    const agentId = toolCallId;
    this.agentIdByToolCallId.set(toolCallId, agentId);
    const agentType =
      nonEmptyString(input.subagent_type) ?? nonEmptyString(input.subagentType) ?? "general-purpose";
    const description =
      nonEmptyString(input.description) ?? truncate(nonEmptyString(input.prompt) ?? agentType, 160);
    this.running.set(agentId, { agentType, description });
    port.emit(turn, SessionEventType.SubagentSpawned, {
      agentId,
      parentToolCallId: toolCallId,
      agentType,
      description,
      ...(input.run_in_background === true ? { background: true } : {}),
    });
  }

  private appendText(
    port: ClaudeSubagentPort,
    turn: ActiveTurn,
    agentId: string,
    messageId: string,
    blockIndex: number,
    text: string,
  ): void {
    if (text === "") return;
    const key = `${messageId}:${blockIndex}`;
    const already = this.emittedTextLength.get(key) ?? 0;
    // The CLI can re-send the same assistant message as blocks grow; only the new suffix counts.
    const delta = text.length > already ? text.slice(already) : "";
    this.emittedTextLength.set(key, Math.max(already, text.length));
    if (delta === "") return;
    this.append(port, turn, agentId, `\n\n${truncate(delta, TEXT_LIMIT)}`);
  }

  private appendToolUse(
    port: ClaudeSubagentPort,
    turn: ActiveTurn,
    agentId: string,
    block: Record<string, unknown>,
  ): void {
    const rawId = nonEmptyString(block.id);
    const toolCallId = rawId ? normalizeToolCallId(rawId) : undefined;
    if (toolCallId) {
      if (this.seenToolCallIds.has(toolCallId)) return;
      this.seenToolCallIds.add(toolCallId);
    }
    const toolName = toolNameOf(block);
    if (SUBAGENT_TOOL_NAMES.has(toolName)) {
      // Subagent bersarang tidak punya tool row sendiri di percakapan induk; aktivitasnya
      // digabung ke baris subagent induk agar tidak muncul sebagai baris yatim.
      if (toolCallId) this.agentIdByToolCallId.set(toolCallId, agentId);
    }
    this.append(port, turn, agentId, `\n\n▸ ${toolName}${toolDetail(block)}`);
  }

  private markChildToolFinished(
    port: ClaudeSubagentPort,
    turn: ActiveTurn,
    agentId: string,
    block: Record<string, unknown>,
  ): void {
    const rawId = nonEmptyString(block.tool_use_id);
    if (!rawId) return;
    if (this.agentIdByToolCallId.get(normalizeToolCallId(rawId)) !== agentId) return;
    if (block.is_error !== true) return;
    this.append(port, turn, agentId, "\n\n✗ tool failed");
  }

  private append(port: ClaudeSubagentPort, turn: ActiveTurn, agentId: string, text: string): void {
    const entry = this.running.get(agentId);
    if (!entry) return;
    const total = this.summaryLength.get(agentId) ?? 0;
    // Snapshot ikut membawa summaryText; subagent yang sangat panjang dipangkas agar satu run
    // tidak menumbuhkan baris tanpa batas.
    if (total >= SUMMARY_LIMIT) return;
    this.summaryLength.set(agentId, total + text.length);
    port.emit(turn, SessionEventType.SubagentMessage, {
      agentId,
      parentToolCallId: agentId,
      text: truncate(text, TOOL_LINE_LIMIT + TEXT_LIMIT),
    });
  }
}
