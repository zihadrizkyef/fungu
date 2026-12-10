/**
 * `session/request_permission` dari agen ACP mana pun menjadi interaksi `PermissionRequested`
 * yang sama dan dijawab kartu v4; jawabannya dikirim balik sebagai outcome ACP
 * `{outcome:{outcome:"selected",optionId}}` (atau `cancelled` saat giliran berakhir). Bentuk
 * ini identik antar mesin ACP (tabel beda antar mesin di papan kerja Fungu, Q1).
 *
 * Pemilihan opsi **berdasarkan `kind`** (`allow_once`/`allow_always`/`reject_once`) juga
 * generik: "izinkan selalu" = opsi allow_always pertama yang benar-benar dikirim agen. Literal
 * optionId hanya fallback per engine (bagian port), dan keputusan auto-allow per mode datang
 * dari policy engine — tidak ada cabang provider di modul ini.
 */
import { SessionEventType, createToolCallId } from "@zcode/contracts";
import {
  isAllowAnswer,
  isRememberAnswer,
  planApprovalFeedback,
  type ExternalEngineInteractionAnswer,
} from "../external-engine/index.js";
import { ensureToolStarted, mergeToolInfo, type AcpStreamPort } from "./acpStream.js";
import type { AcpActiveTurn } from "./acpTurn.js";
import type {
  AcpPermissionOption,
  AcpPermissionOptionFallbacks,
  AcpPermissionOptionSelection,
  AcpPolicy,
} from "./descriptor.js";
import { readDiff, readLocations, readRawInput } from "./toolInfo.js";

export interface AcpPermissionPort extends AcpStreamPort {
  /** Current session policy: decides auto-allow vs asking the user. */
  policy(): AcpPolicy;
  /** Per engine: `true` bila policy menjawab request izin kind ini tanpa bertanya. */
  autoAllows(policy: AcpPolicy, kind: string | undefined): boolean;
  /** Per engine: prefiks id interaksi di jembatan v4. */
  interactionPrefix: string;
  /** Per engine: literal optionId fallback bila `kind` tidak tersedia. */
  optionFallbacks: AcpPermissionOptionFallbacks;
  /** Per engine (opsional): penyempurnaan pilihan opsi dari opsi nyata (hook descriptor). */
  selectPermissionOption?(selection: AcpPermissionOptionSelection): string | undefined;
  /** Per engine: daftarkan penjawab kartu izin di jembatan v4; mengembalikan release. */
  registerInteraction(
    interactionId: string,
    responder: (answer: ExternalEngineInteractionAnswer) => void,
  ): () => void;
  /** Cancel handles for interactions still awaiting an answer; turn end invokes each. */
  readonly pendingInteractions: Set<() => void>;
  /** Pending approvals that can be answered automatically when the mode becomes full access. */
  readonly pendingApprovals: Map<string, () => void>;
}

/** ACP response to `session/request_permission`. */
export type AcpPermissionOutcome =
  | { outcome: { outcome: "selected"; optionId: string } }
  | { outcome: { outcome: "cancelled" } };

const CANCELLED: AcpPermissionOutcome = { outcome: { outcome: "cancelled" } };

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

function selected(optionId: string): AcpPermissionOutcome {
  return { outcome: { outcome: "selected", optionId } };
}

export function handleAcpPermissionRequest(
  port: AcpPermissionPort,
  getTurn: () => AcpActiveTurn | null,
  params: unknown,
): Promise<AcpPermissionOutcome> {
  const request = asRecord(params);
  const toolCall = asRecord(request.toolCall);
  const turn = getTurn();
  const callId = typeof toolCall.toolCallId === "string" ? toolCall.toolCallId : "";
  if (!turn || callId === "") return Promise.resolve(CANCELLED);

  // Hanya opsi dengan optionId string yang dianggap "benar-benar dikirim" (fakta Q0: optionId
  // yang tidak ditawarkan membuat agen melempar galat, jadi jawaban tak pernah mengarang id).
  const offered: AcpPermissionOption[] = (
    Array.isArray(request.options) ? request.options : []
  ).flatMap((raw) => {
    const option = asRecord(raw);
    return typeof option.optionId === "string" && option.optionId !== ""
      ? [
          {
            optionId: option.optionId,
            ...(typeof option.kind === "string" ? { kind: option.kind } : {}),
          },
        ]
      : [];
  });
  const { allowOnce, allowAlways, rejectOnce } = port.optionFallbacks;

  // The permission message carries the richest view (diff, final input): merge it, then make
  // sure the tool row exists before the dialog refers to it.
  const { key, record } = mergeToolInfo(port, turn, callId, {
    ...(typeof toolCall.kind === "string" ? { kind: toolCall.kind } : {}),
    ...(typeof toolCall.title === "string" ? { title: toolCall.title } : {}),
    rawInput: readRawInput(toolCall.rawInput),
    locations: readLocations(toolCall.locations),
    diff: readDiff(toolCall.content),
  });
  ensureToolStarted(port, turn, key, record);

  const optionFor = (kind: string, fallback: string): string => {
    const byKind = offered.find((option) => option.kind === kind)?.optionId ?? fallback;
    const refined = port.selectPermissionOption?.({ kind, byKind, options: offered, toolName: record.tool });
    // Invariant: hasil hook engine hanya dipakai bila id-nya benar-benar ditawarkan agen.
    return refined !== undefined && offered.some((option) => option.optionId === refined)
      ? refined
      : byKind;
  };

  const toolCallId = createToolCallId(key);
  const interactionId = `${port.interactionPrefix}${key}`;
  const kind = typeof toolCall.kind === "string" ? toolCall.kind : record.kind;

  if (port.autoAllows(port.policy(), kind)) {
    port.emit(turn, SessionEventType.PermissionResolved, {
      requestId: interactionId,
      toolCallId,
      decision: "allow",
    });
    return Promise.resolve(selected(optionFor("allow_once", allowOnce)));
  }

  return new Promise<AcpPermissionOutcome>((resolve) => {
    let release = (): void => {};
    const settle = (): void => {
      port.pendingInteractions.delete(cancel);
      port.pendingApprovals.delete(interactionId);
      release();
    };
    const allow = (remember: boolean): void => {
      settle();
      port.emit(turn, SessionEventType.PermissionResolved, {
        requestId: interactionId,
        toolCallId,
        decision: "allow",
      });
      resolve(
        selected(remember ? optionFor("allow_always", allowAlways) : optionFor("allow_once", allowOnce)),
      );
    };
    const deny = (reason: string): void => {
      settle();
      port.emit(turn, SessionEventType.PermissionDenied, {
        toolCallId,
        toolName: record.tool,
        reason,
      });
      resolve(selected(optionFor("reject_once", rejectOnce)));
    };
    // Turn end / stop: the interaction is settled (PermissionDenied) so the projection drops the
    // dialog, and the agent is told the request was cancelled.
    const cancel = (): void => {
      settle();
      port.emit(turn, SessionEventType.PermissionDenied, {
        toolCallId,
        toolName: record.tool,
        reason: "Turn ended before approval",
      });
      resolve(CANCELLED);
    };
    release = port.registerInteraction(interactionId, (answer: ExternalEngineInteractionAnswer) => {
      // Kartu persetujuan plan menjawab accept+content untuk "Approve" DAN untuk masukan teks;
      // hanya nilai `approve` yang berarti setuju — masukan = tolak dengan reason (broker v3).
      const feedback = planApprovalFeedback(record.tool, answer);
      if (feedback !== null) deny(feedback);
      else if (isAllowAnswer(answer)) allow(isRememberAnswer(answer));
      else deny(answer.freeText || "Denied by user");
    });
    port.pendingInteractions.add(cancel);
    // Switching the session to full access while the dialog is open approves it.
    port.pendingApprovals.set(interactionId, () => allow(false));
    port.emit(turn, SessionEventType.PermissionRequested, {
      requestId: interactionId,
      toolCallId,
      toolName: record.tool,
      riskLevel: "medium",
      reason: typeof toolCall.title === "string" && toolCall.title !== "" ? toolCall.title : record.tool,
      input: record.input,
    });
  });
}
