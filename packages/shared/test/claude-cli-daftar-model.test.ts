// Daftar model Claude dari balasan `initialize` (T-208). Fixture = balasan nyata `claude` 2.1.325, akun dan path sudah diganti.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DAFTAR_MODEL_CADANGAN_CLAUDE,
  ID_PERMINTAAN_INISIALISASI,
  LEVEL_EFFORT_CLAUDE,
  barisInisialisasiClaude,
  daftarModelClaudeView,
  uraiBarisDaftarModelClaude,
  uraiDaftarModelClaude,
} from "../src/claude-cli/daftarModel.js";
import { parseLine } from "../src/claude-cli/parser.js";

const here = dirname(fileURLToPath(import.meta.url));
const fixture = readFileSync(
  join(here, "fixtures", "claude-cli", "initialize-2.1.325.ndjson"),
  "utf8",
).trim();

describe("barisInisialisasiClaude", () => {
  it("menulis control_request initialize satu baris NDJSON", () => {
    const baris = barisInisialisasiClaude();
    expect(baris.endsWith("\n")).toBe(true);
    expect(JSON.parse(baris)).toEqual({
      type: "control_request",
      request_id: ID_PERMINTAAN_INISIALISASI,
      request: { subtype: "initialize" },
    });
  });
});

describe("uraiBarisDaftarModelClaude (fixture 2.1.325)", () => {
  const models = uraiBarisDaftarModelClaude(fixture);

  it("membaca 13 model dari 14 entri balasan (entri default dibuang)", () => {
    expect(models).toHaveLength(13);
    expect(models?.some((m) => m.nilai === "default")).toBe(false);
  });

  it("nilai --model, nama tampil, dan effort ikut dari CLI", () => {
    expect(models?.[0]).toEqual({
      nilai: "opus",
      label: "Opus 5.5",
      effort: ["low", "medium", "high", "xhigh", "max"],
    });
    expect(models?.find((m) => m.nilai === "claude-opus-4-6")?.effort).toEqual([
      "low",
      "medium",
      "high",
      "max",
    ]);
  });

  it("model tanpa supportsEffort mendapat effort kosong", () => {
    expect(models?.find((m) => m.nilai === "claude-haiku-4-5-20251001")).toEqual({
      nilai: "claude-haiku-4-5-20251001",
      label: "Haiku 4.5",
      effort: [],
    });
  });

  it("baris yang sama tetap lolos parser stream-json sebagai kind other", () => {
    const parsed = parseLine(fixture);
    expect(parsed).toMatchObject({ ok: true, event: { kind: "other" } });
  });
});

describe("uraiBarisDaftarModelClaude (bukan balasan kita)", () => {
  it("baris hook dan teks biasa menghasilkan null", () => {
    expect(uraiBarisDaftarModelClaude('{"type":"system","subtype":"hook_started"}')).toBeNull();
    expect(uraiBarisDaftarModelClaude("bukan json")).toBeNull();
    expect(uraiBarisDaftarModelClaude("")).toBeNull();
  });

  it("balasan dengan id permintaan lain diabaikan", () => {
    const lain = JSON.parse(fixture);
    lain.response.request_id = "orang-lain";
    expect(uraiDaftarModelClaude(lain)).toBeNull();
  });

  it("daftar kosong atau tanpa models menghasilkan null", () => {
    const kosong = JSON.parse(fixture);
    kosong.response.response.models = [];
    expect(uraiDaftarModelClaude(kosong)).toBeNull();
  });

  it("effort di luar daftar yang dikenal dibuang", () => {
    const aneh = JSON.parse(fixture);
    aneh.response.response.models = [
      {
        value: "opus",
        displayName: "Opus",
        supportsEffort: true,
        supportedEffortLevels: ["low", "ultra", "max"],
      },
    ];
    expect(uraiDaftarModelClaude(aneh)).toEqual([
      { nilai: "opus", label: "Opus", effort: ["low", "max"] },
    ]);
  });
});

describe("daftarModelClaudeView", () => {
  it("memakai daftar CLI bila ada", () => {
    const models = [{ nilai: "opus", label: "Opus 5.5", effort: [...LEVEL_EFFORT_CLAUDE] }];
    expect(daftarModelClaudeView(models)).toEqual({ sumber: "cli", models });
  });

  it("jatuh ke alias cadangan bila CLI tidak menjawab", () => {
    const view = daftarModelClaudeView(null);
    expect(view.sumber).toBe("cadangan");
    expect(view.models.map((m) => m.nilai)).toEqual(["fable", "opus", "sonnet", "haiku"]);
    expect(view.models).toEqual([...DAFTAR_MODEL_CADANGAN_CLAUDE]);
  });

  it("daftar kosong dari CLI juga dianggap tidak menjawab", () => {
    expect(daftarModelClaudeView([]).sumber).toBe("cadangan");
  });
});
