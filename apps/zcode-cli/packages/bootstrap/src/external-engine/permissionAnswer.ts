/**
 * Reads the v4 permission-dialog answer for engines that answer their own permission requests
 * (opencode). Same option ids the Claude bridge treats as "allow" (claudeChatToolSets.ts).
 */
import type { ExternalEngineInteractionAnswer } from "./contract.js";

const ALLOW_OPTION_IDS: ReadonlySet<string> = new Set([
  "allow",
  "allowOnce",
  "allowAlways",
  "allowSession",
  "fullAccess",
  "allowAndSwitchGuarded",
]);

/** `true` when the user allowed the tool call. */
export function isAllowAnswer(answer: ExternalEngineInteractionAnswer): boolean {
  return (
    answer.action === "accept" ||
    (answer.optionId !== undefined && ALLOW_OPTION_IDS.has(answer.optionId))
  );
}

/** `true` when the user asked to remember the decision for the rest of the session. */
export function isRememberAnswer(answer: ExternalEngineInteractionAnswer): boolean {
  return answer.optionId === "allowAlways" || answer.optionId === "allowSession";
}

/** Nama tool Fungu yang kartu izinnya diproyeksikan v4 sebagai persetujuan plan. */
const EXIT_PLAN_MODE_TOOL_NAME = "ExitPlanMode";
/** Nilai opsi "Approve" pada kartu persetujuan plan (konstan di UI dan broker v3). */
const PLAN_APPROVAL_APPROVE_VALUE = "approve";

/**
 * Baca teks jawaban kartu plan dari `content` (`answers`, atau field kompatibilitas UI
 * `answer_0`/`answer` — bentuk nyata `buildElicitationResponseContent` di packages/ui).
 */
function readPlanApprovalText(content: Record<string, unknown> | undefined): string | null {
  if (!content) return null;
  const answers = content.answers;
  const fromAnswers =
    typeof answers === "object" && answers !== null && !Array.isArray(answers)
      ? Object.values(answers as Record<string, unknown>).find(
          (value): value is string => typeof value === "string" && value.trim() !== "",
        )
      : undefined;
  const raw = fromAnswers ?? content.answer_0 ?? content.answer;
  return typeof raw === "string" && raw.trim() !== "" ? raw.trim() : null;
}

/**
 * Kartu persetujuan plan (`ExitPlanMode` → userInput `plan_approval`) menjawab
 * `{action:"accept", content:{answers:{…}}}` baik untuk "Approve" maupun untuk masukan teks
 * bebas; hanya nilai `approve` yang berarti setuju — teks lain adalah tolak-dengan-masukan
 * (semantik `plan_approval_feedback` di broker v3 `interaction-broker.ts`). Tanpa normalisasi
 * ini, masukan plan akan diperlakukan sebagai persetujuan dan agen langsung keluar plan.
 *
 * Mengembalikan teks masukan bila jawaban accept ternyata feedback (pemanggil harus menolak
 * dengan reason itu); `null` bila approve, bukan kartu plan, atau jawaban memang bukan allow.
 */
export function planApprovalFeedback(
  toolName: string | undefined,
  answer: ExternalEngineInteractionAnswer,
): string | null {
  if (toolName !== EXIT_PLAN_MODE_TOOL_NAME || !isAllowAnswer(answer)) return null;
  const text = readPlanApprovalText(answer.content);
  return text !== null && text !== PLAN_APPROVAL_APPROVE_VALUE ? text : null;
}
