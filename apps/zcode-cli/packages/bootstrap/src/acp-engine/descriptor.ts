/**
 * `AcpEngineDescriptor` (docs/fungu/mesin-luar-agnostik.md): satu-satunya tempat perbedaan antar
 * mesin ACP dinyatakan. Sesi generik (`acpSession.ts`), controller generik (`acpController.ts`),
 * izin generik (`acpPermission.ts`) dan stream generik (`acpStream.ts`) hanya membaca descriptor
 * — modul `acp-engine` dilarang menyebut nama mesin atau bercabang per providerId. Mesin baru
 * masuk dengan mendaftarkan descriptor barunya di registry engine.
 *
 * Isi field mengikuti tabel beda antar mesin ACP di papan kerja Fungu (Q1): spawn/proses,
 * `initializeParams`, pemilihan model, parsing config, konfigurasi izin (policy + auto-allow +
 * fallback optionId), klasifikasi galat (termasuk sesi hilang untuk resume), dan hook opsional
 * subagent. Capability tampilan (composer/kartu pengaturan) tetap milik registry UI
 * `external-engine-ui`; descriptor tidak menduplikasinya sampai ada konsumen runtime.
 */
import type { AcpClient, AcpClientOptions } from "@zcode/shared/acp";
import type {
  Logger,
  ModelCompletePayload,
  SessionEventType,
  SessionId,
  SessionStorePort,
} from "@zcode/contracts";
import type {
  ExternalEngineControllerDeps,
  ExternalEngineInteractionAnswer,
} from "../external-engine/index.js";
import type { AcpEngineStreamHooks } from "./acpStream.js";
import type { AcpActiveTurn } from "./acpTurn.js";

/**
 * Kegagalan dengan kode Fungu stabil yang dilempar hook descriptor (mis. model tidak tersedia)
 * sebelum prompt terkirim; sesi mengubahnya jadi `TurnError` tanpa klasifikasi ulang.
 */
export class AcpTurnError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Galat stabil untuk payload `TurnError.error` (kode milik engine, pesan siap tampil). */
export interface AcpErrorPayload {
  code: string;
  message: string;
}

/** Bagaimana mode sesi Fungu diterapkan ke engine: mode agen + siapa yang menjawab izin. */
export interface AcpPolicy {
  /** Mode agen sisi engine (nilai `configId:"mode"`; kosakata milik engine). */
  agentMode: string;
  /**
   * Siapa menjawab `session/request_permission`: `none` = user (tanya semua), `edits` = edit
   * di-auto-allow dan shell tetap tanya, `all` = semua di-auto-allow.
   */
  autoAllow: "none" | "edits" | "all";
}

/**
 * State config satu sesi engine: daftar model yang ditawarkan, model aktif, dan mode agen aktif.
 * Sumbernya hasil `session/new`/`session/load` dan setiap respons `session/set_config_option`
 * (T0: respons adalah satu-satunya sumber `currentValue`, jangan asumsikan switch berhasil).
 * Field effort opsional (Q15): hanya engine dengan hook `selectEffort` yang mengisinya.
 */
export interface AcpConfigSnapshot {
  /** Id model yang bisa dipilih (opaque string per engine). */
  modelIds: string[];
  currentModelId: string | null;
  currentModeId: string | null;
  /** Level effort yang ditawarkan engine (kosong/absen = tidak ada kontrol effort). */
  effortIds?: string[];
  /** Level effort aktif menurut respons engine terakhir. */
  currentEffortId?: string | null;
}

/** Snapshot kuota langganan generik (payload `ModelComplete.engineQuota`, Q16). */
export type AcpSubscriptionQuota = NonNullable<ModelCompletePayload["engineQuota"]>;

export const EMPTY_ACP_CONFIG: AcpConfigSnapshot = {
  modelIds: [],
  currentModelId: null,
  currentModeId: null,
};

/** Proses agen ACP yang sudah hidup: client JSON-RPC + kendali proses. */
export interface AcpProcessHandle {
  readonly client: AcpClient;
  /** Selesai dengan deskripsi exit saat proses berakhir (`error` = non-zero/crash). */
  readonly exited: Promise<{ error: string | null }>;
  readonly alive: boolean;
  kill(): void;
}

export interface StartAcpProcessOptions {
  cwd: string;
  env?: NodeJS.ProcessEnv;
  /** Binary eksplisit (tes/override); default = resolver milik engine. */
  command?: string;
  onNotification: AcpClientOptions["onNotification"];
  onRequest: AcpClientOptions["onRequest"];
}

export type AcpStartProcess = (options: StartAcpProcessOptions) => Promise<AcpProcessHandle>;

/** Konteks pemilihan model sebelum tiap prompt (dipanggil sesi generik dari `applyConfig`). */
export interface AcpModelSelectionContext {
  readonly client: AcpClient;
  /** Id sesi engine (hasil `session/new` / `session/load`). */
  readonly sessionId: string;
  /** Model id dari composer; kosong/undefined = pertahankan model aktif engine. */
  readonly requestedModelId: string | undefined;
  readonly config: AcpConfigSnapshot;
  /** Gabungkan hasil `set_config_option` (atau setara) ke state config sesi. */
  applyResult(result: Record<string, unknown>): void;
}

/**
 * Konteks penerapan effort sebelum tiap prompt (Q15; hanya engine dengan hook `selectEffort`).
 * Bentuknya sengaja sama dengan {@link AcpModelSelectionContext}: respons engine adalah
 * satu-satunya sumber nilai aktif.
 */
export interface AcpEffortSelectionContext {
  readonly client: AcpClient;
  readonly sessionId: string;
  /** Level effort dari composer; kosong/undefined = pertahankan nilai aktif engine. */
  readonly requestedEffort: string | undefined;
  readonly config: AcpConfigSnapshot;
  applyResult(result: Record<string, unknown>): void;
}

/** Port event sesi induk untuk hook subagent (emit antre, append langsung di dalam enqueue). */
export interface AcpSubagentPort {
  emit(turn: AcpActiveTurn, type: SessionEventType, payload: unknown): void;
  /** Menjalankan tugas async di antrean event sesi induk (urutan tetap sama dengan emit). */
  enqueue(task: () => Promise<void>): void;
  /** Append langsung tanpa antre; hanya boleh dipanggil dari dalam `enqueue`. */
  appendNow(turn: AcpActiveTurn, type: SessionEventType, payload: unknown): Promise<void>;
}

export interface AcpSubagentContext {
  /** Hook stream dari descriptor yang sama; update anak dipetakan persis seperti sesi induk. */
  readonly streamHooks: AcpEngineStreamHooks;
  readonly port: AcpSubagentPort;
  /** `true` selama replay `session/load` induk berjalan; update anak dibuang saat itu. */
  isReplaying(): boolean;
  openChildSession(): ExternalEngineControllerDeps["openChildSession"];
  sessionStore(): SessionStorePort | undefined;
  workingDirectory: string;
  logger?: Logger;
}

/** Kanal subagent milik engine (bentuknya beda per mesin; hari ini hanya engine tertentu punya). */
export interface AcpSubagentHooks {
  /** Update induk sebelum dipetakan ke giliran (mengenali tool subagent + penghubungnya). */
  onParentUpdate(turn: AcpActiveTurn, update: Record<string, unknown>): void;
  /** Notifikasi kanal engine sendiri; `true` = dikonsumsi (bukan `session/update` biasa). */
  onNotification(method: string, params: unknown): boolean;
  /** Proses mati / sesi ditutup: semua subagent yang masih berjalan tidak akan pernah selesai. */
  closeAll(status: "cancelled" | "failed"): void;
}

/** Literal optionId fallback per engine bila opsi izin tidak membawa `kind` yang dikenali. */
export interface AcpPermissionOptionFallbacks {
  allowOnce: string;
  allowAlways: string;
  rejectOnce: string;
}

/** Satu opsi izin yang benar-benar dikirim agen di `session/request_permission`. */
export interface AcpPermissionOption {
  readonly optionId: string;
  readonly kind?: string;
}

/**
 * Konteks hook engine {@link AcpEngineDescriptor.questionAnswerExtras}: input tool pertanyaan
 * (hasil `mapTool`, memuat `questions`) dan jawaban kartu pertanyaan v4.
 */
export interface AcpQuestionAnswerContext {
  readonly input: Record<string, unknown>;
  readonly answer: ExternalEngineInteractionAnswer;
}

/**
 * Konteks hook engine {@link AcpEngineDescriptor.selectPermissionOption}: kind yang sedang
 * dipilih, hasil generik pilih-by-kind, dan daftar opsi nyata dari agen.
 */
export interface AcpPermissionOptionSelection {
  /** Kind yang sedang dipilih: `allow_once` / `allow_always` / `reject_once`. */
  readonly kind: string;
  /** Hasil generik: optionId pertama ber-kind itu, atau fallback literal bila kind absen. */
  readonly byKind: string;
  readonly options: readonly AcpPermissionOption[];
  /** Nama tool Fungu hasil `mapTool` engine (mis. `Bash`, `Edit`, `ExitPlanMode`). */
  readonly toolName: string;
}

export interface AcpEngineDescriptor {
  /** Cocok dengan `modelSelection.providerId` (sama dengan `ExternalEngine.providerId`). */
  readonly providerId: string;
  /** Nilai `info.agent` pada pesan tersimpan milik engine (catch-up mengenali giliran darinya). */
  readonly agentName: string;
  /** Label singkat untuk teks log dan pesan galat internal (mis. nama prosesnya). */
  readonly agentLabel: string;
  /** Nama modul logger (AGENTS.md: `createServiceLogger`/logger bootstrap per modul). */
  readonly logModule: string;
  /** Nilai `type` pada payload `TurnError.error` milik engine ini. */
  readonly errorType: string;
  /** Nilai `turnPhase` pada payload `TurnError` saat hasil prompt gagal. */
  readonly resultTurnPhase: string;
  /** Prefiks id interaksi izin di jembatan v4 (`resolveInteraction`). */
  readonly interactionPrefix: string;
  /** Proses yang menganggur selama ini ditutup controller (capability `idleReap`). */
  readonly idleProcessTimeoutMs: number;
  /** Slash command pemadatan konteks milik engine (docs/fungu/batas-auto-compact.md). */
  readonly compactCommand: string;
  /** Params request `initialize` (capability klien beda per engine, mis. kanal child-session). */
  readonly initializeParams: Record<string, unknown>;
  readonly permissionOptionFallbacks: AcpPermissionOptionFallbacks;
  readonly streamHooks: AcpEngineStreamHooks;

  /** Menyalakan satu proses agen ACP (resolver binary + env konfigurasi milik engine). */
  startProcess(options: StartAcpProcessOptions): Promise<AcpProcessHandle>;
  /** `true` bila galat berarti binary tidak ditemukan (dipetakan ke kode notInstalled). */
  isNotInstalledError(error: unknown): boolean;
  /** Klasifikasi galat engine: teks galat spawn/exit atau pesan JSON-RPC → kode Fungu stabil. */
  classifyError(message: string, rpcCode?: number): AcpErrorPayload;
  /** Galat yang retry tidak bisa perbaiki (user harus install/sign-in dulu). */
  isRetryableError(code: string): boolean;
  /**
   * Klasifikasi galat sesi-hilang saat `session/load` (kode RPC beda per engine). Default
   * (`undefined`) = setiap kegagalan load dianggap sesi hilang; engine boleh menyempitkan.
   */
  isSessionLostError?(error: unknown): boolean;
  /** Mode sesi Fungu → policy engine (mode agen + tingkat auto-allow izin). */
  policyFromSessionMode(mode: string | null | undefined): AcpPolicy;
  /** `true` bila policy menjawab request izin dengan ACP tool kind ini tanpa bertanya. */
  autoAllows(policy: AcpPolicy, kind: string | undefined): boolean;
  /**
   * Hook opsional: penyempurnaan pilihan opsi izin dari opsi yang benar-benar dikirim agen,
   * dipakai bila satu `kind` ditawarkan beberapa kali dengan semantik berbeda (mis. kartu
   * keluar-plan). `undefined` = pakai hasil generik pilih-by-kind. Lapisan generik memvalidasi
   * hasilnya terhadap opsi nyata: optionId yang tidak ditawarkan agen tidak pernah dikirim.
   */
  selectPermissionOption?(selection: AcpPermissionOptionSelection): string | undefined;
  /**
   * Hook opsional: field tambahan pada respons `session/request_permission` milik kartu
   * pertanyaan (tool yang dipetakan engine ke `AskUserQuestion`; docs/fungu/kartu-pertanyaan-claude.md).
   * Bentuk wire jawaban adalah milik engine (mis. kunci indeks vs teks pertanyaan), jadi lapisan
   * generik hanya menggabungkan hasilnya ke top-level respons `{outcome:…}` saat user menerima
   * kartunya. `undefined`/absen = respons outcome polos.
   */
  questionAnswerExtras?(context: AcpQuestionAnswerContext): Record<string, unknown> | undefined;
  /**
   * Baca state config dari hasil `session/new`/`session/load` atau respons
   * `session/set_config_option`; `previous` dipakai bila hasil tidak memuat info usable.
   */
  parseConfig(result: Record<string, unknown>, previous: AcpConfigSnapshot): AcpConfigSnapshot;
  /**
   * Terapkan model pilihan composer sebelum prompt (validasi daftar + switch bila perlu);
   * mengembalikan model id efektif, atau melempar {@link AcpTurnError} bila tidak bisa.
   */
  selectModel(context: AcpModelSelectionContext): Promise<string | null>;
  /**
   * Hook opsional (capability `effort`, Q15): terapkan effort pilihan composer sebelum prompt;
   * mengembalikan effort efektif atau `null` bila tidak diterapkan. Tidak boleh melempar untuk
   * nilai tak dikenal — turn tidak boleh gagal hanya karena effort (lewati, kembalikan null).
   */
  selectEffort?(context: AcpEffortSelectionContext): Promise<string | null>;
  /**
   * Hook opsional (capability `quota` reaktif, Q16): baca sinyal kuota langganan dari galat
   * giliran (mis. `data` JSON-RPC saat engine menolak prompt karena kredit habis). `null` =
   * galat biasa tanpa informasi kuota.
   */
  subscriptionQuotaFromError?(error: unknown): AcpSubscriptionQuota | null;
  /** Registrasi stop button/preemption di jembatan v4; mengembalikan release. */
  registerStop(sessionId: SessionId, stop: () => void): () => void;
  /** Registrasi jawaban kartu izin di jembatan v4; mengembalikan release. */
  registerInteraction(
    interactionId: string,
    responder: (answer: ExternalEngineInteractionAnswer) => void,
  ): () => void;
  /** Registrasi `switchCollaborationMode` live di jembatan v4; mengembalikan release. */
  registerModeSync(sessionId: SessionId, sync: (mode: string) => void): () => void;
  /** Id sesi engine yang tersimpan untuk `session/load`; `null` = mulai sesi baru. */
  readStoredEngineSessionId(
    store: SessionStorePort | undefined,
    sessionId: SessionId,
  ): Promise<string | null>;
  /** Simpan id sesi engine segera setelah `session/new` supaya proses baru bisa load. */
  writeStoredEngineSessionId(
    store: SessionStorePort | undefined,
    sessionId: SessionId,
    engineSessionId: string,
  ): Promise<void>;
  /** Hook opsional: kanal subagent engine (tracker tetap milik engine, bukan lapisan generik). */
  createSubagents?(context: AcpSubagentContext): AcpSubagentHooks;
}
