// Fungu: pemetaan jawaban kartu pertanyaan ke input tool AskUserQuestion
// (docs/fungu/kartu-pertanyaan-claude.md). Helper ini dipakai lapisan bersama external-engine.
import { describe, expect, it } from "vitest";
import {
  applyQuestionAnswersToInput,
  firstQuestionText,
  isAskUserQuestionToolName,
} from "../src/external-engine/questionAnswer.js";

const input = {
  questions: [
    { question: "Warna?", header: "Warna", options: [{ label: "Red" }, { label: "Blue" }] },
    { question: "Ukuran?", header: "Ukuran", options: [{ label: "Small" }, { label: "Large" }] },
  ],
};

describe("isAskUserQuestionToolName", () => {
  it("mengenali nama tool tanpa peduli huruf besar/kecil", () => {
    expect(isAskUserQuestionToolName("AskUserQuestion")).toBe(true);
    expect(isAskUserQuestionToolName("askuserquestion")).toBe(true);
    expect(isAskUserQuestionToolName("Bash")).toBe(false);
    expect(isAskUserQuestionToolName(undefined)).toBe(false);
  });
});

describe("firstQuestionText", () => {
  it("mengambil teks pertanyaan pertama", () => {
    expect(firstQuestionText(input)).toBe("Warna?");
  });

  it("mendukung bentuk single-question", () => {
    expect(
      firstQuestionText({ question: "Halo?", header: "H", options: [{ label: "A" }] }),
    ).toBe("Halo?");
  });

  it("undefined bila tidak ada pertanyaan", () => {
    expect(firstQuestionText({})).toBeUndefined();
  });
});

describe("applyQuestionAnswersToInput", () => {
  it("menggabungkan answers berdasarkan teks pertanyaan", () => {
    expect(
      applyQuestionAnswersToInput(input, {
        answers: { "Warna?": "Blue", "Ukuran?": "Large", "Tidak ada?": "abaikan" },
      }),
    ).toEqual({
      ...input,
      answers: { "Warna?": "Blue", "Ukuran?": "Large" },
    });
  });

  it("jatuh ke field kompatibilitas answer_0 / answer", () => {
    expect(applyQuestionAnswersToInput(input, { answer_0: "Red", answer_1: "Small" })).toEqual({
      ...input,
      answers: { "Warna?": "Red", "Ukuran?": "Small" },
    });
    expect(
      applyQuestionAnswersToInput({ question: "Halo?", options: [{ label: "A" }] }, { answer: "A" }),
    ).toEqual({ question: "Halo?", options: [{ label: "A" }], answers: { "Halo?": "A" } });
  });

  it("menggabungkan jawaban multi-select menjadi satu string", () => {
    expect(
      applyQuestionAnswersToInput(input, { answers: { "Warna?": ["Red", "Blue"] } }),
    ).toEqual({ ...input, answers: { "Warna?": "Red, Blue" } });
  });

  it("content kosong tetap menghasilkan answers kosong (kartu sudah dijawab)", () => {
    expect(applyQuestionAnswersToInput(input, undefined)).toEqual({ ...input, answers: {} });
  });

  it("meneruskan annotations yang valid saja", () => {
    expect(
      applyQuestionAnswersToInput(input, {
        answers: { "Warna?": "Red" },
        annotations: { "Warna?": { notes: "catatan" }, rusak: "bukan objek" },
      }),
    ).toEqual({
      ...input,
      answers: { "Warna?": "Red" },
      annotations: { "Warna?": { notes: "catatan" } },
    });
  });

  it("undefined bila input bukan record", () => {
    expect(applyQuestionAnswersToInput(null, { answers: {} })).toBeUndefined();
    expect(applyQuestionAnswersToInput("bukan input", { answers: {} })).toBeUndefined();
  });
});
