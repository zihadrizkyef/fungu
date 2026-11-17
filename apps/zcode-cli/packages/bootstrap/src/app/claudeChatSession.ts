/**
 * Runtime chat Claude di dalam zcode-cli (T-209, K-83): satu proses `claude` per sesi.
 *
 * Adapter ini memakai helper murni dari `@zcode/shared/claude-cli` untuk argumen, env, stdin,
 * dan pembacaan stream-json. Ia tidak membaca token atau berkas login (K-03/K-59), tidak
 * membuat koneksi API sendiri, dan tidak menyimpan schema baru. Semua peristiwa masuk ke
 * `appendEvent` milik runtime supaya proyeksi v4, session store, dan broker tetap dipakai ulang.
 */
import { spawn } from "node:child_process";
import {
  LineSplitter,
  ambilPotonganChatClaude,
  bacaHasilGiliranChat,
  barisGalatKontrolClaude,
  barisHasilAlatClaude,
  barisInterruptChat,
  barisJawabanIzinClaude,
  barisJawabanElicitasiClaude,
  barisPesanUserChat,
  barisPesanUserDenganLampiran,
  bersihkanEnvChat,
  BATAS_JUDUL_MS,
  bersihkanJudulClaude,
  klasifikasiGalatChatClaude,
  KUNCI_ENTRY_SESI_CLAUDE,
  parseLine,
  susunArgumenChatClaude,
  susunPromptJudulClaude,
  type ClaudeEvent,
  type HasilGiliranChat,
} from "@zcode/shared/claude-cli";
import {
  SessionEventType,
  createMessageId,
  createPartId,
  createQueryId,
  createSessionEvent,
  createToolCallId,
  createTurnId,
  type Logger,
  type MessageId,
  type PartId,
  type QueryId,
  type SessionEvent,
  type SessionId,
  type SessionStorePort,
  type ToolCallId,
  type TraceContext,
  type TurnId,
} from "@zcode/contracts";
import type { PromptAdmissionReceipt, TurnResult } from "@zcode/core";
import {
  CLAUDE_PERMISSION_PREFIX,
  daftarkanPenjawabIzinClaude,
  type JawabanIzinClaudeUi,
} from "./claudePermissionBridge.js";
import { daftarkanHentikanClaude } from "./claudeChatBridge.js";

/** Batas menunggu `result` setelah `interrupt`; lewat batas = pohon proses dibunuh. */
export const BATAS_HENTIKAN_CHAT_MS = 5_000;

/** Dipakai ulang oleh modul resume; sumber kebenaran ada di `@zcode/shared/claude-cli`. */
export { KUNCI_ENTRY_SESI_CLAUDE };

/** Batas karakter stderr yang disimpan untuk pesan galat. */
const BATAS_STDERR = 2_000;

/**
 * Tool yang menulis berkas. Inputnya mengandung isi diff, jangan dimasukkan ke `ToolCallRow`
 * sebelum izin diberikan (pelajaran T-101). Isi lengkap tetap tersimpan di tool part.
 */
const ALAT_MENULIS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);

/** Tool baca-saja, dipakai penanda `readOnly` pada `ToolCallStarted`. */
const ALAT_BACA = new Set(["Read", "Grep", "Glob", "WebFetch", "WebSearch", "TodoRead"]);

/** Pesan CLI yang memang belum dipakai; jangan memenuhi chat dengan kartu cadangan. */
const JENIS_DIABAIKAN = new Set([
  "prompt_suggestion",
  "active_goal",
  "tool_progress",
  "tool_use_summary",
  "auth_status",
]);

interface PembersihProses {
  selesai: boolean;
  bunuh(): void;
}

const prosesAktif = new Set<PembersihProses>();
let keluarTerdaftar = false;

/** Satu listener `exit` untuk semua sesi, supaya tidak menambah listener tiap chat. */
function daftarkanPembersih(entitas: PembersihProses): void {
  prosesAktif.add(entitas);
  if (keluarTerdaftar) return;
  keluarTerdaftar = true;
  process.once("exit", () => {
    for (const proses of prosesAktif) if (!proses.selesai) proses.bunuh();
  });
}

/** Bagian proses anak yang dipakai adapter. Test memberi versi palsu. */
export interface ProsesChatClaude {
  pid?: number;
  kill?(sinyal?: NodeJS.Signals): boolean;
  on(kejadian: "error", fn: (galat: Error) => void): unknown;
  on(kejadian: "close", fn: (kode: number | null, sinyal: string | null) => void): unknown;
  stdin: {
    write(potongan: string): unknown;
    end(): unknown;
    on(kejadian: "error", fn: () => void): unknown;
  };
  stdout: {
    setEncoding(kode: BufferEncoding): unknown;
    on(kejadian: "data", fn: (potongan: Buffer | string) => void): unknown;
  };
  stderr: {
    setEncoding(kode: BufferEncoding): unknown;
    on(kejadian: "data", fn: (potongan: Buffer | string) => void): unknown;
  };
}

export type FungsiSpawnChatClaude = (
  perintah: string,
  args: string[],
  opsi: { cwd?: string; env?: NodeJS.ProcessEnv },
) => ProsesChatClaude;

const spawnAsli: FungsiSpawnChatClaude = (perintah, args, opsi) =>
  spawn(perintah, args, {
    cwd: opsi.cwd,
    env: opsi.env,
    stdio: "pipe",
    windowsHide: true,
  }) as unknown as ProsesChatClaude;

/** Matikan pohon proses supaya anak yang.spawn `claude` tidak ditinggalkan. */
export function bunuhProsesChatClaude(proses: ProsesChatClaude): void {
  const pid = proses.pid;
  if (!pid) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/T", "/F", "/PID", String(pid)], { windowsHide: true, stdio: "ignore" });
    return;
  }
  try {
    proses.kill?.("SIGTERM");
  } catch {
    // Proses sudah mati; tidak ada yang dibunuh.
  }
}

export interface OpsiAdmitChatClaude {
  inputId?: string;
  queryId?: QueryId;
  traceContext: TraceContext;
  /** Teks asli sebelum resolusi slash command, untuk riwayat input. */
  displayInput?: string;
  /** Model/effort terpilih untuk giliran ini; perubahan dikirim lewat `set_model` (T-212). */
  model?: string;
  effort?: string;
  /** Lampiran dari composer (T-221). */
  lampiran?: readonly import("@zcode/core").TurnAttachment[];
}

export interface OpsiClaudeChatSesi {
  sessionId: SessionId;
  folderKerja: string;
  perintah?: string;
  model?: string | null;
  effort?: string | null;
  /** Mode izin dari composer (`plan` → `plan`, lainnya → `default`), T-211. */
  permissionMode?: string | null;
  /** `session_id` Claude dari giliran sebelumnya (`--resume`, T-212). */
  lanjutDari?: string | null;
  /** K-86/T-234: pakai `--fork-session` bersama `lanjutDari` pada giliran pertama chat hasil fork. */
  forkDariInduk?: boolean;
  env?: NodeJS.ProcessEnv;
  traceContext: TraceContext;
  appendEvent: (event: SessionEvent, traceContext: TraceContext) => Promise<void>;
  sessionStore?: SessionStorePort;
  logger?: Logger;
  /** Dipanggil saat `session_id` Claude pertama terlihat, untuk disimpan Host (T-212). */
  onSesiClaude?: (sessionId: string) => void;
  spawnFn?: FungsiSpawnChatClaude;
  bunuhFn?: (proses: ProsesChatClaude) => void;
  batasHentikanMs?: number;
}

interface GiliranAktif {
  turnId: TurnId;
  inputId?: string;
  queryId: QueryId;
  messageId: MessageId;
  assistantMessageId: MessageId;
  textPartId: PartId;
  reasoningPartId: PartId;
  traceContext: TraceContext;
  teks: string;
  thinking: string;
  teksDimulai: boolean;
  thinkingDimulai: boolean;
  dimulaiPada: number;
  selesai: boolean;
  resolve: (hasil: TurnResult) => void;
  reject: (galat: unknown) => void;
}

/**
 * Satu chat Claude = satu proses `claude` yang tetap hidup antar giliran.
 * Satu giliran berjalan dalam satu waktu (antrean/steer menyusul di T-220).
 */
export class ClaudeChatSesi {
  private readonly proses: ProsesChatClaude;
  private readonly pemecah = new LineSplitter();
  private readonly bunuh: (proses: ProsesChatClaude) => void;
  private readonly batasHentikan: number;
  private readonly appendEvent: (event: SessionEvent, traceContext: TraceContext) => Promise<void>;
  private readonly sessionStore?: SessionStorePort;
  private readonly logger?: Logger;
  private readonly traceContext: TraceContext;
  private readonly onSesiClaude?: (sessionId: string) => void;
  private antreanEvent: Promise<void> = Promise.resolve();
  private stderrAkhir = "";
  private sesiClaude: string | null = null;
  private giliran: GiliranAktif | null = null;
  private hentikanDiminta = false;
  private pewaktuHentikan: ReturnType<typeof setTimeout> | null = null;
  private selesai = false;
  private dibunuh = false;
  private idHentikan = 0;
  private nomorGiliran = 0;
  /** Tool part per call id, supaya hasil menimpa part yang sama saat cold resume. */
  private readonly toolPart = new Map<
    string,
    { id: PartId; dimulai: number; tool: string; input: unknown }
  >();
  private readonly lepasIzin = new Set<() => void>();
  private pembersih?: PembersihProses;
  private lepasHentikan?: () => void;
  private janjiGiliran: Promise<void> = Promise.resolve();
  private modelSaatIni: string | null;
  private effortSaatIni: string | null;
  private idPermintaan = 0;
  private hookAktifId: string | null = null;
  private pesanPertama: string | null = null;
  /** Terpenuhi saat proses benar-benar keluar. */
  readonly tamat: Promise<void>;

  constructor(private readonly opsi: OpsiClaudeChatSesi) {
    this.appendEvent = opsi.appendEvent;
    this.sessionStore = opsi.sessionStore;
    this.logger = opsi.logger;
    this.traceContext = opsi.traceContext;
    this.onSesiClaude = opsi.onSesiClaude;
    this.bunuh = opsi.bunuhFn ?? bunuhProsesChatClaude;
    this.batasHentikan = opsi.batasHentikanMs ?? BATAS_HENTIKAN_CHAT_MS;
    this.modelSaatIni = opsi.model ?? null;
    this.effortSaatIni = opsi.effort ?? null;
    const spawnFn = opsi.spawnFn ?? spawnAsli;
    const env = bersihkanEnvChat(opsi.env ?? process.env);
    this.proses = spawnFn(
      opsi.perintah ?? "claude",
      susunArgumenChatClaude({
        lanjutDari: opsi.lanjutDari,
        forkDariInduk: opsi.forkDariInduk,
        model: opsi.model,
        effort: opsi.effort,
        permissionMode: opsi.permissionMode,
      }),
      { cwd: opsi.folderKerja, env },
    );

    this.proses.stdout.setEncoding("utf8");
    this.proses.stderr.setEncoding("utf8");
    this.proses.stdout.on("data", (potongan) => {
      for (const baris of this.pemecah.push(String(potongan))) this.tangani(baris);
    });
    this.proses.stderr.on("data", (potongan) => {
      this.stderrAkhir = (this.stderrAkhir + String(potongan)).slice(-BATAS_STDERR);
    });
    this.proses.stdin.on("error", () => undefined);

    this.tamat = new Promise<void>((selesaiTamat) => {
      this.proses.on("error", (galat) => {
        this.akhiri(galat.message);
        selesaiTamat();
      });
      this.proses.on("close", (kode, sinyal) => {
        const sisa = this.pemecah.rest();
        if (sisa !== null) this.tangani(sisa);
        const galat =
          kode !== 0 && !this.dibunuh ? this.stderrAkhir.trim() || `kode keluar ${kode}` : null;
        this.akhiri(galat, sinyal);
        selesaiTamat();
      });
    });
    // Host mematikan pohon proses zcode-cli, tapi jangan sampai anak `claude` yatim saat keluar normal.
    this.pembersih = {
      selesai: false,
      bunuh: () => this.bunuh(this.proses),
    };
    daftarkanPembersih(this.pembersih);
    this.lepasHentikan = daftarkanHentikanClaude(opsi.sessionId, () => this.hentikanGiliran());
  }

  get hidup(): boolean {
    return !this.selesai;
  }

  get sedangGiliran(): boolean {
    return this.giliran !== null && !this.giliran.selesai;
  }

  /** T-220: selesai saat giliran berjalan usai, dipakai antrean sederhana di input facade. */
  get giliranSelesai(): Promise<void> {
    return this.janjiGiliran;
  }

  /** Session id Claude terakhir yang terlihat, untuk `--resume` (T-212). */
  get sessionIdClaude(): string | null {
    return this.sesiClaude;
  }

  /**
   * Terima satu prompt. Mengembalikan receipt yang sama bentuknya dengan `admitPrompt`,
   * supaya `sendInput` tidak perlu cabang tambahan soal bentuk hasil.
   */
  admitPrompt(input: string, opsi: OpsiAdmitChatClaude): PromptAdmissionReceipt {
    if (this.selesai || this.dibunuh) throw new Error("Proses Claude sudah berhenti");
    if (this.sedangGiliran) throw new Error("Giliran Claude masih berjalan");

    const turnId = createTurnId();
    const queryId = opsi.queryId ?? createQueryId();
    const messageId = createMessageId();
    const assistantMessageId = createMessageId();
    const traceContext: TraceContext = {
      ...(opsi.traceContext ?? this.traceContext),
      turnId,
      queryId,
    };
    this.nomorGiliran += 1;
    if (this.nomorGiliran === 1) this.pesanPertama = input;
    this.hentikanDiminta = false;

    const completion = new Promise<TurnResult>((resolve, reject) => {
      this.giliran = {
        turnId,
        inputId: opsi.inputId,
        queryId,
        messageId,
        assistantMessageId,
        textPartId: createPartId(),
        reasoningPartId: createPartId(),
        traceContext,
        teks: "",
        thinking: "",
        teksDimulai: false,
        thinkingDimulai: false,
        dimulaiPada: Date.now(),
        selesai: false,
        resolve,
        reject,
      };
    });

    // User message dan TurnStarted harus masuk sebelum balasan pertama datang, supaya
    // proyeksi v4 punya anchor dan cold resume punya transcript.
    void this.simpanPesanUser(messageId, input, traceContext).catch((galat) =>
      this.logger?.warn("Claude user message persistence failed", {
        error: galat instanceof Error ? galat.message : String(galat),
        module: "bootstrap.claude",
      }),
    );
    this.kirimEvent(
      createSessionEvent(
        SessionEventType.TurnStarted,
        this.opsi.sessionId,
        {
          input: opsi.displayInput ?? input,
          inputId: opsi.inputId,
          queryId,
          messageId,
          turnNumber: this.nomorGiliran,
          inputOrigin: "desktop",
          executionStartedAt: Date.now(),
        },
        { turnId, traceId: traceContext.traceId },
      ),
      traceContext,
    );
    this.janjiGiliran = completion.then(
      () => undefined,
      () => undefined,
    );
    this.singkronModel(opsi.model, opsi.effort);
    this.proses.stdin.write(
      opsi.lampiran && opsi.lampiran.length > 0
        ? barisPesanUserDenganLampiran(input, opsi.lampiran)
        : barisPesanUserChat(input),
    );
    return { kind: "started", completion, turnId };
  }

  /**
   * T-212: ganti model/effort di tengah sesi tanpa memulai ulang proses. `set_model` hanya
   * menerima `model`; effort memakai `apply_flag_settings.effortLevel` (acuan SDK 0.3.220,
   * perlu diverifikasi terhadap CLI 2.1.325).
   */
  private singkronModel(model?: string, effort?: string): void {
    const modelBaru = model || null;
    const effortBaru = effort || null;
    if (modelBaru !== null && modelBaru !== this.modelSaatIni) {
      this.proses.stdin.write(
        `${JSON.stringify({
          type: "control_request",
          request_id: `fungu-set-model-${++this.idPermintaan}`,
          request: { subtype: "set_model", model: modelBaru },
        })}\n`,
      );
      this.modelSaatIni = modelBaru;
    }
    if (effortBaru !== null && effortBaru !== this.effortSaatIni) {
      this.proses.stdin.write(
        `${JSON.stringify({
          type: "control_request",
          request_id: `fungu-set-effort-${++this.idPermintaan}`,
          request: { subtype: "apply_flag_settings", settings: { effortLevel: effortBaru } },
        })}\n`,
      );
      this.effortSaatIni = effortBaru;
    }
  }

  /** Hentikan giliran lewat `interrupt`; proses tetap hidup bila CLI menjawab. */
  hentikanGiliran(): void {
    if (this.selesai || !this.sedangGiliran || this.hentikanDiminta) return;
    this.hentikanDiminta = true;
    this.proses.stdin.write(barisInterruptChat(`fungu-hentikan-${++this.idHentikan}`));
    this.pewaktuHentikan = setTimeout(() => {
      this.pewaktuHentikan = null;
      if (this.sedangGiliran) this.matikanProses();
    }, this.batasHentikan);
  }

  /** Tutup stdin lalu bunuh pohon proses. Terpenuhi saat proses keluar. */
  tutup(): Promise<void> {
    if (this.selesai) return this.tamat;
    this.proses.stdin.end();
    this.matikanProses();
    return this.tamat;
  }

  /** Antrekan event supaya nomor urut dari eventStore mengikuti urutan stream Claude. */
  private kirimEvent(event: SessionEvent, traceContext: TraceContext): void {
    this.antreanEvent = this.antreanEvent
      .then(() => this.appendEvent(event, traceContext))
      .catch((galat) => {
        this.logger?.warn("Claude session event append failed", {
          error: galat instanceof Error ? galat.message : String(galat),
          module: "bootstrap.claude",
          sessionEventType: event.type,
        });
      });
  }

  private tangani(baris: string): void {
    const hasil = parseLine(baris);
    if (!hasil.ok) {
      this.logger?.warn("Baris dari Claude tidak bisa dibaca", { module: "bootstrap.claude" });
      this.tanganiPesanUnknown({ type: "baris-tidak-terbaca" }, hasil.line.slice(0, 200));
      return;
    }
    const { event } = hasil;
    const raw = event.raw;
    // `control_request` dijawab terpisah (izin di T-211, elicitation di T-222); yang lain bukan percakapan.
    if (raw.type === "control_request") {
      this.tanganiPermintaanKontrol(raw);
      return;
    }
    if (
      raw.type === "keep_alive" ||
      raw.type === "control_response" ||
      raw.type === "control_cancel_request"
    ) {
      return;
    }
    if (event.sessionId && event.sessionId !== this.sesiClaude) {
      this.sesiClaude = event.sessionId;
      this.onSesiClaude?.(event.sessionId);
    }

    if (event.parentToolId && this.giliran && !this.giliran.selesai) {
      this.tanganiTeksSubagent(event);
    }
    if (raw.type === "system" && this.giliran && !this.giliran.selesai) {
      const subtype = typeof raw.subtype === "string" ? raw.subtype : "";
      if (subtype === "hook_started") this.tanganiHook(raw, true);
      if (subtype === "hook_response") this.tanganiHook(raw, false);
      if (subtype === "compact_boundary" || subtype === "api_retry") {
        this.tanganiPesanUnknown({ type: `system/${subtype}` }, "");
      }
    }
    if (event.kind === "quota" && this.giliran && !this.giliran.selesai) {
      const info = raw.rate_limit_info;
      const status =
        typeof info === "object" &&
        info !== null &&
        typeof (info as { status?: unknown }).status === "string"
          ? (info as { status: string }).status
          : "unknown";
      this.tanganiPesanUnknown({ type: `kuota:${status}` }, "");
    }
    const potongan = ambilPotonganChatClaude(raw);
    if (potongan && this.giliran && !this.giliran.selesai) {
      this.tanganiPotongan(this.giliran, potongan.jenis, potongan.potongan);
    }
    if (this.giliran && !this.giliran.selesai && event.kind === "tool_use") {
      this.tanganiToolUse(event, this.giliran);
    }
    if (this.giliran && !this.giliran.selesai && event.kind === "tool_result") {
      this.tanganiToolResult(event, this.giliran);
    }
    if (
      event.kind === "other" &&
      !JENIS_DIABAIKAN.has(typeof raw.type === "string" ? raw.type : "") &&
      this.giliran &&
      !this.giliran.selesai
    ) {
      this.tanganiPesanUnknown(raw, JSON.stringify(raw).slice(0, 300));
    }

    const hasilGiliran = bacaHasilGiliranChat(raw);
    if (hasilGiliran && this.giliran && !this.giliran.selesai) {
      this.akhiriGiliran(hasilGiliran, this.hentikanDiminta);
    }
  }

  /** `can_use_tool` → PermissionRequested; jawaban UI → `control_response` (K-48/T-211). */
  /** T-222: elicitation MCP → dialog upstream; jawaban → `control_response` allow. */
  private tanganiElicitasi(requestId: string, permintaan: Record<string, unknown>): void {
    const giliran = this.giliran;
    if (!giliran || giliran.selesai) {
      this.proses.stdin.write(barisGalatKontrolClaude(requestId, "Tidak ada giliran aktif"));
      return;
    }
    const interactionId = `${CLAUDE_PERMISSION_PREFIX}elicitation-${requestId}`;
    const opsiEvent = { turnId: giliran.turnId, traceId: giliran.traceContext.traceId };
    const lepas = daftarkanPenjawabIzinClaude(interactionId, (jawaban: JawabanIzinClaudeUi) => {
      lepas();
      this.lepasIzin.delete(lepas);
      this.proses.stdin.write(barisJawabanElicitasiClaude(requestId, jawaban.content ?? {}));
      this.kirimEvent(
        createSessionEvent(
          SessionEventType.PermissionResolved,
          this.opsi.sessionId,
          { requestId: interactionId, toolCallId: createToolCallId(requestId), decision: "allow" },
          opsiEvent,
        ),
        giliran.traceContext,
      );
    });
    this.lepasIzin.add(lepas);
    this.kirimEvent(
      createSessionEvent(
        SessionEventType.PermissionRequested,
        this.opsi.sessionId,
        {
          requestId: interactionId,
          toolCallId: createToolCallId(requestId),
          toolName: "McpElicitation",
          riskLevel: "low",
          reason: typeof permintaan.message === "string" ? permintaan.message : "Isi data dari MCP",
          input: permintaan,
          fullAccessSupported: false,
        },
        opsiEvent,
      ),
      giliran.traceContext,
    );
  }

  private tanganiPermintaanKontrol(raw: Record<string, unknown>): void {
    const requestId = typeof raw.request_id === "string" ? raw.request_id : "";
    const request = raw.request;
    if (typeof request !== "object" || request === null) return;
    const permintaan = request as Record<string, unknown>;
    if (requestId === "") return;
    if (permintaan.subtype === "elicitation") {
      this.tanganiElicitasi(requestId, permintaan);
      return;
    }
    if (permintaan.subtype !== "can_use_tool") {
      // Balas supaya CLI tidak menunggu selamanya.
      this.proses.stdin.write(
        barisGalatKontrolClaude(
          requestId,
          `Permintaan kontrol ${String(permintaan.subtype)} belum didukung`,
        ),
      );
      return;
    }
    const giliran = this.giliran;
    if (!giliran || giliran.selesai) {
      this.proses.stdin.write(barisGalatKontrolClaude(requestId, "Tidak ada giliran aktif"));
      return;
    }
    const toolName = typeof permintaan.tool_name === "string" ? permintaan.tool_name : "tool";
    const toolUseId =
      typeof permintaan.tool_use_id === "string" ? permintaan.tool_use_id : requestId;
    const toolCallId = createToolCallId(toolUseId);
    const interactionId = `${CLAUDE_PERMISSION_PREFIX}${requestId}`;
    const saran = Array.isArray(permintaan.permission_suggestions)
      ? permintaan.permission_suggestions
      : [];

    const lepas = daftarkanPenjawabIzinClaude(interactionId, (jawaban: JawabanIzinClaudeUi) => {
      lepas();
      this.lepasIzin.delete(lepas);
      const mengizinkan =
        jawaban.action === "accept" ||
        jawaban.optionId === "allowOnce" ||
        jawaban.optionId === "allow" ||
        jawaban.optionId === "allowAlways" ||
        jawaban.optionId === "allowSession" ||
        jawaban.optionId === "fullAccess";
      const updatedPermissions =
        (jawaban.optionId === "allowAlways" || jawaban.optionId === "allowSession") &&
        saran.length > 0
          ? saran.map((entri) =>
              typeof entri === "object" && entri !== null
                ? { ...(entri as Record<string, unknown>), destination: "session" }
                : entri,
            )
          : undefined;
      this.proses.stdin.write(
        barisJawabanIzinClaude(requestId, {
          behavior: mengizinkan ? "allow" : "deny",
          ...(mengizinkan ? {} : { message: jawaban.freeText || undefined }),
          ...(updatedPermissions ? { updatedPermissions } : {}),
        }),
      );
      const opsiEvent = { turnId: giliran.turnId, traceId: giliran.traceContext.traceId };
      if (mengizinkan) {
        this.kirimEvent(
          createSessionEvent(
            SessionEventType.PermissionResolved,
            this.opsi.sessionId,
            { requestId: interactionId, toolCallId, decision: "allow" },
            opsiEvent,
          ),
          giliran.traceContext,
        );
      } else {
        this.kirimEvent(
          createSessionEvent(
            SessionEventType.PermissionDenied,
            this.opsi.sessionId,
            {
              toolCallId,
              toolName,
              reason: jawaban.freeText || "User menolak izin alat ini",
            },
            opsiEvent,
          ),
          giliran.traceContext,
        );
      }
    });
    this.kirimEvent(
      createSessionEvent(
        SessionEventType.PermissionRequested,
        this.opsi.sessionId,
        {
          requestId: interactionId,
          toolCallId,
          toolName,
          riskLevel: "medium",
          reason: typeof permintaan.description === "string" ? permintaan.description : toolName,
          input: permintaan.input ?? {},
          fullAccessSupported: false,
        },
        { turnId: giliran.turnId, traceId: giliran.traceContext.traceId },
      ),
      giliran.traceContext,
    );
    this.lepasIzin.add(lepas);
  }

  /** Blok isi pesan `assistant` / `user` dari CLI. */
  private kontenPesan(raw: Record<string, unknown>): Array<Record<string, unknown>> {
    const message = raw.message;
    if (typeof message !== "object" || message === null) return [];
    const content = (message as { content?: unknown }).content;
    if (!Array.isArray(content)) return [];
    return content.filter(
      (blok): blok is Record<string, unknown> => typeof blok === "object" && blok !== null,
    );
  }

  /** `assistant` + blok `tool_use` → ToolCallScheduled/Started + tool part pending. */
  private tanganiToolUse(event: ClaudeEvent, giliran: GiliranAktif): void {
    for (const blok of this.kontenPesan(event.raw)) {
      if (blok.type !== "tool_use") continue;
      const mentah = typeof blok.id === "string" ? blok.id : undefined;
      const toolCallId = createToolCallId(mentah);
      const kunci = String(toolCallId);
      if (this.toolPart.has(kunci)) continue;
      const tool = typeof blok.name === "string" ? blok.name : "tool";
      const input =
        typeof blok.input === "object" && blok.input !== null ? (blok.input as object) : {};
      // T-101: jangan tampilkan isi diff/edit sebelum izin. Isi lengkap tetap di tool part.
      const inputTampil = ALAT_MENULIS.has(tool)
        ? { file_path: (input as Record<string, unknown>).file_path ?? null }
        : input;
      const dimulai = Date.now();
      this.toolPart.set(kunci, { id: createPartId(), dimulai, tool, input });
      const opsiEvent = { turnId: giliran.turnId, traceId: giliran.traceContext.traceId };
      if (tool === "Task" || tool === "Agent") {
        const deskripsi =
          typeof (input as { description?: unknown }).description === "string"
            ? (input as { description: string }).description
            : tool;
        this.kirimEvent(
          createSessionEvent(
            SessionEventType.SubagentSpawned,
            this.opsi.sessionId,
            {
              agentId: kunci,
              parentToolCallId: event.parentToolId
                ? String(createToolCallId(event.parentToolId))
                : kunci,
              description: deskripsi,
            },
            opsiEvent,
          ),
          giliran.traceContext,
        );
      }
      this.kirimEvent(
        createSessionEvent(
          SessionEventType.ToolCallScheduled,
          this.opsi.sessionId,
          {
            toolCallId,
            toolName: tool,
            assistantMessageId: giliran.assistantMessageId,
            input: inputTampil,
            schedule: { parallelGroups: [[toolCallId]], executionOrder: [toolCallId] },
          },
          opsiEvent,
        ),
        giliran.traceContext,
      );
      this.kirimEvent(
        createSessionEvent(
          SessionEventType.ToolCallStarted,
          this.opsi.sessionId,
          {
            toolCallId,
            toolName: tool,
            startedAt: new Date(dimulai),
            readOnly: ALAT_BACA.has(tool),
          },
          opsiEvent,
        ),
        giliran.traceContext,
      );
      if (tool === "ExitPlanMode") {
        this.mintaPersetujuanRencana(giliran, toolCallId, input);
      }
      if (tool === "AskUserQuestion") {
        this.mintaJawabanUser(
          giliran,
          toolCallId,
          typeof blok.id === "string" ? blok.id : String(toolCallId),
          input,
        );
      }
      void this.simpanToolPart(giliran, kunci, "pending").catch((galat) =>
        this.logger?.warn("Claude tool part persistence failed", {
          error: galat instanceof Error ? galat.message : String(galat),
          module: "bootstrap.claude",
        }),
      );
    }
  }

  /** T-216: `ExitPlanMode` memunculkan dialog persetujuan rencana yang sama dengan izin alat. */
  private mintaPersetujuanRencana(
    giliran: GiliranAktif,
    toolCallId: ToolCallId,
    input: unknown,
  ): void {
    const requestId = `exit-plan-${toolCallId}`;
    const interactionId = `${CLAUDE_PERMISSION_PREFIX}${requestId}`;
    const opsiEvent = { turnId: giliran.turnId, traceId: giliran.traceContext.traceId };
    const lepas = daftarkanPenjawabIzinClaude(interactionId, (jawaban: JawabanIzinClaudeUi) => {
      lepas();
      this.lepasIzin.delete(lepas);
      const setuju =
        jawaban.action === "accept" ||
        jawaban.optionId === "allowOnce" ||
        jawaban.optionId === "allow" ||
        jawaban.optionId === "allowAlways";
      this.proses.stdin.write(
        barisJawabanIzinClaude(requestId, { behavior: setuju ? "allow" : "deny" }),
      );
      this.kirimEvent(
        createSessionEvent(
          setuju ? SessionEventType.PermissionResolved : SessionEventType.PermissionDenied,
          this.opsi.sessionId,
          setuju
            ? { requestId: interactionId, toolCallId, decision: "allow" }
            : { toolCallId, toolName: "ExitPlanMode", reason: "Rencana ditolak user" },
          opsiEvent,
        ),
        giliran.traceContext,
      );
    });
    this.lepasIzin.add(lepas);
    this.kirimEvent(
      createSessionEvent(
        SessionEventType.PermissionRequested,
        this.opsi.sessionId,
        {
          requestId: interactionId,
          toolCallId,
          toolName: "ExitPlanMode",
          riskLevel: "low",
          reason: "Rencana siap dijalankan",
          input,
          fullAccessSupported: false,
        },
        opsiEvent,
      ),
      giliran.traceContext,
    );
  }

  /** T-217: AskUserQuestion → `PendingInteraction` userInput; jawaban → blok `tool_result`. */
  private mintaJawabanUser(
    giliran: GiliranAktif,
    toolCallId: ToolCallId,
    toolUseId: string,
    input: unknown,
  ): void {
    const interactionId = `${CLAUDE_PERMISSION_PREFIX}ask-${toolUseId}`;
    const opsiEvent = { turnId: giliran.turnId, traceId: giliran.traceContext.traceId };
    const lepas = daftarkanPenjawabIzinClaude(interactionId, (jawaban: JawabanIzinClaudeUi) => {
      lepas();
      this.lepasIzin.delete(lepas);
      const isi = jawaban.content
        ? JSON.stringify(jawaban.content)
        : (jawaban.freeText ?? jawaban.optionId ?? "");
      this.proses.stdin.write(barisHasilAlatClaude(toolUseId, isi));
      this.kirimEvent(
        createSessionEvent(
          SessionEventType.PermissionResolved,
          this.opsi.sessionId,
          { requestId: interactionId, toolCallId, decision: "allow" },
          opsiEvent,
        ),
        giliran.traceContext,
      );
    });
    this.lepasIzin.add(lepas);
    const pertanyaan = (input as { questions?: Array<{ question?: unknown }> })?.questions?.[0];
    this.kirimEvent(
      createSessionEvent(
        SessionEventType.PermissionRequested,
        this.opsi.sessionId,
        {
          requestId: interactionId,
          toolCallId,
          toolName: "AskUserQuestion",
          riskLevel: "low",
          reason:
            typeof pertanyaan?.question === "string"
              ? pertanyaan.question
              : "Jawab pertanyaan dari Claude",
          input,
          fullAccessSupported: false,
        },
        opsiEvent,
      ),
      giliran.traceContext,
    );
  }

  /** `user` + blok `tool_result` → ToolCallResult dan penutupan tool part. */
  private tanganiToolResult(event: ClaudeEvent, giliran: GiliranAktif): void {
    for (const blok of this.kontenPesan(event.raw)) {
      if (blok.type !== "tool_result") continue;
      const id = typeof blok.tool_use_id === "string" ? blok.tool_use_id : "";
      if (id === "") continue;
      const toolCallId = createToolCallId(id);
      const kunci = String(toolCallId);
      const bagian = this.toolPart.get(kunci);
      if (!bagian) continue;
      const sukses = blok.is_error !== true;
      const isi = blok.content;
      const teks = typeof isi === "string" ? isi : JSON.stringify(isi ?? "");
      this.kirimEvent(
        createSessionEvent(
          SessionEventType.ToolCallResult,
          this.opsi.sessionId,
          {
            toolCallId,
            result: {
              success: sukses,
              content: teks,
              ...(sukses ? {} : { error: { type: "tool_error", message: teks.slice(0, 500) } }),
            },
            duration: Math.max(0, Date.now() - bagian.dimulai),
          },
          { turnId: giliran.turnId, traceId: giliran.traceContext.traceId },
        ),
        giliran.traceContext,
      );
      if (bagian.tool === "Task" || bagian.tool === "Agent") {
        this.kirimEvent(
          createSessionEvent(
            SessionEventType.SubagentStopped,
            this.opsi.sessionId,
            {
              agentId: kunci,
              parentToolCallId: kunci,
              status: sukses ? "success" : "failed",
              summaryText: teks.slice(0, 300),
              result: teks,
            },
            { turnId: giliran.turnId, traceId: giliran.traceContext.traceId },
          ),
          giliran.traceContext,
        );
      }
      void this.simpanToolPart(giliran, kunci, sukses ? "completed" : "error", teks).catch(
        (galat) =>
          this.logger?.warn("Claude tool result persistence failed", {
            error: galat instanceof Error ? galat.message : String(galat),
            module: "bootstrap.claude",
          }),
      );
    }
  }

  private async simpanToolPart(
    giliran: GiliranAktif,
    kunci: string,
    status: "pending" | "completed" | "error",
    keluaran = "",
  ): Promise<void> {
    if (!this.sessionStore) return;
    const bagian = this.toolPart.get(kunci);
    if (!bagian) return;
    const state =
      status === "pending"
        ? {
            status,
            input: bagian.input,
            raw: JSON.stringify({ tool: bagian.tool, input: bagian.input }),
          }
        : status === "completed"
          ? {
              status,
              input: bagian.input,
              output: keluaran,
              title: bagian.tool,
              time: { start: bagian.dimulai, end: Date.now() },
            }
          : {
              status,
              input: bagian.input,
              error: { name: "tool_error", data: { message: keluaran.slice(0, 500) } },
              time: { start: bagian.dimulai, end: Date.now() },
            };
    await this.sessionStore.savePart({
      id: bagian.id,
      sessionID: this.opsi.sessionId,
      messageID: giliran.assistantMessageId,
      type: "tool",
      callID: kunci,
      tool: bagian.tool,
      state,
    } as Parameters<SessionStorePort["savePart"]>[0]);
  }

  /** T-218: baris dari subagent (`parent_tool_use_id`) → ringkasan di `SubagentRow`. */
  /** T-223: `system/hook_started`/`hook_response` → lifecycle hook di transcript. */
  /** T-224/K-46: satu panggilan Haiku setelah giliran pertama, hanya untuk judul default. */
  private buatJudulOtomatis(giliran: GiliranAktif, jawaban: string): void {
    if (!this.pesanPertama) return;
    const prompt = susunPromptJudulClaude(this.pesanPertama, jawaban);
    let proses: ReturnType<typeof spawn>;
    try {
      proses = spawn(
        this.opsi.perintah ?? "claude",
        ["-p", "--model", "haiku", "--output-format", "json", prompt],
        {
          cwd: this.opsi.folderKerja,
          env: bersihkanEnvChat(process.env),
          stdio: "pipe",
          windowsHide: true,
        },
      );
    } catch {
      return;
    }
    let keluar = "";
    const pewaktu = setTimeout(
      () => this.bunuh({ pid: proses.pid } as ProsesChatClaude),
      BATAS_JUDUL_MS,
    );
    proses.stdout?.setEncoding("utf8");
    proses.stdout?.on("data", (potongan: Buffer | string) => {
      keluar += String(potongan);
    });
    proses.on("close", () => {
      clearTimeout(pewaktu);
      try {
        const obj = JSON.parse(keluar) as { result?: unknown };
        const judul = bersihkanJudulClaude(typeof obj.result === "string" ? obj.result : "");
        if (!judul) return;
        this.kirimEvent(
          createSessionEvent(
            SessionEventType.SessionTitleUpdated,
            this.opsi.sessionId,
            { previousTitle: "", title: judul, source: "generated" },
            { turnId: giliran.turnId, traceId: giliran.traceContext.traceId },
          ),
          giliran.traceContext,
        );
      } catch {
        // Balasan bukan JSON: judul otomatis dilewati, percakapan tetap berjalan.
      }
    });
    proses.on("error", () => clearTimeout(pewaktu));
  }

  private tanganiHook(raw: Record<string, unknown>, mulai: boolean): void {
    const giliran = this.giliran;
    if (!giliran || giliran.selesai) return;
    const hookRunId =
      typeof raw.hook_id === "string"
        ? raw.hook_id
        : (this.hookAktifId ?? `hook-${++this.idPermintaan}`);
    if (mulai) this.hookAktifId = hookRunId;
    const nama = typeof raw.hook_event_name === "string" ? raw.hook_event_name : "SessionStart";
    const dasar = {
      hookRunId,
      hookEventName: nama as never,
      hookIndex: 0,
      hookInvocationId: hookRunId,
      startedAt: Date.now(),
    };
    this.kirimEvent(
      createSessionEvent(
        mulai ? SessionEventType.HookRunStarted : SessionEventType.HookRunCompleted,
        this.opsi.sessionId,
        mulai ? dasar : { ...dasar, durationMs: 0, outcome: "success" },
        { turnId: giliran.turnId, traceId: giliran.traceContext.traceId },
      ),
      giliran.traceContext,
    );
  }

  private tanganiTeksSubagent(event: ClaudeEvent): void {
    const giliran = this.giliran;
    if (!giliran || !event.parentToolId) return;
    const message = event.raw.message;
    const isi =
      typeof message === "object" && message !== null
        ? (message as { content?: unknown }).content
        : undefined;
    const teks = typeof isi === "string" ? isi : JSON.stringify(isi ?? event.raw).slice(0, 300);
    if (!teks) return;
    this.kirimEvent(
      createSessionEvent(
        SessionEventType.SubagentMessage,
        this.opsi.sessionId,
        {
          agentId: String(createToolCallId(event.parentToolId)),
          parentToolCallId: String(createToolCallId(event.parentToolId)),
          text: teks,
        },
        { turnId: giliran.turnId, traceId: giliran.traceContext.traceId },
      ),
      giliran.traceContext,
    );
  }

  /** T-213: pesan CLI yang belum dikenal tetap tampil sebagai kartu cadangan ringkas. */
  private tanganiPesanUnknown(raw: Record<string, unknown>, ringkasan: string): void {
    const giliran = this.giliran;
    if (!giliran || giliran.selesai) return;
    const jenis = typeof raw.type === "string" ? raw.type : "tidak-diketahui";
    const teks = `[Pesan CLI belum dikenal: ${jenis}] ${ringkasan}`.slice(0, 400);
    const assistantMessageId = createMessageId();
    const partId = createPartId();
    const opsi = { turnId: giliran.turnId, traceId: giliran.traceContext.traceId };
    const dasar = { assistantMessageId, partId };
    this.kirimEvent(
      createSessionEvent(
        SessionEventType.ModelStreaming,
        this.opsi.sessionId,
        { delta: "", done: false, kind: "text_start", ...dasar },
        opsi,
      ),
      giliran.traceContext,
    );
    this.kirimEvent(
      createSessionEvent(
        SessionEventType.ModelStreaming,
        this.opsi.sessionId,
        { delta: teks, done: false, kind: "text_delta", ...dasar },
        opsi,
      ),
      giliran.traceContext,
    );
    this.kirimEvent(
      createSessionEvent(
        SessionEventType.ModelStreaming,
        this.opsi.sessionId,
        { delta: "", done: true, kind: "text_end", ...dasar },
        opsi,
      ),
      giliran.traceContext,
    );
  }

  private tanganiPotongan(
    giliran: GiliranAktif,
    jenis: "teks" | "thinking",
    potongan: string,
  ): void {
    if (potongan === "") return;
    const teks = jenis === "teks";
    if (teks) {
      giliran.teks += potongan;
    } else {
      giliran.thinking += potongan;
    }
    const dimulai = teks ? giliran.teksDimulai : giliran.thinkingDimulai;
    const partId = teks ? giliran.textPartId : giliran.reasoningPartId;
    if (!dimulai) {
      if (teks) giliran.teksDimulai = true;
      else giliran.thinkingDimulai = true;
      this.kirimEvent(
        createSessionEvent(
          SessionEventType.ModelStreaming,
          this.opsi.sessionId,
          {
            delta: "",
            done: false,
            kind: teks ? "text_start" : "reasoning_start",
            assistantMessageId: giliran.assistantMessageId,
            partId,
          },
          { turnId: giliran.turnId, traceId: giliran.traceContext.traceId },
        ),
        giliran.traceContext,
      );
    }
    this.kirimEvent(
      createSessionEvent(
        SessionEventType.ModelStreaming,
        this.opsi.sessionId,
        {
          delta: potongan,
          done: false,
          kind: teks ? "text_delta" : "reasoning_delta",
          assistantMessageId: giliran.assistantMessageId,
          partId,
        },
        { turnId: giliran.turnId, traceId: giliran.traceContext.traceId },
      ),
      giliran.traceContext,
    );
  }

  private akhiriGiliran(hasil: HasilGiliranChat | null, dihentikan: boolean): void {
    const giliran = this.giliran;
    if (!giliran || giliran.selesai) return;
    giliran.selesai = false; // tetap bisa kirim event penutup
    this.hentikanDiminta = false;
    if (this.pewaktuHentikan !== null) {
      clearTimeout(this.pewaktuHentikan);
      this.pewaktuHentikan = null;
    }

    if (giliran.teksDimulai) {
      this.kirimEvent(
        createSessionEvent(
          SessionEventType.ModelStreaming,
          this.opsi.sessionId,
          {
            delta: "",
            done: true,
            kind: "text_end",
            assistantMessageId: giliran.assistantMessageId,
            partId: giliran.textPartId,
          },
          { turnId: giliran.turnId, traceId: giliran.traceContext.traceId },
        ),
        giliran.traceContext,
      );
    }
    if (giliran.thinkingDimulai) {
      this.kirimEvent(
        createSessionEvent(
          SessionEventType.ModelStreaming,
          this.opsi.sessionId,
          {
            delta: "",
            done: true,
            kind: "reasoning_end",
            assistantMessageId: giliran.assistantMessageId,
            partId: giliran.reasoningPartId,
          },
          { turnId: giliran.turnId, traceId: giliran.traceContext.traceId },
        ),
        giliran.traceContext,
      );
    }

    const galat = hasil && !hasil.sukses ? (hasil.galat ?? hasil.subtype) : null;
    const respons = galat ?? giliran.teks;
    const resultType = dihentikan
      ? "cancelled"
      : galat !== null
        ? "error_during_execution"
        : "success";
    // T-213: TurnError mengisi snapshot.control.lastError → kartu galat + status "kendala" di peta.
    if (galat !== null && !dihentikan) {
      const klasifikasi = klasifikasiGalatChatClaude(galat);
      this.kirimEvent(
        createSessionEvent(
          SessionEventType.TurnError,
          this.opsi.sessionId,
          {
            error: {
              type: "fungu.claude.error",
              code: klasifikasi.kode,
              message: klasifikasi.pesan,
              retryable: klasifikasi.kode !== "fungu.claude.cliNotFound",
            },
            turnPhase: "claude_result",
            ...(giliran.inputId ? { inputId: giliran.inputId } : {}),
          },
          { turnId: giliran.turnId, traceId: giliran.traceContext.traceId },
        ),
        giliran.traceContext,
      );
    }
    // T-219: usage dari `result.usage` mengisi indikator konteks/kuota lewat `ModelComplete`.
    const token = hasil?.usage;
    this.kirimEvent(
      createSessionEvent(
        SessionEventType.ModelComplete,
        this.opsi.sessionId,
        {
          content: giliran.teks,
          stopReason: hasil?.alasanBerhenti ?? "end_turn",
          usage: {
            inputTokens: token?.inputTokens ?? 0,
            outputTokens: token?.outputTokens ?? 0,
            totalTokens:
              (token?.inputTokens ?? 0) +
              (token?.outputTokens ?? 0) +
              (token?.cacheReadTokens ?? 0) +
              (token?.cacheWriteTokens ?? 0),
            cacheReadTokens: token?.cacheReadTokens ?? 0,
            cacheWriteTokens: token?.cacheWriteTokens ?? 0,
          },
        },
        { turnId: giliran.turnId, traceId: giliran.traceContext.traceId },
      ),
      giliran.traceContext,
    );
    this.kirimEvent(
      createSessionEvent(
        SessionEventType.TurnComplete,
        this.opsi.sessionId,
        {
          response: respons,
          tokenCount: 0,
          usage: undefined,
          toolCallCount: 0,
          duration: Date.now() - giliran.dimulaiPada,
          inputId: giliran.inputId,
          resultType,
        },
        { turnId: giliran.turnId, traceId: giliran.traceContext.traceId },
      ),
      giliran.traceContext,
    );

    if (resultType === "success" && this.nomorGiliran === 1 && this.pesanPertama) {
      this.buatJudulOtomatis(giliran, respons);
    }
    void this.simpanPesanAssistant(giliran, respons, hasil?.biayaUsd ?? null).catch((galatSimpan) =>
      this.logger?.warn("Claude assistant message persistence failed", {
        error: galatSimpan instanceof Error ? galatSimpan.message : String(galatSimpan),
        module: "bootstrap.claude",
      }),
    );
    void this.antreanEvent
      .then(() => giliran.resolve(this.buatHasilGiliran(giliran, respons)))
      .catch((galatTulis) => giliran.reject(galatTulis));
    giliran.selesai = true;
    this.giliran = null;
  }

  private buatHasilGiliran(giliran: GiliranAktif, respons: string): TurnResult {
    const sekarang = new Date();
    return {
      response: respons,
      turnId: giliran.turnId,
      traceId: giliran.traceContext.traceId,
      events: [],
      projection: {
        id: this.opsi.sessionId,
        createdAt: sekarang,
        updatedAt: sekarang,
        mode: "build",
        status: "idle",
        turnCount: this.nomorGiliran,
        totalTokenCount: 0,
        contextUsed: 0,
        contextWindow: 0,
        pendingPermissions: [],
        pendingSteerInputs: [],
        activeToolCalls: [],
        streamingToolLedger: [],
        backgroundTasks: [],
        targetCompletionVerifications: [],
        targetCompletionVerificationTimeline: [],
      },
    };
  }

  private async simpanPesanUser(
    messageId: MessageId,
    teks: string,
    traceContext: TraceContext,
  ): Promise<void> {
    if (!this.sessionStore) return;
    const created = Date.now();
    await this.sessionStore.saveMessage({
      id: messageId,
      sessionID: this.opsi.sessionId,
      role: "user",
      time: { created },
      agent: "claude-cli",
      semantics: {
        origin: "real_user",
        kind: "user_prompt",
        uiVisibility: "visible",
        providerVisibility: "visible",
        transcriptVisibility: "visible",
      },
    });
    await this.sessionStore.savePart({
      id: createPartId(),
      sessionID: this.opsi.sessionId,
      messageID: messageId,
      type: "text",
      text: teks,
      time: { start: created, end: created },
    });
  }

  private async simpanPesanAssistant(
    giliran: GiliranAktif,
    respons: string,
    biayaUsd: number | null,
  ): Promise<void> {
    if (!this.sessionStore || respons === "") return;
    const created = giliran.dimulaiPada;
    await this.sessionStore.saveMessage({
      id: giliran.assistantMessageId,
      sessionID: this.opsi.sessionId,
      role: "assistant",
      time: { created, completed: Date.now() },
      parentID: giliran.messageId,
      mode: "build",
      agent: "claude-cli",
      path: { cwd: this.opsi.folderKerja, root: this.opsi.folderKerja },
      cost: biayaUsd ?? 0,
      tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
      semantics: {
        origin: "agent_runtime",
        kind: "assistant_response",
        uiVisibility: "visible",
        providerVisibility: "visible",
        transcriptVisibility: "visible",
      },
    });
    await this.sessionStore.savePart({
      id: giliran.textPartId,
      sessionID: this.opsi.sessionId,
      messageID: giliran.assistantMessageId,
      type: "text",
      text: respons,
      time: { start: created, end: Date.now() },
    });
    if (giliran.thinking !== "") {
      await this.sessionStore.savePart({
        id: giliran.reasoningPartId,
        sessionID: this.opsi.sessionId,
        messageID: giliran.assistantMessageId,
        type: "reasoning",
        text: giliran.thinking,
        time: { start: created, end: Date.now() },
      });
    }
  }

  private matikanProses(): void {
    if (this.dibunuh || this.selesai) return;
    this.dibunuh = true;
    if (this.pewaktuHentikan !== null) {
      clearTimeout(this.pewaktuHentikan);
      this.pewaktuHentikan = null;
    }
    this.bunuh(this.proses);
  }

  private akhiri(galat: string | null, sinyal: string | null = null): void {
    if (this.selesai) return;
    this.lepasHentikan?.();
    for (const lepas of this.lepasIzin) lepas();
    this.lepasIzin.clear();
    const dihentikan = this.dibunuh;
    const giliran = this.giliran;
    if (giliran && !giliran.selesai) {
      this.akhiriGiliran(
        {
          sukses: false,
          subtype: dihentikan ? "cancelled" : "error_during_execution",
          alasanBerhenti: null,
          galat: dihentikan ? null : (galat ?? sinyal ?? "Proses Claude berhenti"),
          biayaUsd: null,
        },
        dihentikan,
      );
    }
    this.selesai = true;
    if (this.pembersih) {
      this.pembersih.selesai = true;
      prosesAktif.delete(this.pembersih);
    }
  }
}
