/**
 * `AskUserQuestion` bridging for external engines.
 *
 * Tool ini bukan izin alat: CLI menunggu jawaban terstruktur dan meneruskannya sebagai
 * `updatedInput` (docs/fungu/kartu-pertanyaan-claude.md). UI v4 mengirim jawaban lewat
 * `resolveInteraction` `content` (lihat `buildElicitationResponseContent` di packages/ui).
 *
 * Helper ini diletakkan di lapisan bersama `external-engine/` supaya mesin luar lain memakai
 * pemetaan yang sama tanpa cabang per provider.
 */

export const ASK_USER_QUESTION_TOOL_NAME = "AskUserQuestion";

/** `true` untuk nama tool pertanyaan (perbandingan case-insensitive). */
export function isAskUserQuestionToolName(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === ASK_USER_QUESTION_TOOL_NAME.toLowerCase();
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readQuestionTexts(input: unknown): string[] {
  if (!isPlainRecord(input)) return [];
  const raw = Array.isArray(input.questions)
    ? input.questions
    : typeof input.question === "string" && Array.isArray(input.options)
      ? [input]
      : [];
  return raw.flatMap((question) => {
    if (!isPlainRecord(question)) return [];
    const text = typeof question.question === "string" ? question.question.trim() : "";
    return text.length > 0 ? [text] : [];
  });
}

/** Teks pertanyaan pertama, dipakai sebagai ringkasan/`reason` interaksi. */
export function firstQuestionText(input: unknown): string | undefined {
  return readQuestionTexts(input)[0];
}

function normalizeAnswerValue(value: unknown): string | undefined {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    const joined = value
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter((item) => item.length > 0)
      .join(", ");
    return joined.length > 0 ? joined : undefined;
  }
  return undefined;
}

/**
 * Gabungkan jawaban kartu (`content.answers` atau field kompatibilitas `answer_<i>` /
 * `answer`) ke input tool. Hanya `answers`/`annotations` yang dikirim balik; field
 * kompatibilitas UI dibuang karena schema `AskUserQuestion` ketat.
 *
 * Mengembalikan `undefined` bila input bukan record (pemanggil memakai input asli).
 * `content` kosong tetap menghasilkan `answers: {}`: user memang menekan kirim tanpa memilih,
 * dan CLI perlu tahu kartunya sudah dijawab.
 */
export function applyQuestionAnswersToInput(
  input: unknown,
  content: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!isPlainRecord(input)) return undefined;

  const questionTexts = readQuestionTexts(input);
  const rawAnswers = isPlainRecord(content?.answers) ? content.answers : {};
  const answers: Record<string, string> = {};
  questionTexts.forEach((questionText, index) => {
    const raw =
      rawAnswers[questionText] ??
      content?.[`answer_${index}`] ??
      (questionTexts.length === 1 ? content?.answer : undefined);
    const answer = normalizeAnswerValue(raw);
    if (answer !== undefined) answers[questionText] = answer;
  });

  const annotations = isPlainRecord(content?.annotations)
    ? Object.fromEntries(
        Object.entries(content.annotations).filter(([, value]) => isPlainRecord(value)),
      )
    : undefined;

  return {
    ...input,
    answers,
    ...(annotations && Object.keys(annotations).length > 0 ? { annotations } : {}),
  };
}
