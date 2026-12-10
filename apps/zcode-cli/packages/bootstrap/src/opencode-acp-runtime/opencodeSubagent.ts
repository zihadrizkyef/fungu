/**
 * Subagent opencode → sesi anak Fungu (docs/fungu/subagent-panel-claude.md, bagian opencode).
 *
 * opencode selalu menjalankan subagent di latar. Tool `subagent` di stream induk selesai dengan
 * `rawOutput.metadata.sessionID` = id sesi anak opencode; itulah satu-satunya penghubung ke baris
 * subagent. Isi anak datang lewat notifikasi `opencode/session/child_update` (per token) yang bisa
 * tiba sebelum penghubung diketahui, jadi update awal ditahan lalu diputar ulang saat spawn.
 *
 * Pemetaan update anak memakai `handleAcpUpdate` yang sama dengan sesi induk; tracker ini hanya
 * menyediakan port dan transkrip anak (ExternalChildTranscript).
 */
import { SessionEventType, createSessionId, createToolCallId, type Logger, type SessionStorePort } from "@zcode/contracts";
import type { OpencodeChildUpdate } from "@zcode/shared/opencode";
import type { AcpEngineStreamHooks } from "../acp-engine/index.js";
import {
  ExternalChildTranscript,
  saveExternalToolPart,
  type ExternalChildSessionHandle,
  type ExternalEngineControllerDeps,
} from "../external-engine/index.js";
import { readRawInput } from "./opencodeTools.js";
import { handleAcpUpdate, opencodeStreamHooks, type OpencodeStreamPort } from "./opencodeStream.js";
import { OPENCODE_AGENT_NAME, type OpencodeActiveTurn, type OpencodeToolRecord } from "./opencodeTurn.js";

const SUBAGENT_TOOL_NAMES = new Set(["subagent", "task"]);
/** Batas teks hasil yang dikirim ke ringkasan kartu subagent. */
const RESULT_LIMIT = 600;
/** Batas update anak yang ditahan sebelum penghubung diketahui. */
const PENDING_LIMIT = 500;
const LOG_MODULE = "bootstrap.opencode_acp_runtime";

export interface OpencodeSubagentPort {
  emit(turn: OpencodeActiveTurn, type: SessionEventType, payload: unknown): void;
  /** Menjalankan tugas async di antrean event sesi induk (urutan tetap sama dengan emit). */
  enqueue(task: () => Promise<void>): void;
  /** Append langsung tanpa antre; hanya boleh dipanggil dari dalam `enqueue`. */
  appendNow(turn: OpencodeActiveTurn, type: SessionEventType, payload: unknown): Promise<void>;
}

/** Sumber fakta host untuk sesi anak; getter supaya tracker tidak menangkap nilai basi. */
export interface OpencodeSubagentDeps {
  openChildSession: () => ExternalEngineControllerDeps["openChildSession"];
  sessionStore: () => SessionStorePort | undefined;
  workingDirectory: string;
  logger?: Logger;
  /**
   * Hook stream dari descriptor engine (Q3b): update anak dipetakan persis seperti sesi induk,
   * jadi keduanya wajib memakai hook yang sama. Default = `opencodeStreamHooks` (pemanggil lama).
   */
  streamHooks?: AcpEngineStreamHooks;
}

/** Fakta peluncuran tool `subagent` induk, juga saat rawInput belum lengkap. */
interface SubagentLaunchInfo {
  agent?: string;
  description?: string;
  prompt?: string;
  title?: string;
}

/** Satu subagent opencode yang sudah terhubung ke baris induk. */
interface OpencodeSubagentEntry {
  readonly opencodeChildId: string;
  readonly toolCallId: string;
  readonly agentId: string;
  /** Giliran induk saat subagent dimulai; boleh sudah selesai saat anak berhenti. */
  readonly spawnTurn: OpencodeActiveTurn;
  /** Id sesi anak di Fungu (`sess_subagent_…`). */
  readonly childSessionId: string;
  readonly description: string;
  /** Transkrip sesi anak; tidak ada bila host tidak mendukung `openChildSession`. */
  readonly transcript?: ExternalChildTranscript;
  /** Port pemetaan update anak; sepasang dengan `transcript`. */
  readonly streamPort?: OpencodeStreamPort;
  /** `openChildSession` berhasil; hanya sesi yang benar-benar dibuka yang disebut di payload. */
  opened: boolean;
  finished: boolean;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

function truncate(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

/**
 * Mengikuti subagent satu sesi opencode. Id baris subagent = id tool `subagent` induk (bentuk yang
 * sama dengan baris tool: `String(createToolCallId(toolCallId))`), sehingga UI bisa memasangkan
 * kartu dengan tool row-nya. Subagent bersarang (`depth > 1`) belum didukung.
 */
export class OpencodeSubagentTracker {
  /** rawInput terakhir (tidak kosong) per toolCallId tool `subagent`. */
  private readonly launchByToolCallId = new Map<string, SubagentLaunchInfo>();
  /** toolCallId yang sudah dikenali sebagai tool subagent. */
  private readonly subagentToolIds = new Set<string>();
  /** toolCallId yang penghubung `sessionID`-nya sudah diproses (spawn sekali saja). */
  private readonly linkedToolIds = new Set<string>();
  /** id sesi anak opencode → entry subagent (yang belum berhenti). */
  private readonly entries = new Map<string, OpencodeSubagentEntry>();
  /** Update anak yang tiba sebelum penghubung diketahui, per id sesi anak opencode. */
  private readonly pending = new Map<string, OpencodeChildUpdate[]>();
  /** Id sesi anak yang sudah pernah memberi log "update dibuang" (sekali per anak). */
  private readonly pendingOverflowWarned = new Set<string>();

  constructor(private readonly deps: OpencodeSubagentDeps) {}

  /** Dipanggil untuk setiap `session/update` induk (sebelum `handleAcpUpdate`). */
  onParentUpdate(
    port: OpencodeSubagentPort,
    turn: OpencodeActiveTurn,
    update: Record<string, unknown>,
  ): void {
    if (update.sessionUpdate !== "tool_call" && update.sessionUpdate !== "tool_call_update") return;
    const toolCallId = nonEmptyString(update.toolCallId);
    if (!toolCallId) return;

    const name = nonEmptyString(update.name);
    const title = nonEmptyString(update.title);
    if (
      (name !== undefined && SUBAGENT_TOOL_NAMES.has(name)) ||
      (title !== undefined && SUBAGENT_TOOL_NAMES.has(title))
    ) {
      this.subagentToolIds.add(toolCallId);
    }
    if (!this.subagentToolIds.has(toolCallId)) return;

    // rawInput bisa datang bertahap; simpan yang terakhir tidak kosong (agent/description/prompt).
    const rawInput = readRawInput(update.rawInput);
    if (Object.keys(rawInput).length > 0) {
      const previous = this.launchByToolCallId.get(toolCallId) ?? {};
      this.launchByToolCallId.set(toolCallId, {
        ...previous,
        ...(nonEmptyString(rawInput.agent) ? { agent: nonEmptyString(rawInput.agent) } : {}),
        ...(nonEmptyString(rawInput.description)
          ? { description: nonEmptyString(rawInput.description) }
          : {}),
        ...(nonEmptyString(rawInput.prompt) ? { prompt: nonEmptyString(rawInput.prompt) } : {}),
      });
    }
    if (title !== undefined) {
      const previous = this.launchByToolCallId.get(toolCallId) ?? {};
      this.launchByToolCallId.set(toolCallId, { ...previous, title });
    }

    // Penghubung: hanya `tool_call_update` induk yang membawa rawOutput.metadata.sessionID.
    if (update.sessionUpdate !== "tool_call_update") return;
    if (this.linkedToolIds.has(toolCallId)) return;
    const opencodeChildId = nonEmptyString(asRecord(asRecord(update.rawOutput).metadata).sessionID);
    if (!opencodeChildId) return;
    this.linkedToolIds.add(toolCallId);
    this.spawn(port, turn, toolCallId, opencodeChildId);
  }

  /** Dipanggil untuk setiap notifikasi `opencode/session/child_update`, ada giliran atau tidak. */
  onChildUpdate(port: OpencodeSubagentPort, child: OpencodeChildUpdate): void {
    if (child.depth > 1) {
      // Subagent bersarang belum didukung (docs/fungu/subagent-panel-claude-tasks.md).
      this.deps.logger?.debug("opencode nested subagent update ignored", {
        module: LOG_MODULE,
        childSessionId: child.childSessionId,
        depth: child.depth,
      });
      return;
    }
    const entry = this.entries.get(child.childSessionId);
    if (!entry) {
      // Urutan opencode: `status:created` bisa tiba ~1 ms sebelum penghubung `sessionID`.
      this.bufferChildUpdate(child);
      return;
    }
    this.applyChildUpdate(port, entry, child);
  }

  /** Proses mati / sesi ditutup: semua subagent yang masih jalan ditutup. */
  closeAll(port: OpencodeSubagentPort, status: "cancelled" | "failed"): void {
    for (const entry of [...this.entries.values()]) {
      this.stop(port, entry, status, status === "failed" ? "Subagent failed" : undefined);
    }
    this.entries.clear();
    this.pending.clear();
    this.pendingOverflowWarned.clear();
    this.launchByToolCallId.clear();
    this.subagentToolIds.clear();
    this.linkedToolIds.clear();
  }

  // ── internal ───────────────────────────────────────────────────────────

  private spawn(
    port: OpencodeSubagentPort,
    turn: OpencodeActiveTurn,
    toolCallId: string,
    opencodeChildId: string,
  ): void {
    const info = this.launchByToolCallId.get(toolCallId) ?? {};
    const agentId = String(createToolCallId(toolCallId));
    const agentType = info.agent ?? "general";
    const description = info.description ?? info.title ?? agentType;
    const prompt = info.prompt ?? description;
    const childSessionId = createSessionId(`subagent_${agentId}`);
    const open = this.deps.openChildSession();
    if (!open) {
      // Host tanpa session store: kartu tetap tampil (status saja), update anak diabaikan.
      this.entries.set(opencodeChildId, {
        opencodeChildId,
        toolCallId,
        agentId,
        spawnTurn: turn,
        childSessionId,
        description,
        opened: false,
        finished: false,
      });
      port.emit(turn, SessionEventType.SubagentSpawned, {
        agentId,
        parentToolCallId: agentId,
        agentType,
        description,
        background: true,
      });
      return;
    }

    let resolveHandle!: (handle: ExternalChildSessionHandle) => void;
    let rejectHandle!: (error: unknown) => void;
    const handlePromise = new Promise<ExternalChildSessionHandle>((resolve, reject) => {
      resolveHandle = resolve;
      rejectHandle = reject;
    });
    const transcript = new ExternalChildTranscript({
      handle: handlePromise,
      traceContext: turn.traceContext,
      sessionStore: this.deps.sessionStore(),
      workingDirectory: this.deps.workingDirectory,
      logger: this.deps.logger,
      agentName: OPENCODE_AGENT_NAME,
    });
    const tools = new Map<string, OpencodeToolRecord>();
    const streamPort: OpencodeStreamPort = {
      // Update anak dipetakan persis seperti sesi induk, jadi hook-nya dari descriptor yang sama.
      ...(this.deps.streamHooks ?? opencodeStreamHooks),
      workingDirectory: this.deps.workingDirectory,
      tools,
      emit: (_turn, type, payload) => transcript.emitEvent(type, payload),
      persist: (task, what) => transcript.persistAfterOpen(task, what),
      saveToolPart: async (_turn, key, status, output) => {
        // Sama dengan streamPort sesi induk, tapi memakai sesi + tools milik anak.
        const store = this.deps.sessionStore();
        const sessionId = transcript.sessionId;
        const record = tools.get(key);
        if (!store || !sessionId || !record) return;
        await saveExternalToolPart(store, {
          sessionId,
          messageId: transcript.turn.assistantMessageId,
          callId: key,
          record: {
            partId: record.partId,
            startedAt: record.startedAt,
            tool: record.tool,
            input: record.input,
          },
          status,
          output,
        });
      },
    };
    const entry: OpencodeSubagentEntry = {
      opencodeChildId,
      toolCallId,
      agentId,
      spawnTurn: turn,
      childSessionId,
      description,
      transcript,
      streamPort,
      opened: false,
      finished: false,
    };
    this.entries.set(opencodeChildId, entry);
    // Prompt anak tidak dikirim ulang di kanal live; ambil dari rawInput tool `subagent` induk.
    transcript.start(prompt);
    // Record sesi anak harus ada sebelum SubagentSpawned (syarat `seedSubagents` di proyeksi),
    // jadi pembukaan sesi dan append-nya berjalan di antrean event induk yang sama.
    port.enqueue(async () => {
      try {
        resolveHandle(
          await open({
            childSessionId,
            parentToolCallId: toolCallId,
            agentType,
            title: description,
            traceContext: turn.traceContext,
          }),
        );
        entry.opened = true;
      } catch (error) {
        rejectHandle(error);
        // Gagal untuk subagent ini saja: kartu tetap ada, transkrip anak tidak menghasilkan event.
        this.deps.logger?.warn("opencode subagent child session failed", {
          module: LOG_MODULE,
          error: error instanceof Error ? error.message : String(error),
        });
      }
      await port.appendNow(turn, SessionEventType.SubagentSpawned, {
        agentId,
        parentToolCallId: agentId,
        agentType,
        description,
        background: true,
        ...(entry.opened ? { childSessionId } : {}),
      });
    });
    // Update yang datang sebelum penghubung diputar ulang berurutan setelah spawn.
    this.replayPending(port, entry);
  }

  private applyChildUpdate(
    port: OpencodeSubagentPort,
    entry: OpencodeSubagentEntry,
    child: OpencodeChildUpdate,
  ): void {
    if (entry.finished) return;
    if (child.kind === "update") {
      if (!entry.transcript || !entry.streamPort || !child.update) return;
      // Teks/thinking/tool dipetakan persis seperti sesi induk, dengan giliran anak.
      handleAcpUpdate(entry.streamPort, entry.transcript.turn, child.update);
      return;
    }
    this.handleStatus(port, entry, child.status);
  }

  private handleStatus(
    port: OpencodeSubagentPort,
    entry: OpencodeSubagentEntry,
    status: string | undefined,
  ): void {
    if (status === "created" || status === "running") return;
    // Status lain (gagal/batal) tidak muncul di rekaman; anggap selain completed sebagai gagal.
    const success = status === "completed";
    this.stop(
      port,
      entry,
      success ? "success" : "failed",
      success ? undefined : `Subagent ${status ?? "failed"}`,
    );
  }

  private stop(
    port: OpencodeSubagentPort,
    entry: OpencodeSubagentEntry,
    status: "success" | "failed" | "cancelled",
    errorMessage?: string,
  ): void {
    if (entry.finished) return;
    entry.finished = true;
    entry.transcript?.finish(status, errorMessage);
    const result = truncate(entry.transcript?.turn.text ?? "", RESULT_LIMIT);
    port.emit(entry.spawnTurn, SessionEventType.SubagentStopped, {
      agentId: entry.agentId,
      parentToolCallId: entry.agentId,
      status,
      ...(result !== "" ? { result } : {}),
      ...(entry.opened ? { childSessionId: entry.childSessionId } : {}),
    });
    this.entries.delete(entry.opencodeChildId);
    this.pending.delete(entry.opencodeChildId);
  }

  private bufferChildUpdate(child: OpencodeChildUpdate): void {
    const list = this.pending.get(child.childSessionId) ?? [];
    if (list.length >= PENDING_LIMIT) {
      if (!this.pendingOverflowWarned.has(child.childSessionId)) {
        this.pendingOverflowWarned.add(child.childSessionId);
        this.deps.logger?.warn("opencode subagent child updates dropped", {
          module: LOG_MODULE,
          childSessionId: child.childSessionId,
          limit: PENDING_LIMIT,
        });
      }
      return;
    }
    list.push(child);
    this.pending.set(child.childSessionId, list);
  }

  private replayPending(port: OpencodeSubagentPort, entry: OpencodeSubagentEntry): void {
    const list = this.pending.get(entry.opencodeChildId);
    if (!list) return;
    this.pending.delete(entry.opencodeChildId);
    for (const child of list) this.applyChildUpdate(port, entry, child);
  }
}
