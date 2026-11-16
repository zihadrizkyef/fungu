// Pembacaan keluaran `claude --version`, `claude auth status`, dan tautan login (T-206). Murni, tanpa proses.
import { describe, expect, it } from "vitest";
import {
  parseStatusLoginClaude,
  parseVersiClaude,
  tautanLoginClaude,
} from "../src/claude-cli/index.js";

const MASA_DEPAN = "2099-01-01T00:00:00.000Z";
const MASA_LALU = "2020-01-01T00:00:00.000Z";
const SEKARANG = Date.parse("2026-11-16T00:00:00.000Z");

describe("parseVersiClaude", () => {
  it("mengambil nomor versi dari keluaran --version", () => {
    expect(parseVersiClaude("2.1.325 (Claude Code)\n")).toBe("2.1.325");
  });

  it("null bila tidak ada nomor versi", () => {
    expect(parseVersiClaude("")).toBeNull();
    expect(parseVersiClaude("tidak ada versi di sini")).toBeNull();
  });
});

describe("parseStatusLoginClaude", () => {
  it("sudah login dengan masa berlaku yang masih jauh", () => {
    const hasil = parseStatusLoginClaude(
      JSON.stringify({ loggedIn: true, loginExpiresAt: MASA_DEPAN }),
      SEKARANG,
    );
    expect(hasil).toEqual({ status: "sudah-login", kedaluwarsaPada: MASA_DEPAN });
  });

  it("sudah login tapi masa berlakunya sudah lewat = kedaluwarsa", () => {
    const hasil = parseStatusLoginClaude(
      JSON.stringify({ loggedIn: true, loginExpiresAt: MASA_LALU }),
      SEKARANG,
    );
    expect(hasil).toEqual({ status: "kedaluwarsa", kedaluwarsaPada: MASA_LALU });
  });

  it("sudah login tanpa masa berlaku yang bisa dibaca", () => {
    expect(parseStatusLoginClaude(JSON.stringify({ loggedIn: true }), SEKARANG)).toEqual({
      status: "sudah-login",
      kedaluwarsaPada: null,
    });
    expect(
      parseStatusLoginClaude(
        JSON.stringify({ loggedIn: true, loginExpiresAt: "bukan tanggal" }),
        SEKARANG,
      ),
    ).toEqual({ status: "sudah-login", kedaluwarsaPada: null });
  });

  it("loggedIn false = belum login", () => {
    expect(parseStatusLoginClaude(JSON.stringify({ loggedIn: false }), SEKARANG)).toEqual({
      status: "belum-login",
    });
  });

  it("keluaran rusak, bukan objek, atau tanpa loggedIn = tidak diketahui", () => {
    expect(parseStatusLoginClaude("bukan json", SEKARANG)).toEqual({ status: "tidak-diketahui" });
    expect(parseStatusLoginClaude("[]", SEKARANG)).toEqual({ status: "tidak-diketahui" });
    expect(parseStatusLoginClaude("null", SEKARANG)).toEqual({ status: "tidak-diketahui" });
    expect(parseStatusLoginClaude("{}", SEKARANG)).toEqual({ status: "tidak-diketahui" });
  });

  it("hasil hanya membawa status dan waktu kedaluwarsa, tidak ada email atau token", () => {
    const keluaran = JSON.stringify({
      loggedIn: true,
      email: "rahasia@contoh.test",
      orgName: "Contoh Org",
      accessToken: "sk-jangan-dibaca",
      loginExpiresAt: MASA_DEPAN,
    });
    const hasil = parseStatusLoginClaude(keluaran, SEKARANG);
    expect(Object.keys(hasil).sort()).toEqual(["kedaluwarsaPada", "status"]);
    expect(JSON.stringify(hasil)).not.toContain("rahasia@contoh.test");
    expect(JSON.stringify(hasil)).not.toContain("sk-jangan-dibaca");
  });
});

describe("tautanLoginClaude", () => {
  it("mengambil tautan https pertama dari keluaran", () => {
    const keluaran = "Buka tautan ini: https://claude.ai/oauth/authorize?x=1 untuk masuk\n";
    expect(tautanLoginClaude(keluaran)).toBe("https://claude.ai/oauth/authorize?x=1");
  });

  it("null bila tidak ada tautan", () => {
    expect(tautanLoginClaude("Login berhasil")).toBeNull();
    expect(tautanLoginClaude("http://bukan-https.test")).toBeNull();
  });
});
