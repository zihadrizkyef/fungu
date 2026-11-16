// Daftar model Claude dari CLI (T-208): proses dipalsukan, balasan diambil dari fixture nyata 2.1.325.
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  ambilDaftarModelClaude,
  createClaudeCliService,
  type FungsiJalan,
  type HasilJalan,
  type ProsesDaftar,
} from "../src/claude-cli/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const balasan = readFileSync(
  join(here, "..", "..", "shared", "test", "fixtures", "claude-cli", "initialize-2.1.325.ndjson"),
  "utf8",
).trim();

const ok = (stdout: string): HasilJalan => ({ stdout, tidakAda: false, gagal: false });

/** Binary ada dengan versi 2.1.325; `claude auth status` tidak dijawab. */
const jalanAdaBinary: FungsiJalan = async (_perintah, args) => {
  if (args[0] === "--version") return ok("2.1.325 (Claude Code)\n");
  if (args[0] === "auth") return { stdout: "", tidakAda: true, gagal: true };
  return ok("C:\\contoh\\claude.exe\r\n");
};

/**
 * Proses palsu. `jawab`: "balasan" = kirim fixture setelah `initialize` ditulis; "tutup" = proses
 * langsung tutup tanpa keluaran; "diam" = tidak menjawab (untuk uji batas waktu).
 */
function prosesPalsu(jawab: "balasan" | "tutup" | "diam") {
  const stdout = new EventEmitter();
  const stderr = new EventEmitter();
  const proses = new EventEmitter() as EventEmitter & ProsesDaftar;
  const tulis: string[] = [];
  Object.assign(proses, {
    stdout,
    stderr,
    pid: undefined,
    stdin: {
      write: (potongan: string) => {
        tulis.push(potongan);
        if (jawab === "balasan") setImmediate(() => stdout.emit("data", `${balasan}\n`));
        if (jawab === "tutup") setImmediate(() => proses.emit("close", 1));
        return true;
      },
      on: () => undefined,
    },
    kill: vi.fn(() => true),
  });
  return { proses, tulis };
}

describe("ambilDaftarModelClaude", () => {
  it("mengirim initialize lalu membaca models dari balasan", async () => {
    const palsu = prosesPalsu("balasan");
    const bunuh = vi.fn();
    const models = await ambilDaftarModelClaude({
      bukaDaftar: () => palsu.proses,
      bunuhDaftar: bunuh,
    });
    expect(models?.map((m) => m.nilai)).toContain("opus");
    expect(palsu.tulis).toHaveLength(1);
    expect(JSON.parse(palsu.tulis[0]!)).toMatchObject({
      type: "control_request",
      request: { subtype: "initialize" },
    });
    expect(bunuh).toHaveBeenCalledTimes(1);
  });

  it("proses tutup sebelum menjawab menghasilkan null", async () => {
    const palsu = prosesPalsu("tutup");
    await expect(ambilDaftarModelClaude({ bukaDaftar: () => palsu.proses, bunuhDaftar: vi.fn() })).resolves.toBeNull();
  });

  it("lewat batas waktu menghasilkan null dan proses dibunuh", async () => {
    const palsu = prosesPalsu("diam");
    const bunuh = vi.fn();
    const models = await ambilDaftarModelClaude({
      bukaDaftar: () => palsu.proses,
      bunuhDaftar: bunuh,
      batasMs: 10,
    });
    expect(models).toBeNull();
    expect(bunuh).toHaveBeenCalledTimes(1);
  });

  it("binary tidak bisa dibuka menghasilkan null tanpa melempar", async () => {
    const models = await ambilDaftarModelClaude({
      bukaDaftar: () => {
        throw new Error("ENOENT");
      },
    });
    expect(models).toBeNull();
  });
});

describe("getDaftarModel (cache di claudeCliService)", () => {
  it("menyimpan jawaban CLI selama versi binary sama, dan menyegarkan saat diminta", async () => {
    const buka = vi.fn(() => prosesPalsu("balasan").proses);
    const layanan = createClaudeCliService({
      jalan: jalanAdaBinary,
      bukaDaftar: buka,
      bunuhDaftar: vi.fn(),
    });
    await layanan.getView();
    const pertama = await layanan.getDaftarModel();
    const kedua = await layanan.getDaftarModel();
    expect(pertama.sumber).toBe("cli");
    expect(kedua).toEqual(pertama);
    expect(buka).toHaveBeenCalledTimes(1);

    await layanan.getDaftarModel(true);
    expect(buka).toHaveBeenCalledTimes(2);
    layanan.dispose();
  });

  it("jawaban gagal memakai alias cadangan dan tidak di-cache", async () => {
    let giliran = 0;
    const buka = vi.fn(() => {
      giliran += 1;
      return prosesPalsu(giliran === 1 ? "tutup" : "balasan").proses;
    });
    const layanan = createClaudeCliService({
      jalan: jalanAdaBinary,
      bukaDaftar: buka,
      bunuhDaftar: vi.fn(),
    });
    await layanan.getView();
    const gagal = await layanan.getDaftarModel();
    expect(gagal.sumber).toBe("cadangan");
    expect(gagal.models.map((m) => m.nilai)).toEqual(["fable", "opus", "sonnet", "haiku"]);

    const berhasil = await layanan.getDaftarModel();
    expect(berhasil.sumber).toBe("cli");
    expect(buka).toHaveBeenCalledTimes(2);
    layanan.dispose();
  });

  it("pemanggilan bersamaan memakai satu proses", async () => {
    const buka = vi.fn(() => prosesPalsu("balasan").proses);
    const layanan = createClaudeCliService({
      jalan: jalanAdaBinary,
      bukaDaftar: buka,
      bunuhDaftar: vi.fn(),
    });
    await layanan.getView();
    await Promise.all([layanan.getDaftarModel(), layanan.getDaftarModel()]);
    expect(buka).toHaveBeenCalledTimes(1);
    layanan.dispose();
  });
});
