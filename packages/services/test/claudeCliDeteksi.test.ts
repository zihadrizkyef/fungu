// Deteksi binary `claude` (T-206). Perintah dipalsukan lewat `jalan`; binary asli tidak dijalankan.
import { describe, expect, it } from "vitest";
import { deteksiClaudeCli, type FungsiJalan, type HasilJalan } from "../src/claude-cli/index.js";

const SEKARANG = Date.parse("2026-11-16T00:00:00.000Z");
const ok = (stdout: string): HasilJalan => ({ stdout, tidakAda: false, gagal: false });
const tidakAda: HasilJalan = { stdout: "", tidakAda: true, gagal: true };
const galat = (stdout = ""): HasilJalan => ({ stdout, tidakAda: false, gagal: true });

/** Palsu untuk `claude` dan `where`/`which`: jawab per argumen pertama. */
function palsu(balasan: {
  versi?: HasilJalan;
  lokasi?: HasilJalan;
  status?: HasilJalan;
}): FungsiJalan {
  return async (_perintah, args) => {
    if (args[0] === "--version") return balasan.versi ?? tidakAda;
    if (args[0] === "auth") return balasan.status ?? tidakAda;
    return balasan.lokasi ?? galat();
  };
}

describe("deteksiClaudeCli", () => {
  it("binary tidak ada di PATH = tidak-ditemukan", async () => {
    const hasil = await deteksiClaudeCli({ jalan: palsu({}) });
    expect(hasil).toEqual({ ada: false, alasan: "tidak-ditemukan" });
  });

  it("binary ada tapi --version galat = gagal-jalan", async () => {
    const hasil = await deteksiClaudeCli({ jalan: palsu({ versi: galat("") }) });
    expect(hasil).toEqual({ ada: false, alasan: "gagal-jalan" });
  });

  it("binary ada, versi dan status login terbaca", async () => {
    const hasil = await deteksiClaudeCli({
      sekarang: SEKARANG,
      jalan: palsu({
        versi: ok("2.1.325 (Claude Code)\n"),
        lokasi: ok("C:\\Users\\contoh\\.local\\bin\\claude.exe\r\n"),
        status: ok(
          JSON.stringify({
            loggedIn: true,
            loginExpiresAt: "2099-01-01T00:00:00.000Z",
            email: "a@b.test",
          }),
        ),
      }),
    });
    expect(hasil).toEqual({
      ada: true,
      lokasi: "C:\\Users\\contoh\\.local\\bin\\claude.exe",
      versi: "2.1.325",
      login: { status: "sudah-login", kedaluwarsaPada: "2099-01-01T00:00:00.000Z" },
    });
    expect(JSON.stringify(hasil)).not.toContain("a@b.test");
  });

  it("lokasi tidak ketemu (where galat) tetap ada, lokasi null", async () => {
    const hasil = await deteksiClaudeCli({
      sekarang: SEKARANG,
      jalan: palsu({ versi: ok("2.1.325"), lokasi: galat(), status: ok('{"loggedIn":false}') }),
    });
    expect(hasil).toEqual({
      ada: true,
      lokasi: null,
      versi: "2.1.325",
      login: { status: "belum-login" },
    });
  });

  it("auth status keluar dengan galat tapi menulis JSON = tetap dibaca", async () => {
    const hasil = await deteksiClaudeCli({
      sekarang: SEKARANG,
      jalan: palsu({
        versi: ok("2.1.325"),
        lokasi: ok("/usr/bin/claude\n"),
        status: galat('{"loggedIn":false}'),
      }),
    });
    expect(hasil.ada && hasil.login).toEqual({ status: "belum-login" });
  });

  it("auth status tidak bisa dijalankan = tidak-diketahui", async () => {
    const hasil = await deteksiClaudeCli({
      jalan: palsu({ versi: ok("2.1.325"), lokasi: ok("/usr/bin/claude\n") }),
    });
    expect(hasil.ada && hasil.login).toEqual({ status: "tidak-diketahui" });
  });

  it("masa login sudah lewat = kedaluwarsa", async () => {
    const hasil = await deteksiClaudeCli({
      sekarang: SEKARANG,
      jalan: palsu({
        versi: ok("2.1.325"),
        lokasi: ok("/usr/bin/claude\n"),
        status: ok(JSON.stringify({ loggedIn: true, loginExpiresAt: "2020-01-01T00:00:00.000Z" })),
      }),
    });
    expect(hasil.ada && hasil.login.status).toBe("kedaluwarsa");
  });
});
