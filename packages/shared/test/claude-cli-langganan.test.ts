// Tampilan "Langganan Claude" di Pengaturan (T-207). Murni, tanpa proses.
import { describe, expect, it } from "vitest";
import { tampilkanStatusClaudeCli, type KondisiClaudeCli } from "../src/claude-cli/index.js";

const SUDAH_LOGIN: KondisiClaudeCli = {
  ada: true,
  lokasi: "C:\\npm\\claude.cmd",
  versi: "2.1.325",
  login: { status: "sudah-login", kedaluwarsaPada: null },
};

describe("tampilkanStatusClaudeCli", () => {
  it("belum ada hasil deteksi: tidak ada baris login dan tidak ada tombol", () => {
    expect(tampilkanStatusClaudeCli(null, false)).toEqual({
      binary: { status: "belum-diperiksa" },
      login: null,
      aksiLogin: "tidak",
    });
  });

  it("binary tidak ditemukan: tanpa baris login", () => {
    const hasil = tampilkanStatusClaudeCli({ ada: false, alasan: "tidak-ditemukan" }, false);
    expect(hasil).toEqual({
      binary: { status: "tidak-ditemukan" },
      login: null,
      aksiLogin: "tidak",
    });
  });

  it("binary ada tapi gagal dijalankan", () => {
    const hasil = tampilkanStatusClaudeCli({ ada: false, alasan: "gagal-jalan" }, false);
    expect(hasil.binary).toEqual({ status: "gagal-jalan" });
    expect(hasil.login).toBeNull();
  });

  it("sudah login: versi tampil dan tidak ada tombol Login", () => {
    expect(tampilkanStatusClaudeCli(SUDAH_LOGIN, false)).toEqual({
      binary: { status: "ada", versi: "2.1.325" },
      login: { status: "sudah-login" },
      aksiLogin: "tidak",
    });
  });

  it("belum login: tombol Login tampil", () => {
    const hasil = tampilkanStatusClaudeCli(
      { ...SUDAH_LOGIN, login: { status: "belum-login" } },
      false,
    );
    expect(hasil.login).toEqual({ status: "belum-login" });
    expect(hasil.aksiLogin).toBe("mulai");
  });

  it("login kedaluwarsa: tombol Login tampil dan tanggal ikut dibawa", () => {
    const hasil = tampilkanStatusClaudeCli(
      {
        ...SUDAH_LOGIN,
        login: { status: "kedaluwarsa", kedaluwarsaPada: "2026-11-01T00:00:00.000Z" },
      },
      false,
    );
    expect(hasil.login).toEqual({
      status: "kedaluwarsa",
      kedaluwarsaPada: "2026-11-01T00:00:00.000Z",
    });
    expect(hasil.aksiLogin).toBe("mulai");
  });

  it("status login tidak diketahui: tidak ada tombol Login", () => {
    const hasil = tampilkanStatusClaudeCli(
      { ...SUDAH_LOGIN, login: { status: "tidak-diketahui" } },
      false,
    );
    expect(hasil.login).toEqual({ status: "tidak-diketahui" });
    expect(hasil.aksiLogin).toBe("tidak");
  });

  it("login sedang berjalan: tombol proses menggantikan tombol Login", () => {
    const hasil = tampilkanStatusClaudeCli(
      { ...SUDAH_LOGIN, login: { status: "belum-login" } },
      true,
    );
    expect(hasil.aksiLogin).toBe("proses");
  });
});
