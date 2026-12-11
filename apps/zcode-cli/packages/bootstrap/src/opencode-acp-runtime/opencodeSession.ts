/**
 * opencode chat runtime (docs/fungu/opencode-subscription.md): satu proses `opencode acp`
 * panjang per sesi Fungu, mulai lazy di prompt pertama. Sejak Q3b seluruh mekaniknya (spawn,
 * `initialize`, `session/new`/`load`, replay, prompt, streaming, izin, `TurnComplete`, catch-up
 * resume) hidup di sesi generik `../acp-engine/acpSession.ts`; file ini hanya fasad bernama
 * opencode yang menyuntik `opencodeDescriptor` dan mempertahankan nama opsi lama
 * (`onOpencodeSessionId`) untuk pemanggil dan tes yang sudah ada.
 *
 * It never reads opencode's auth files and never installs anything. The held-prompt queue,
 * send-now and discard live in the controller (controller.ts); this session runs one turn at a
 * time and rejects a second `admitPrompt` while busy.
 */
import {
  AcpEngineSession,
  type AcpAdmitOptions,
  type AcpSessionOptions,
} from "../acp-engine/index.js";
import { opencodeDescriptor } from "./opencodeDescriptor.js";
import { OPENCODE_AGENT_NAME } from "./opencodeTurn.js";

/** Agent name stored on the messages this engine writes (catch-up and labels read it). */
export { OPENCODE_AGENT_NAME };

export interface OpencodeSessionOptions extends Omit<AcpSessionOptions, "onEngineSessionId"> {
  /**
   * Called when a new opencode session id exists, so it can be stored for `session/load` (T10).
   */
  onOpencodeSessionId?: (opencodeSessionId: string) => void;
}

export type OpencodeAdmitOptions = AcpAdmitOptions;

export class OpencodeAcpSession extends AcpEngineSession {
  constructor(options: OpencodeSessionOptions) {
    const { onOpencodeSessionId, ...rest } = options;
    super(opencodeDescriptor, {
      ...rest,
      ...(onOpencodeSessionId ? { onEngineSessionId: onOpencodeSessionId } : {}),
    });
  }
}
