/**
 * Subagent activity from the Claude CLI stream (docs/fungu/subagent-aktivitas-claude.md).
 *
 * Claude runs its subagents inside the same `claude -p` process, so every line they produce comes
 * on the parent stream tagged with `parent_tool_use_id`. There is no child session to open, so the
 * activity is mapped onto the parent session's `SubagentRow` (spawn / message / stop) — the same
 * events the ZCode runtime emits for its own subagents. The UI renders them in the `Agent` card.
 */
import {
  SessionEventType,
  createSessionId,
  createToolCallId,
  type Logger,
  type SessionStorePort,
} from "@zcode/contracts";
import type { ClaudeEvent } from "@zcode/shared/claude-cli";
import {
  ExternalChildTranscript,
  type ExternalChildSessionHandle,
  type ExternalEngineControllerDeps,
} from "../external-engine/index.js";
import { READ_ONLY_TOOLS } from "./claudeChatToolSets.js";
import { CLAUDE_CLI_AGENT_NAME } from "./transcriptPersistence.js";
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
  /** Menjalankan tugas async di antrean event sesi induk (urutan tetap sama dengan emit). */
  enqueue(task: () => Promise<void>): void;
  /** Append langsung tanpa antre; hanya boleh dipanggil dari dalam `enqueue`. */
  appendNow(turn: ActiveTurn, type: SessionEventType, payload: unknown): Promise<void>;
}

/** Sumber fakta host untuk sesi anak; getter supaya tracker tidak menangkap nilai basi. */
export interface ClaudeSubagentTrackerDeps {
  openChildSession?: () => ExternalEngineControllerDeps["openChildSession"];
  sessionStore?: () => SessionStorePort | undefined;
  workingDirectory?: () => string | undefined;
  logger?: () => Logger | undefined;
}

interface RunningSubagent {
  agentType: string;
  description: string;
  /** Port/giliran saat spawn; dipakai penutupan saat proses mati walau tidak ada giliran aktif. */
  readonly port: ClaudeSubagentPort;
  readonly turn: ActiveTurn;
}

/** Sesi anak milik satu subagent Claude (docs/fungu/subagent-panel-claude.md). */
interface ChildTranscriptEntry {
  readonly transcript: ExternalChildTranscript;
  readonly childSessionId: string;
  readonly description: string;
  /** Port/giliran induk saat spawn; dipakai penutupan tertunda untuk emit SubagentStopped. */
  readonly port: ClaudeSubagentPort;
  readonly turn: ActiveTurn;
  started: boolean;
}

/** Penutupan SubagentStopped yang ditunda sampai laporan anak benar-benar masuk. */
interface PendingFinish {
  success: boolean;
  toolCallId: string;
  summary: string;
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

/**
 * Baris INDUK `user` berbingkai `[Subagent hand-back]` (versi CLI lama). Mengembalikan teks utuh
 * bila ada, supaya sesi induk bisa merutekannya ke tracker dan tidak menampilkannya sebagai pesan
 * user biasa.
 */
export function parentHandbackText(raw: Record<string, unknown>): string | null {
  if (raw.type !== "user") return null;
  const text = contentBlocks(raw)
    .filter((block) => block.type === "text")
    .map(textOfBlock)
    .join("\n");
  return text.includes(HANDBACK_FRAME_START) ? text : null;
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

/** Teks tool_result (string atau gabungan blok `text`) untuk transkrip sesi anak. */
function toolResultContentText(block: Record<string, unknown>): string {
  const content = block.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((item) => (isRecord(item) && typeof item.text === "string" ? item.text : ""))
      .join("\n");
  }
  return "";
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
  /** agentId yang laporannya sudah ditulis ke transkrip anak (dedup task_notification). */
  private readonly handbackDelivered = new Set<string>();
  /** agentId → penutupan tertunda karena tool_result induk datang sebelum laporan anak. */
  private readonly pendingFinishByAgentId = new Map<string, PendingFinish>();
  /** id tool `SubagentHandback` (ternormalisasi) — tool_result-nya bukan tool row transkrip anak. */
  private readonly handbackToolIds = new Set<string>();
  /** agentId → transkrip sesi anak; hanya terisi bila host mendukung `openChildSession`. */
  private readonly childByAgentId = new Map<string, ChildTranscriptEntry>();
  private anonCounter = 0;

  constructor(private readonly deps: ClaudeSubagentTrackerDeps = {}) {}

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
    if (!this.running.has(agentId)) return;
    // Ringkasan kartu: pakai laporan `SubagentHandback` bila ada; kalau tidak, buang bingkai
    // harness dari tool_result (Claude bisa mengirim laporan lewat salah satu dari keduanya).
    const report = this.handbackByAgentId.get(agentId);
    const summary =
      text.trimStart().startsWith(HANDBACK_POINTER) && report
        ? report
        : stripSubagentHandBack(text);
    const entry = this.childByAgentId.get(agentId);
    // Bug 根因 (H7): Claude 2.1.335 mengirim tool_result induk (hanya pointer) SEBELUM baris
    // laporan anak pada beberapa urutan. Menutup transkrip di sini membuat `finish()` menang
    // sebelum laporan masuk, sehingga baris asisten tersimpan tanpa teks dan panel kanan kosong.
    // Tunda penutupan selama belum ada teks laporan; handback/teks anak atau closeRunning
    // (akhir giliran) yang menyelesaikannya.
    if (entry && !this.hasChildText(entry) && !this.handbackDelivered.has(agentId)) {
      this.pendingFinishByAgentId.set(agentId, { success, toolCallId, summary });
      return;
    }
    this.stopChild(entry, agentId, port, turn, toolCallId, success, summary);
  }

  /**
   * Cadangan laporan: `system/task_notification` membawa `handback_report.text` (isi laporan yang
   * sama dengan tool_use `SubagentHandback` anak). Dipakai bila baris anak tidak ada/terlambat;
   * `handbackDelivered` mencegah teks yang sama ditulis dua kali.
   */
  onTaskNotification(
    _port: ClaudeSubagentPort,
    _turn: ActiveTurn | null,
    raw: Record<string, unknown>,
  ): void {
    const toolUseId = nonEmptyString(raw.tool_use_id);
    if (!toolUseId) return;
    const agentId = this.agentIdByToolCallId.get(normalizeToolCallId(toolUseId));
    if (!agentId) return;
    const entry = this.childByAgentId.get(agentId);
    if (!entry) return;
    const handbackReport = isRecord(raw.handback_report) ? raw.handback_report : undefined;
    const report = nonEmptyString(handbackReport?.text);
    if (report && !this.handbackDelivered.has(agentId)) {
      this.handbackByAgentId.set(agentId, report);
      this.handbackDelivered.add(agentId);
      this.ensureChildStarted(entry);
      entry.transcript.delta("text", report);
    }
    if (this.pendingFinishByAgentId.has(agentId)) {
      this.completePending(agentId);
      return;
    }
    // Laporan bisa tiba setelah giliran induk selesai tanpa pernah ada tool_result Agent
    // (subagent latar). Status terminal adalah sinyal selesai; tutup transkrip dengan entry.turn.
    const status = nonEmptyString(raw.status);
    if (report && (status === "completed" || status === "failed")) {
      this.stopChild(
        entry,
        agentId,
        entry.port,
        entry.turn,
        normalizeToolCallId(toolUseId),
        status !== "failed",
        report,
      );
    }
  }

  /**
   * Jalur cadangan versi CLI lama: laporan datang sebagai baris INDUK `user` berbingkai
   * `[Subagent hand-back] …` tanpa `parent_tool_use_id`. Target = subagent terakhir yang masih
   * berjalan, punya transkrip anak, dan belum menerima teks laporan.
   */
  onParentHandback(_port: ClaudeSubagentPort, _turn: ActiveTurn | null, text: string): void {
    const report = stripSubagentHandBack(text);
    if (report === "") return;
    const agentId = [...this.running.keys()]
      .reverse()
      .find((candidate) => {
        const entry = this.childByAgentId.get(candidate);
        return (
          entry !== undefined &&
          !this.hasChildText(entry) &&
          !this.handbackDelivered.has(candidate)
        );
      });
    if (!agentId) return;
    const entry = this.childByAgentId.get(agentId);
    if (!entry) return;
    this.handbackByAgentId.set(agentId, report);
    this.handbackDelivered.add(agentId);
    this.ensureChildStarted(entry);
    entry.transcript.delta("text", report);
    if (this.pendingFinishByAgentId.has(agentId)) this.completePending(agentId);
    else this.stopChild(entry, agentId, entry.port, entry.turn, agentId, true, report);
  }

  /**
   * Any stream line tagged `parent_tool_use_id`. Block types are inspected directly instead of
   * trusting the line kind: one assistant message can carry text and tool_use together, and the
   * parser classifies such a line as `tool_use` only.
   */
  onChildEvent(port: ClaudeSubagentPort, turn: ActiveTurn | null, event: ClaudeEvent): void {
    const parentToolId = event.parentToolId;
    if (!parentToolId) return;
    const agentId = this.agentIdByToolCallId.get(normalizeToolCallId(parentToolId));
    if (!agentId) return;
    // Ada sesi anak: tulis ke transkrip anak, tanpa SubagentMessage di sesi induk. Baris anak
    // boleh datang setelah giliran induk selesai (subagent latar); transkrip anak memakai
    // `entry.turn` sendiri sehingga tidak butuh `this.turn`. Tanpa sesi anak (host lama /
    // openChildSession gagal), ringkasan kartu tetap butuh giliran aktif.
    const child = this.childByAgentId.get(agentId);
    if (child) {
      this.writeChildEvent(child, agentId, event);
      return;
    }
    if (!turn) return;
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
   * user stop = cancelled, abnormal end = failed. Entry `pendingFinish` sengaja dibiarkan
   * terbuka saat giliran non-cancelled: laporan subagent latar bisa datang setelah `result`
   * induk, dan `completePending` menutupnya saat laporan tiba.
   */
  closeRunning(port: ClaudeSubagentPort, turn: ActiveTurn, status: "cancelled" | "failed"): void {
    for (const agentId of [...this.running.keys()]) {
      const child = this.childByAgentId.get(agentId);
      const pending = this.pendingFinishByAgentId.get(agentId);
      // Bug 根因 (uji jendela 2026-12-09): subagent latar bisa selesai TANPA `tool_result` Agent,
      // sehingga `pendingFinish` tidak pernah terisi; menutup entry di akhir giliran induk membuat
      // laporan yang datang sesudahnya hilang. Selama masih ada transkrip anak, tunggu sinyal
      // selesai eksplisit: handback anak, task_notification terminal, atau proses mati.
      if (status !== "cancelled" && child) continue;
      // Penutupan tertunda yang sudah tahu hasil tool Agent tetap success/failed walau giliran
      // induk berakhir normal; hentikan pengguna tetap cancelled.
      const finalStatus =
        status === "cancelled"
          ? "cancelled"
          : pending
            ? pending.success
              ? "success"
              : "failed"
            : status;
      const summary = pending?.summary;
      if (child) {
        child.transcript.finish(
          finalStatus,
          finalStatus === "failed" ? (summary ?? "Subagent did not report") : undefined,
        );
        this.childByAgentId.delete(agentId);
      }
      port.emit(turn, SessionEventType.SubagentStopped, {
        agentId,
        parentToolCallId: pending?.toolCallId ?? agentId,
        status: finalStatus,
        ...(summary ? { result: truncate(summary, RESULT_LIMIT) } : {}),
        ...(child ? { childSessionId: child.childSessionId } : {}),
      });
      this.running.delete(agentId);
      this.pendingFinishByAgentId.delete(agentId);
      this.handbackByAgentId.delete(agentId);
      this.handbackDelivered.delete(agentId);
    }
    this.summaryLength.clear();
    this.handbackToolIds.clear();
  }

  /**
   * Proses CLI mati: tidak ada baris anak lagi, jadi semua sisa anak harus ditutup. Memakai
   * port/giliran saat spawn (`entry.turn`) karena saat ini bisa tidak ada giliran aktif.
   */
  closeAllOnExit(status: "cancelled" | "failed", errorMessage?: string): void {
    for (const agentId of [...this.running.keys()]) {
      const run = this.running.get(agentId);
      if (!run) continue;
      const child = this.childByAgentId.get(agentId);
      const pending = this.pendingFinishByAgentId.get(agentId);
      const summary = pending?.summary;
      if (child) {
        child.transcript.finish(
          status,
          status === "failed" ? (errorMessage ?? summary ?? "Subagent did not report") : undefined,
        );
      }
      run.port.emit(run.turn, SessionEventType.SubagentStopped, {
        agentId,
        parentToolCallId: pending?.toolCallId ?? agentId,
        status,
        ...(summary ? { result: truncate(summary, RESULT_LIMIT) } : {}),
        ...(child ? { childSessionId: child.childSessionId } : {}),
      });
    }
    this.running.clear();
    this.summaryLength.clear();
    this.handbackByAgentId.clear();
    this.handbackDelivered.clear();
    this.pendingFinishByAgentId.clear();
    this.handbackToolIds.clear();
    this.childByAgentId.clear();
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
    this.running.set(agentId, { agentType, description, port, turn });
    const background = input.run_in_background === true ? { background: true } : {};
    const open = this.deps.openChildSession?.();
    if (!open) {
      // Host tanpa session store: ringkasan di kartu seperti sebelumnya.
      port.emit(turn, SessionEventType.SubagentSpawned, {
        agentId,
        parentToolCallId: toolCallId,
        agentType,
        description,
        ...background,
      });
      return;
    }
    // Identitas sesi anak sama dengan fallback subagent-session-query (H5 / spec §Identitas).
    const childSessionId = createSessionId(`subagent_${agentId}`);
    let resolveHandle!: (handle: ExternalChildSessionHandle) => void;
    let rejectHandle!: (error: unknown) => void;
    const handlePromise = new Promise<ExternalChildSessionHandle>((resolve, reject) => {
      resolveHandle = resolve;
      rejectHandle = reject;
    });
    const transcript = new ExternalChildTranscript({
      handle: handlePromise,
      traceContext: turn.traceContext,
      sessionStore: this.deps.sessionStore?.(),
      workingDirectory: this.deps.workingDirectory?.() ?? "",
      logger: this.deps.logger?.(),
      agentName: CLAUDE_CLI_AGENT_NAME,
    });
    this.childByAgentId.set(agentId, {
      transcript,
      childSessionId,
      description,
      port,
      turn,
      started: false,
    });
    // Record sesi anak harus ada sebelum SubagentSpawned (syarat `seedSubagents` di proyeksi),
    // jadi pembukaan sesi dan append-nya berjalan di antrean event induk yang sama.
    port.enqueue(async () => {
      let opened = false;
      try {
        resolveHandle(await open({
          childSessionId,
          parentToolCallId: toolCallId,
          agentType,
          title: description,
          traceContext: turn.traceContext,
        }));
        opened = true;
      } catch (error) {
        rejectHandle(error);
        // Gagal untuk subagent ini saja: kembali ke ringkasan kartu, aktivitas anak tetap dipetakan.
        this.childByAgentId.delete(agentId);
        this.deps.logger?.()?.warn("Claude subagent child session failed", {
          module: "bootstrap.claude_cli_runtime",
          error: error instanceof Error ? error.message : String(error),
        });
      }
      await port.appendNow(turn, SessionEventType.SubagentSpawned, {
        agentId,
        parentToolCallId: toolCallId,
        agentType,
        description,
        ...background,
        ...(opened ? { childSessionId } : {}),
      });
    });
  }

  /** Menulis satu baris stream anak ke transkrip sesi anak (bukan ringkasan sesi induk). */
  private writeChildEvent(
    entry: ChildTranscriptEntry,
    agentId: string,
    event: ClaudeEvent,
  ): void {
    const transcript = entry.transcript;
    const ensureStarted = (): void => this.ensureChildStarted(entry);
    const messageId = messageIdOf(event.raw, () => `anon-${(this.anonCounter += 1)}`);
    for (const [index, block] of contentBlocks(event.raw).entries()) {
      // Laporan akhir tetap disimpan untuk ringkasan kartu, lalu tampil sebagai jawaban anak.
      if (block.type === "tool_use" && toolNameOf(block) === HANDBACK_TOOL_NAME) {
        const input = isRecord(block.input) ? block.input : {};
        const message = nonEmptyString(input.message);
        if (message) {
          this.handbackByAgentId.set(agentId, message);
          this.handbackDelivered.add(agentId);
        }
        const rawId = nonEmptyString(block.id);
        if (rawId) this.handbackToolIds.add(normalizeToolCallId(rawId));
        ensureStarted();
        if (message) transcript.delta("text", message);
        // Handback = laporan final = sinyal selesai eksplisit. Bila tool_result induk sudah lebih
        // dulu, completePending yang menutup; bila tidak pernah ada (subagent latar), tutup di sini.
        if (message) {
          if (this.pendingFinishByAgentId.has(agentId)) this.completePending(agentId);
          else this.stopChild(entry, agentId, entry.port, entry.turn, agentId, true, message);
        }
        continue;
      }
      switch (block.type) {
        case "text": {
          const text = textOfBlock(block);
          // Baris `user` pertama = prompt subagent; jangan tampil sebagai teks jawaban.
          if (event.raw.type === "user" && !entry.started) {
            if (text.trim() !== "") {
              entry.started = true;
              transcript.start(text);
            }
            continue;
          }
          ensureStarted();
          const delta = this.suffixOf(`${messageId}:${index}`, text);
          if (delta !== "") {
            transcript.delta("text", delta);
            this.completePending(agentId);
          }
          continue;
        }
        case "thinking": {
          const thinking = typeof block.thinking === "string" ? block.thinking : "";
          // Thinking kosong (hanya signature) tidak punya teks untuk ditampilkan.
          if (thinking.trim() === "") continue;
          ensureStarted();
          const delta = this.suffixOf(`${messageId}:${index}:thinking`, thinking);
          if (delta !== "") transcript.delta("thinking", delta);
          continue;
        }
        case "tool_use": {
          ensureStarted();
          const rawId = nonEmptyString(block.id);
          if (!rawId) continue;
          const name = toolNameOf(block);
          // Id mentah: helper transkrip anak menambahkan awalan `tool_` sendiri, sehingga
          // ToolCallScheduled dan callID tersimpan memakai id yang sama.
          transcript.toolStart(
            rawId,
            name,
            isRecord(block.input) ? block.input : {},
            READ_ONLY_TOOLS.has(name),
          );
          continue;
        }
        case "tool_result": {
          const rawId = nonEmptyString(block.tool_use_id);
          if (!rawId) continue;
          if (this.handbackToolIds.has(normalizeToolCallId(rawId))) continue;
          ensureStarted();
          transcript.toolFinish(rawId, block.is_error !== true, toolResultContentText(block));
          continue;
        }
        default:
          break;
      }
    }
  }

  private ensureChildStarted(entry: ChildTranscriptEntry): void {
    if (entry.started) return;
    entry.started = true;
    entry.transcript.start(entry.description);
  }

  /** `true` bila transkrip anak sudah punya teks jawaban (thinking saja tidak dihitung). */
  private hasChildText(entry: ChildTranscriptEntry): boolean {
    return entry.transcript.turn.segments.some(
      (segment) => segment.kind === "text" && segment.text.trim() !== "",
    );
  }

  /** Menyelesaikan SubagentStopped yang ditunda setelah laporan/teks anak masuk. */
  private completePending(agentId: string): void {
    const pending = this.pendingFinishByAgentId.get(agentId);
    if (!pending) return;
    const entry = this.childByAgentId.get(agentId);
    if (!entry) {
      this.pendingFinishByAgentId.delete(agentId);
      this.running.delete(agentId);
      return;
    }
    const report = this.handbackByAgentId.get(agentId);
    this.stopChild(
      entry,
      agentId,
      entry.port,
      entry.turn,
      pending.toolCallId,
      pending.success,
      report ?? pending.summary,
    );
  }

  /** Menutup transkrip anak + SubagentStopped sekali untuk satu agentId. */
  private stopChild(
    entry: ChildTranscriptEntry | undefined,
    agentId: string,
    port: ClaudeSubagentPort,
    turn: ActiveTurn,
    toolCallId: string,
    success: boolean,
    summary: string,
  ): void {
    if (entry) {
      entry.transcript.finish(success ? "success" : "failed", success ? undefined : summary);
      this.childByAgentId.delete(agentId);
    }
    this.running.delete(agentId);
    this.pendingFinishByAgentId.delete(agentId);
    this.handbackByAgentId.delete(agentId);
    this.handbackDelivered.delete(agentId);
    port.emit(turn, SessionEventType.SubagentStopped, {
      agentId,
      parentToolCallId: toolCallId,
      status: success ? "success" : "failed",
      result: truncate(summary, RESULT_LIMIT),
      ...(entry ? { childSessionId: entry.childSessionId } : {}),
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
    const delta = this.suffixOf(`${messageId}:${blockIndex}`, text);
    if (delta === "") return;
    this.append(port, turn, agentId, `\n\n${truncate(delta, TEXT_LIMIT)}`);
  }

  /**
   * Sufiks teks yang belum pernah dikirim untuk satu blok. CLI bisa mengirim ulang pesan yang
   * sama saat blok bertambah; hanya bagian baru yang dihitung (dipakai jalur ringkasan dan anak).
   */
  private suffixOf(key: string, text: string): string {
    const already = this.emittedTextLength.get(key) ?? 0;
    // The CLI can re-send the same assistant message as blocks grow; only the new suffix counts.
    const delta = text.length > already ? text.slice(already) : "";
    this.emittedTextLength.set(key, Math.max(already, text.length));
    return delta;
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
