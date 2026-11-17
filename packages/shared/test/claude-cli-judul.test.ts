import { describe, expect, it } from "vitest";
import { bersihkanJudulClaude, susunPromptJudulClaude } from "../src/claude-cli/index.js";

describe("susunPromptJudulClaude (T-224)", () => {
  it("memuat pesan user dan jawaban yang dipotong", () => {
    const prompt = susunPromptJudulClaude("  halo dunia  ", "halo juga");
    expect(prompt).toContain("halo dunia");
    expect(prompt).toContain("halo juga");
    expect(prompt).toContain("Balas HANYA dengan judulnya");
  });
});

describe("bersihkanJudulClaude", () => {
  it("mengambil baris pertama dan membuang markdown", () => {
    expect(bersihkanJudulClaude('**"Judul Percakapan."**\npenjelasan')).toBe("Judul Percakapan");
  });

  it("membuang awalan 'Judul:'", () => {
    expect(bersihkanJudulClaude("Judul: Cara pasang CLI")).toBe("Cara pasang CLI");
  });

  it("mengembalikan null untuk balasan kosong", () => {
    expect(bersihkanJudulClaude("  \n  ")).toBeNull();
  });

  it("memotong judul panjang", () => {
    const hasil = bersihkanJudulClaude("x".repeat(100));
    expect(hasil?.length).toBeLessThanOrEqual(60);
  });
});
