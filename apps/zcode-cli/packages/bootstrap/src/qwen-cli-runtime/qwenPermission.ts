/**
 * Bagian khusus Qwen dari penanganan izin ACP (docs/fungu/qwen-cli.md §Izin; tabel jawaban Q9
 * di docs/fungu/qwen-cli-tasks.md). Logika generik — pilih opsi by kind, jawaban
 * `{outcome:{outcome:"selected",optionId}}`, kartu izin v4, auto-allow per policy — hidup di
 * `../acp-engine/acpPermission.ts`; fallback optionId literal = `QWEN_PERMISSION_OPTION_FALLBACKS`
 * (shared/qwen-cli policy), hanya dipakai bila satu request tidak membawa `kind` yang dikenali.
 *
 * Bentuk options nyata (probe Q0 + qwen-code v0.29.8 `permissionUtils.ts`):
 * - exec/mcp/info (mode `default`) mengirim persis 4: `proceed_always_project`,
 *   `proceed_always_user` (allow_always), `proceed_once` (allow_once), `cancel` (reject_once);
 * - edit: `proceed_always` (allow_always), `proceed_once` (allow_once), `cancel` (reject_once);
 * - keluar plan: `restore_previous` (allow_once!), `proceed_always` (allow_always),
 *   `proceed_once` (allow_once), `cancel` (reject_once).
 *
 * Tabel jawaban Q9 terpenuhi oleh pilih-by-kind generik ("izinkan selalu" = opsi allow_always
 * PERTAMA yang benar-benar dikirim: `proceed_always_project` untuk exec/mcp, `proceed_always`
 * untuk edit/keluar-plan; "tolak" = `cancel`), dengan satu penyempurnaan di sini untuk
 * allow_once — lihat invariant `qwenSelectPermissionOption`.
 */
import { QWEN_PERMISSION_OPTION_IDS } from "@zcode/shared/qwen-cli";
import type { AcpPermissionOptionSelection, AcpQuestionAnswerContext } from "../acp-engine/index.js";
import { applyQuestionAnswersToInput } from "../external-engine/index.js";

/**
 * Penyempurnaan pilihan opsi allow_once Qwen.
 *
 * Invariant: mode sesi Fungu dimiliki Fungu dan disetel eksplisit sebelum tiap prompt
 * (`set_config_option` `configId:"mode"`) — engine tidak pernah diberi wewenang atas mode.
 * Karena itu opsi keluar-plan `restore_previous` ("kembalikan mode sebelum plan") tidak boleh
 * pernah dipilih, padahal pilih-by-kind generik akan mengambilnya: ia opsi allow_once PERTAMA
 * di request keluar-plan. Papan Q9 menetapkan "keluar plan, setujui → `proceed_once` (edit
 * tetap minta izin)", jadi allow_once dimenangkan ke `proceed_once` bila ditawarkan; bila
 * tidak ditawarkan, opsi allow_once pertama yang bukan `restore_previous`. Hasilnya tetap
 * divalidasi lapisan generik terhadap opsi nyata — optionId yang tidak ditawarkan Qwen
 * membuat agen melempar galat (fakta Q0), jadi tidak pernah dikarang.
 */
export function qwenSelectPermissionOption(
  selection: AcpPermissionOptionSelection,
): string | undefined {
  if (selection.kind !== "allow_once") return undefined;
  if (selection.options.some((option) => option.optionId === QWEN_PERMISSION_OPTION_IDS.allowOnce)) {
    return QWEN_PERMISSION_OPTION_IDS.allowOnce;
  }
  return selection.options.find(
    (option) =>
      option.kind === "allow_once" &&
      option.optionId !== QWEN_PERMISSION_OPTION_IDS.restorePrevious,
  )?.optionId;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

/**
 * Field tambahan respons `session/request_permission` untuk kartu pertanyaan Qwen
 * (docs/fungu/qwen-cli.md §Izin, hook `questionAnswerExtras`).
 *
 * Qwen membaca jawaban dari **top-level `answers` berkunci indeks pertanyaan** (`"0"`, `"1"`,
 * …; `parseAnswerQuestionIndex` di qwen-code `askUserQuestion` tool) — beda dari Claude yang
 * berkunci teks pertanyaan. Kartu v4 mengirim `content.answers` berkunci teks (+ field
 * kompatibilitas `answer_<i>`/`answer`), jadi jawaban dinormalkan dulu lewat helper bersama
 * `applyQuestionAnswersToInput` lalu di-kunci ulang ke indeks.
 *
 * Invariant: `answers` selalu dikirim saat user menerima kartu, termasuk kosong — Qwen
 * membedakan "dijawab tanpa pilihan" (lanjut dengan penilaian terbaik) dari "ditolak"
 * (`cancel` → "User declined to answer the questions.").
 */
export function qwenQuestionAnswerExtras(
  context: AcpQuestionAnswerContext,
): Record<string, unknown> {
  const merged = applyQuestionAnswersToInput(context.input, context.answer.content);
  const textAnswers = asRecord(merged?.answers);
  const rawQuestions = Array.isArray(context.input.questions) ? context.input.questions : [];
  const answers: Record<string, string> = {};
  rawQuestions.forEach((question, index) => {
    const text = asRecord(question).question;
    if (typeof text !== "string") return;
    const value = textAnswers[text.trim()];
    if (typeof value === "string" && value !== "") answers[String(index)] = value;
  });
  return { answers };
}
