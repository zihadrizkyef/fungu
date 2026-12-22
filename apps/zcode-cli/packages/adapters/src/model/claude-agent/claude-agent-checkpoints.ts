// ============================================================
// Penunjuk sesi `claude` per titik percakapan (docs/fungu/claude-sebagai-model.md, C11)
// ============================================================
//
// ZCode mengirim SELURUH riwayat di tiap request dan tidak memberi id sesi ke model. Penunjuk ini menjawab
// "sesi `claude` mana yang sudah membaca riwayat ini?": kunci = hash berantai percakapan sampai suatu titik.
// Awalan terpanjang yang cocok menang, jadi edit pesan, cabang chat, dan compaction tidak butuh aturan sendiri.
//
//   akhir giliran   -> disimpan di memori dan disk (bertahan setelah aplikasi ditutup)
//   sesudah hasil tool -> hanya di memori (dipakai bila giliran dibatalkan di tengah jalan)

import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Logger } from "@zcode/contracts";
import type { LanguageModelV3Message } from "./types.js";

const MAX_AGE_MS = 30 * 24 * 60 * 60_000;
/** Batas entri memori; yang tertua dibuang (titik akhir giliran tetap ada di disk). */
const MAX_MEMORY_ENTRIES = 2_000;

export interface ClaudeCheckpoint {
  /** Id sesi `claude` (transkripnya disimpan `claude` sendiri). */
  readonly sessionId: string;
  /** Uuid pesan terakhir di titik ini; dasar cabang bila sesi sudah maju. */
  readonly messageId: string;
  /** Sesi sudah berisi sesuatu sesudah titik ini, jadi hanya boleh dilanjutkan sebagai cabang. */
  readonly advanced: boolean;
}

export interface ConversationPoint {
  readonly key: string;
  /** Jumlah pesan yang tercakup. */
  readonly end: number;
  readonly role: "assistant" | "tool";
}

export interface ClaimedCheckpoint {
  readonly key: string;
  readonly checkpoint: ClaudeCheckpoint;
  /** Pesan mulai indeks ini belum dilihat Claude. */
  readonly start: number;
}

/**
 * Isi pesan yang menentukan kesamaan. Sengaja diabaikan: reasoning (tidak diputar ulang), spasi teks
 * assistant (ZCode bisa merapikannya), dan isi hasil tool (ZCode memangkas hasil lama; Claude tetap memegang
 * versi yang sudah ia baca).
 */
function identityOf(message: LanguageModelV3Message): string[] {
  if (message.role === "system") return [];
  let text = "";
  const parts: string[] = [];
  for (const part of message.content) {
    if (part.type === "text") {
      if (message.role === "assistant") text += part.text.replace(/\s+/gu, "");
      else if (part.text) parts.push(`text:${part.text}`);
    } else if (part.type === "tool-call") parts.push(`call:${part.toolCallId}`);
    else if (part.type === "tool-result") parts.push(`result:${part.toolCallId}`);
    else if (part.type === "file") parts.push(`file:${part.mediaType}:${digestOf(part.data)}`);
  }
  if (text) parts.unshift(`text:${text}`);
  return parts;
}

function digestOf(data: unknown): string {
  const hash = createHash("sha256");
  if (data instanceof Uint8Array) hash.update(Buffer.from(data).toString("base64"));
  else hash.update(String(data).replace(/^data:[^,]*;base64,/iu, ""));
  return hash.digest("hex");
}

/** Titik yang bisa dilanjutkan (sesudah pesan assistant atau hasil tool), urut dari awal percakapan. */
export function conversationPoints(
  conversation: readonly LanguageModelV3Message[],
): ConversationPoint[] {
  const points: ConversationPoint[] = [];
  let chain = "";
  conversation.forEach((message, index) => {
    const parts = identityOf(message);
    if (parts.length === 0) return;
    chain = createHash("sha256")
      .update(JSON.stringify([chain, message.role, parts]))
      .digest("hex");
    if (message.role === "assistant" || message.role === "tool") {
      points.push({ key: chain, end: index + 1, role: message.role });
    }
  });
  return points;
}

/** Kunci titik di ekor percakapan, atau `undefined` bila ekornya bukan pesan assistant/hasil tool. */
export function tailKey(conversation: readonly LanguageModelV3Message[]): string | undefined {
  const last = conversationPoints(conversation).at(-1);
  return last?.end === conversation.length ? last.key : undefined;
}

export class ClaudeAgentCheckpoints {
  private readonly memory = new Map<string, ClaudeCheckpoint>();
  private pruned = false;

  /** Tanpa `directory` penunjuk hanya hidup di memori (tes). */
  constructor(
    private readonly directory?: string,
    private readonly logger?: Logger,
  ) {}

  /**
   * Cari titik terpanjang yang dikenal dan tandai "sudah maju" sebelum dipakai. Penandaan di memori terjadi
   * sinkron sesudah pembacaan, jadi request kedua yang bersamaan pasti melihat `advanced` dan bercabang.
   */
  async claim(
    conversation: readonly LanguageModelV3Message[],
  ): Promise<ClaimedCheckpoint | undefined> {
    for (const point of conversationPoints(conversation).toReversed()) {
      const stored =
        this.memory.get(point.key) ??
        (point.role === "assistant" ? await this.read(point.key) : undefined);
      if (!stored) continue;
      // Baca ulang: request lain bisa mengklaim titik ini selama pembacaan disk.
      const checkpoint = this.memory.get(point.key) ?? stored;
      if (!checkpoint.advanced) await this.save(point.key, { ...checkpoint, advanced: true });
      return { key: point.key, checkpoint, start: point.end };
    }
    return undefined;
  }

  /** Simpan titik di tengah giliran (sesudah hasil tool); hanya memori. */
  remember(key: string, checkpoint: ClaudeCheckpoint): void {
    this.memory.delete(key);
    this.memory.set(key, checkpoint);
    if (this.memory.size > MAX_MEMORY_ENTRIES) {
      this.memory.delete(this.memory.keys().next().value!);
    }
  }

  /** Simpan titik akhir giliran. Kegagalan disk tidak menggagalkan chat. */
  async save(key: string, checkpoint: ClaudeCheckpoint): Promise<void> {
    this.remember(key, checkpoint);
    if (!this.directory) return;
    const file = this.fileOf(key);
    const temporary = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    try {
      await mkdir(this.directory, { recursive: true });
      await writeFile(temporary, JSON.stringify(checkpoint), "utf8");
      await rename(temporary, file);
    } catch (error) {
      this.warn("Claude Agent checkpoint could not be saved", error);
      await rm(temporary, { force: true }).catch(() => undefined);
    }
    await this.prune();
  }

  /** Buang penunjuk yang transkripnya sudah tidak ada. */
  async forget(key: string): Promise<void> {
    this.memory.delete(key);
    if (this.directory) await rm(this.fileOf(key), { force: true }).catch(() => undefined);
  }

  private fileOf(key: string): string {
    return join(this.directory!, `${key}.json`);
  }

  private async read(key: string): Promise<ClaudeCheckpoint | undefined> {
    if (!this.directory) return undefined;
    try {
      const value = JSON.parse(await readFile(this.fileOf(key), "utf8")) as Partial<ClaudeCheckpoint>;
      if (typeof value.sessionId !== "string" || typeof value.messageId !== "string") return undefined;
      return {
        sessionId: value.sessionId,
        messageId: value.messageId,
        advanced: value.advanced !== false,
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        this.warn("Claude Agent checkpoint could not be read", error);
      }
      return undefined;
    }
  }

  /** Sekali per proses: buang file yang lewat 30 hari (transkrip `claude` sendiri tidak disentuh). */
  private async prune(): Promise<void> {
    if (this.pruned || !this.directory) return;
    this.pruned = true;
    try {
      const limit = Date.now() - MAX_AGE_MS;
      for (const name of await readdir(this.directory)) {
        if (!/^[0-9a-f]{64}\.json(\..*\.tmp)?$/u.test(name)) continue;
        const file = join(this.directory, name);
        const info = await stat(file).catch(() => undefined);
        if (info && info.mtimeMs < limit) await rm(file, { force: true });
      }
    } catch (error) {
      this.warn("Claude Agent checkpoints could not be pruned", error);
    }
  }

  private warn(message: string, error: unknown): void {
    this.logger?.warn(message, { error: error instanceof Error ? error.message : String(error) });
  }
}

const shared = new Map<string, ClaudeAgentCheckpoints>();

/** Penyimpanan bersama proses ini per folder data ZCode: model dibuat ulang per request. */
export function defaultClaudeAgentCheckpoints(
  env: NodeJS.ProcessEnv,
  logger?: Logger,
): ClaudeAgentCheckpoints {
  const root = env.ZCODE_STORAGE_DIR?.trim() || join(homedir(), ".zcode");
  const directory = join(root, "cli", "claude-agent-sessions");
  let checkpoints = shared.get(directory);
  if (!checkpoints) {
    checkpoints = new ClaudeAgentCheckpoints(directory, logger);
    shared.set(directory, checkpoints);
  }
  return checkpoints;
}
