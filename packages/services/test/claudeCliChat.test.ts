// Runtime chat Claude (T-209): proses dipalsukan dengan stream palsu, keluaran diambil dari fixture nyata 2.1.325.
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { PassThrough } from "node:stream";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { ChatClaude, type PeristiwaChat, type ProsesChat } from "../src/claude-cli/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const fixture = (nama: string): string =>
  readFileSync(join(here, "..", "..", "shared", "test", "fixtures", "claude-cli", nama), "utf8");

/** Proses palsu: stdin/stdout/stderr berupa stream nyata, kill dicatat. */
class ProsesPalsu extends EventEmitter {
  readonly stdin = new PassThrough();
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  readonly pid = 4242;
  readonly ditulis: string[] = [];

  constructor() {
    super();
    this.stdin.on("data", (b: Buffer) => this.ditulis.push(b.toString()));
  }

  keluar(kode: number | null, sinyal: string | null = null): void {
    this.emit("close", kode, sinyal);
  }
}

const tunggu = (): Promise<void> => new Promise((r) => setTimeout(r, 5));

function buatChat(
  opsi: { lanjutDari?: string; model?: string; effort?: string; batasHentikanMs?: number } = {},
) {
  const proses = new ProsesPalsu();
  const spawnFn = vi.fn(
    (_perintah: string, _args: string[], _opsi: { env?: NodeJS.ProcessEnv }) =>
      proses as unknown as ProsesChat,
  );
  const peristiwa: PeristiwaChat[] = [];
  const bunuhFn = vi.fn((p: ProsesChat) => {
    // Meniru taskkill: proses mati, close terpicu.
    (p as unknown as ProsesPalsu).keluar(null, "SIGTERM");
  });
  const chat = new ChatClaude({
    perintah: "claude-palsu",
    folderKerja: "C:\\kerja",
    model: opsi.model ?? "haiku",
    effort: opsi.effort ?? "medium",
    lanjutDari: opsi.lanjutDari ?? null,
    env: { PATH: "C:\\bin", CLAUDE_CODE_ENTRYPOINT: "desktop", ANTHROPIC_API_KEY: "x" },
    spawnFn,
    bunuhFn,
    batasHentikanMs: opsi.batasHentikanMs ?? 10_000,
    onPeristiwa: (p) => peristiwa.push(p),
  });
  return { chat, proses, spawnFn, bunuhFn, peristiwa };
}

const jenis = (peristiwa: PeristiwaChat[]) => peristiwa.map((p) => p.tipe);

describe("ChatClaude: spawn", () => {
  it("memakai argumen stream-json, model, effort, dan env yang sudah dibersihkan", () => {
    const { spawnFn } = buatChat({ lanjutDari: "sesi-1", model: "opus", effort: "high" });
    expect(spawnFn).toHaveBeenCalledTimes(1);
    const [perintah, args, opsi] = spawnFn.mock.calls[0];
    expect(perintah).toBe("claude-palsu");
    expect(args).toContain("--input-format");
    expect(args).toContain("--include-partial-messages");
    expect(args.slice(-6)).toEqual(["--resume", "sesi-1", "--model", "opus", "--effort", "high"]);
    expect(opsi.env).toEqual({ PATH: "C:\\bin" });
  });
});

describe("ChatClaude: giliran dari fixture halo-sederhana", () => {
  it("teks tumbuh bertahap, sesi tercatat, dan giliran selesai dengan sukses", async () => {
    const { chat, proses, peristiwa } = buatChat();
    chat.kirim("halo");
    expect(proses.ditulis).toHaveLength(1);
    expect(JSON.parse(proses.ditulis[0])).toMatchObject({
      type: "user",
      message: { content: "halo" },
    });

    proses.stdout.write(fixture("halo-sederhana.ndjson"));
    await tunggu();

    const teks = peristiwa.filter((p) => p.tipe === "potongan" && p.jenis === "teks");
    expect(teks.length).toBeGreaterThan(0);
    const sesi = peristiwa.find((p) => p.tipe === "sesi");
    expect(sesi).toBeDefined();
    const selesai = peristiwa.find((p) => p.tipe === "giliran_selesai");
    expect(selesai).toMatchObject({
      tipe: "giliran_selesai",
      dihentikan: false,
      hasil: { sukses: true },
    });
    // Baris system setelah result tidak membuka giliran baru.
    expect(chat.sedangGiliran).toBe(false);
    expect(chat.hidup).toBe(true);
  });

  it("thinking tampil sebagai potongan terpisah (baca-berkas-tool)", async () => {
    const { chat, proses, peristiwa } = buatChat({ effort: "medium" });
    chat.kirim("baca berkas");
    proses.stdout.write(fixture("baca-berkas-tool.ndjson"));
    await tunggu();
    expect(peristiwa.some((p) => p.tipe === "potongan" && p.jenis === "thinking")).toBe(true);
  });
});

describe("ChatClaude: proses hidup antar giliran", () => {
  it("giliran kedua memakai stdin yang sama, proses tidak dimulai ulang", async () => {
    const { chat, proses, spawnFn, peristiwa } = buatChat();
    chat.kirim("satu");
    proses.stdout.write(fixture("halo-sederhana.ndjson"));
    await tunggu();
    chat.kirim("dua");
    expect(proses.ditulis).toHaveLength(2);
    expect(JSON.parse(proses.ditulis[1])).toMatchObject({ message: { content: "dua" } });
    expect(spawnFn).toHaveBeenCalledTimes(1);
    expect(peristiwa.filter((p) => p.tipe === "giliran_selesai")).toHaveLength(1);
  });

  it("kirim saat giliran masih berjalan dan saat proses sudah mati melempar galat", async () => {
    const { chat, proses } = buatChat();
    chat.kirim("satu");
    expect(() => chat.kirim("dua")).toThrow("masih berjalan");
    proses.keluar(0);
    await chat.tamat;
    expect(() => chat.kirim("tiga")).toThrow("sudah berhenti");
  });
});

describe("ChatClaude: hentikan giliran", () => {
  it("interrupt dikirim, proses tetap hidup, dan giliran ditandai dihentikan", async () => {
    const { chat, proses, bunuhFn, peristiwa } = buatChat();
    chat.kirim("panjang");
    chat.hentikanGiliran();
    const interrupt = JSON.parse(proses.ditulis[1]) as Record<string, unknown>;
    expect(interrupt).toMatchObject({ type: "control_request", request: { subtype: "interrupt" } });

    proses.stdout.write(
      JSON.stringify({
        type: "result",
        subtype: "error_during_execution",
        is_error: true,
        result: "dihentikan",
      }) + "\n",
    );
    await tunggu();
    expect(peristiwa.find((p) => p.tipe === "giliran_selesai")).toMatchObject({ dihentikan: true });
    expect(chat.hidup).toBe(true);
    expect(bunuhFn).not.toHaveBeenCalled();
  });

  it("bila CLI tidak menjawab dalam batas waktu, proses dibunuh", async () => {
    vi.useFakeTimers();
    try {
      const { chat, bunuhFn } = buatChat({ batasHentikanMs: 1_000 });
      chat.kirim("panjang");
      chat.hentikanGiliran();
      vi.advanceTimersByTime(1_000);
      expect(bunuhFn).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("tidak melakukan apa-apa bila tidak ada giliran berjalan", () => {
    const { chat, proses } = buatChat();
    chat.hentikanGiliran();
    expect(proses.ditulis).toHaveLength(0);
  });
});

describe("ChatClaude: galat dan keluar", () => {
  it("baris rusak memberi galat tapi chat tetap jalan", async () => {
    const { chat, proses, peristiwa } = buatChat();
    chat.kirim("halo");
    proses.stdout.write("bukan json\n");
    proses.stdout.write(fixture("halo-sederhana.ndjson"));
    await tunggu();
    expect(peristiwa.some((p) => p.tipe === "galat")).toBe(true);
    expect(peristiwa.some((p) => p.tipe === "giliran_selesai")).toBe(true);
    expect(chat.hidup).toBe(true);
  });

  it("proses mati di tengah giliran: giliran ditutup tanpa hasil dan galat berisi stderr", async () => {
    const { chat, proses, peristiwa } = buatChat();
    chat.kirim("halo");
    proses.stderr.write("Failed to authenticate\n");
    await tunggu();
    proses.keluar(1);
    await chat.tamat;
    expect(peristiwa.find((p) => p.tipe === "giliran_selesai")).toMatchObject({
      hasil: null,
      dihentikan: false,
    });
    expect(peristiwa.find((p) => p.tipe === "galat")).toMatchObject({ tipe: "galat" });
    expect(peristiwa.find((p) => p.tipe === "keluar")).toMatchObject({
      kode: 1,
      dihentikan: false,
    });
    expect(chat.hidup).toBe(false);
  });

  it("tutup() menghentikan proses dan tidak menganggapnya galat", async () => {
    const { chat, bunuhFn, peristiwa } = buatChat();
    await chat.tutup();
    expect(bunuhFn).toHaveBeenCalledTimes(1);
    expect(peristiwa.find((p) => p.tipe === "keluar")).toMatchObject({
      dihentikan: true,
      galat: null,
    });
    expect(peristiwa.some((p) => p.tipe === "galat")).toBe(false);
  });

  it("error spawn (binary tidak ada) langsung menutup chat", async () => {
    const proses = new ProsesPalsu();
    const peristiwa: PeristiwaChat[] = [];
    const chat = new ChatClaude({
      spawnFn: () => proses as unknown as ProsesChat,
      onPeristiwa: (p) => peristiwa.push(p),
    });
    proses.emit("error", new Error("spawn claude ENOENT"));
    await chat.tamat;
    expect(chat.hidup).toBe(false);
    expect(jenis(peristiwa)).toContain("keluar");
  });
});
