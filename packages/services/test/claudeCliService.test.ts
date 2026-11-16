// Layanan `claude-cli-service` untuk Pengaturan (T-207). Binary, proses login, dan status dipalsukan.
import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import {
  createClaudeCliService,
  type FungsiJalan,
  type HasilJalan,
  type ProsesLogin,
  type ClaudeCliView,
} from "../src/claude-cli/index.js";

const ok = (stdout: string): HasilJalan => ({ stdout, tidakAda: false, gagal: false });
const tidakAda: HasilJalan = { stdout: "", tidakAda: true, gagal: true };

/** Binary ada dengan versi 2.1.325; `claude auth status` tidak dijawab (login = tidak-diketahui). */
const jalanAdaBinary: FungsiJalan = async (_perintah, args) => {
  if (args[0] === "--version") return ok("2.1.325 (Claude Code)\n");
  if (args[0] === "auth") return tidakAda;
  return ok("C:\\contoh\\claude.exe\r\n");
};

/** Binary tidak ada di PATH. */
const jalanTanpaBinary: FungsiJalan = async () => tidakAda;

/** Proses login palsu: keluaran dan kode keluar didorong dari test. */
function prosesPalsu() {
  const stdout = new EventEmitter();
  const stderr = new EventEmitter();
  const proses = Object.assign(new EventEmitter(), {
    pid: 999,
    stdout,
    stderr,
    kill: vi.fn(() => true),
  });
  return {
    proses: proses as unknown as ProsesLogin & EventEmitter,
    cetak: (teks: string) => stdout.emit("data", Buffer.from(teks)),
    keluar: (kode: number | null) => proses.emit("close", kode),
  };
}

describe("createClaudeCliService", () => {
  it("getView membawa kondisi binary; tanpa binary, login tidak diperiksa", async () => {
    const layanan = createClaudeCliService({ jalan: jalanTanpaBinary });
    const view = await layanan.getView();
    expect(view).toEqual({
      kondisi: { ada: false, alasan: "tidak-ditemukan" },
      loginBerjalan: false,
      tautanLogin: null,
    });
    layanan.dispose();
  });

  it("getView dengan binary ada membawa versi", async () => {
    const layanan = createClaudeCliService({ jalan: jalanAdaBinary });
    const view = await layanan.getView();
    expect(view.kondisi).toMatchObject({ ada: true, versi: "2.1.325" });
    layanan.dispose();
  });

  it("mulaiLogin mengembalikan tautan dan menandai login berjalan", async () => {
    const palsu = prosesPalsu();
    const bunuh = vi.fn();
    const layanan = createClaudeCliService({
      jalan: jalanAdaBinary,
      buka: () => palsu.proses,
      cekSudahLogin: async () => false,
      selangMs: 1_000_000,
      bunuh,
    });
    const mulai = layanan.mulaiLogin();
    palsu.cetak("Buka https://claude.ai/oauth/authorize?state=uji di browser\n");
    const view = await mulai;
    expect(view.loginBerjalan).toBe(true);
    expect(view.tautanLogin).toBe("https://claude.ai/oauth/authorize?state=uji");
    await layanan.batalLogin();
    layanan.dispose();
  });

  it("saat login selesai, onDidChange mengirim view baru dengan login tidak berjalan", async () => {
    const palsu = prosesPalsu();
    const layanan = createClaudeCliService({
      jalan: jalanAdaBinary,
      buka: () => palsu.proses,
      cekSudahLogin: async () => false,
      selangMs: 1_000_000,
      bunuh: vi.fn(),
    });
    const terima = new Promise<ClaudeCliView>((selesai) => {
      let sudahSelesai = false;
      layanan.onDidChange((view) => {
        if (!view.loginBerjalan && !sudahSelesai) {
          sudahSelesai = true;
          selesai(view);
        }
      });
    });
    const mulai = layanan.mulaiLogin();
    palsu.cetak("https://claude.ai/oauth/authorize?state=selesai\n");
    await mulai;
    palsu.keluar(0);
    const view = await terima;
    expect(view.loginBerjalan).toBe(false);
    expect(view.tautanLogin).toBeNull();
    layanan.dispose();
  });

  it("batalLogin menghentikan proses dan menghapus status berjalan", async () => {
    const palsu = prosesPalsu();
    const bunuh = vi.fn();
    const layanan = createClaudeCliService({
      jalan: jalanAdaBinary,
      buka: () => palsu.proses,
      cekSudahLogin: async () => false,
      selangMs: 1_000_000,
      bunuh,
    });
    const mulai = layanan.mulaiLogin();
    palsu.cetak("https://claude.ai/oauth/authorize?state=batal\n");
    await mulai;
    const view = await layanan.batalLogin();
    expect(bunuh).toHaveBeenCalledTimes(1);
    expect(view.loginBerjalan).toBe(false);
    layanan.dispose();
  });

  it("setelah dispose, pemanggilan ditolak", async () => {
    const layanan = createClaudeCliService({ jalan: jalanAdaBinary });
    layanan.dispose();
    await expect(layanan.getView()).rejects.toThrow("sudah dibuang");
  });
});
