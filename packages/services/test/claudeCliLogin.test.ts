// Login `claude auth login` (T-206). Proses dipalsukan; tidak ada browser atau binary asli.
import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { PengelolaLoginClaude, type ProsesLogin } from "../src/claude-cli/index.js";

/** Proses palsu: stdout/stderr bisa didorong dari test, `close` dikirim lewat `keluar`. */
function prosesPalsu() {
  const stdout = new EventEmitter();
  const stderr = new EventEmitter();
  const proses = Object.assign(new EventEmitter(), {
    pid: 4321,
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

const SUDAH = async () => true;
const BELUM = async () => false;

describe("PengelolaLoginClaude", () => {
  it("mengembalikan tautan saat CLI mencetaknya", async () => {
    const palsu = prosesPalsu();
    const pengelola = new PengelolaLoginClaude({
      buka: () => palsu.proses,
      cekSudahLogin: BELUM,
      selangMs: 1_000_000,
    });
    const mulai = pengelola.mulai();
    palsu.cetak("Buka https://claude.ai/oauth/authorize?state=abc di browser\n");
    const { tautan } = await mulai;
    expect(tautan).toBe("https://claude.ai/oauth/authorize?state=abc");
    expect(pengelola.tautan()).toBe("https://claude.ai/oauth/authorize?state=abc");
    pengelola.batal();
  });

  it("tautan yang terpotong di dua potongan tetap terbaca", async () => {
    const palsu = prosesPalsu();
    const pengelola = new PengelolaLoginClaude({
      buka: () => palsu.proses,
      cekSudahLogin: BELUM,
      selangMs: 1_000_000,
    });
    const mulai = pengelola.mulai();
    palsu.cetak("Buka https://claude.ai/oa");
    palsu.cetak("uth/authorize?x=1\n");
    expect((await mulai).tautan).toBe("https://claude.ai/oauth/authorize?x=1");
    pengelola.batal();
  });

  it("tanpa tautan, mulai tetap kembali setelah batas tunggu tautan dengan tautan null", async () => {
    const palsu = prosesPalsu();
    const pengelola = new PengelolaLoginClaude({
      buka: () => palsu.proses,
      cekSudahLogin: BELUM,
      selangMs: 1_000_000,
      batasTautanMs: 5,
    });
    const { tautan } = await pengelola.mulai();
    expect(tautan).toBeNull();
    pengelola.batal();
  });

  it("status berubah dari belum login ke sudah login = berhasil, proses dihentikan", async () => {
    const palsu = prosesPalsu();
    let giliran = 0;
    const cek = vi.fn(async () => {
      giliran += 1;
      return giliran > 1; // panggilan pertama: belum login; berikutnya: sudah
    });
    const bunuh = vi.fn();
    const pengelola = new PengelolaLoginClaude({
      buka: () => palsu.proses,
      cekSudahLogin: cek,
      bunuh,
      selangMs: 2,
      batasTautanMs: 1,
    });
    const { hasil } = await pengelola.mulai();
    await expect(hasil).resolves.toBe("berhasil");
    expect(bunuh).toHaveBeenCalledTimes(1);
  });

  it("proses keluar dengan kode 0 = berhasil, kode lain = gagal", async () => {
    const satu = prosesPalsu();
    const p1 = new PengelolaLoginClaude({
      buka: () => satu.proses,
      cekSudahLogin: BELUM,
      selangMs: 1_000_000,
      batasTautanMs: 1,
    });
    const m1 = await p1.mulai();
    satu.keluar(0);
    await expect(m1.hasil).resolves.toBe("berhasil");

    const dua = prosesPalsu();
    const p2 = new PengelolaLoginClaude({
      buka: () => dua.proses,
      cekSudahLogin: BELUM,
      selangMs: 1_000_000,
      batasTautanMs: 1,
    });
    const m2 = await p2.mulai();
    dua.keluar(1);
    await expect(m2.hasil).resolves.toBe("gagal");
  });

  it("sudah login sejak awal tidak langsung dianggap berhasil; menunggu proses keluar", async () => {
    const palsu = prosesPalsu();
    const pengelola = new PengelolaLoginClaude({
      buka: () => palsu.proses,
      cekSudahLogin: SUDAH,
      selangMs: 2,
      batasTautanMs: 1,
    });
    const { hasil } = await pengelola.mulai();
    let selesai = false;
    void hasil.then(() => (selesai = true));
    await new Promise((s) => setTimeout(s, 20));
    expect(selesai).toBe(false);
    palsu.keluar(0);
    await expect(hasil).resolves.toBe("berhasil");
  });

  it("batal = hasil 'batal' dan proses dibunuh", async () => {
    const palsu = prosesPalsu();
    const bunuh = vi.fn();
    const pengelola = new PengelolaLoginClaude({
      buka: () => palsu.proses,
      cekSudahLogin: BELUM,
      bunuh,
      selangMs: 1_000_000,
      batasTautanMs: 1,
    });
    const { hasil } = await pengelola.mulai();
    pengelola.batal();
    await expect(hasil).resolves.toBe("batal");
    expect(bunuh).toHaveBeenCalledTimes(1);
    expect(pengelola.tautan()).toBeNull();
  });

  it("batas waktu login habis = gagal dan proses dibunuh", async () => {
    const palsu = prosesPalsu();
    const bunuh = vi.fn();
    const pengelola = new PengelolaLoginClaude({
      buka: () => palsu.proses,
      cekSudahLogin: BELUM,
      bunuh,
      selangMs: 1_000_000,
      batasMs: 10,
      batasTautanMs: 1,
    });
    const { hasil } = await pengelola.mulai();
    await expect(hasil).resolves.toBe("gagal");
    expect(bunuh).toHaveBeenCalledTimes(1);
  });

  it("pemanggilan kedua selagi berjalan memakai proses yang sama", async () => {
    const palsu = prosesPalsu();
    const buka = vi.fn(() => palsu.proses);
    const pengelola = new PengelolaLoginClaude({
      buka,
      cekSudahLogin: BELUM,
      selangMs: 1_000_000,
      batasTautanMs: 1,
    });
    await pengelola.mulai();
    await pengelola.mulai();
    expect(buka).toHaveBeenCalledTimes(1);
    expect(buka).toHaveBeenCalledWith("claude", ["auth", "login"]);
    pengelola.batal();
  });

  it("binary tidak bisa dijalankan = gagal tanpa melempar", async () => {
    const pengelola = new PengelolaLoginClaude({
      buka: () => {
        throw new Error("ENOENT");
      },
    });
    const { tautan, hasil } = await pengelola.mulai();
    expect(tautan).toBeNull();
    await expect(hasil).resolves.toBe("gagal");
  });
});
