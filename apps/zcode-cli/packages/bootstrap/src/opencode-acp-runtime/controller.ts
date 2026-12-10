/**
 * Per-session owner of the opencode process. Sejak Q3b seluruh mekanik controller (antrean
 * prompt, send-now/preempt, penutup proses idle, judul sekali per sesi, catch-up lintas engine,
 * simpan/baca id sesi untuk `session/load`) hidup generik di `../acp-engine/acpController.ts`;
 * file ini hanya membungkusnya dengan `opencodeDescriptor` dan mempertahankan nama ekspor lama.
 *
 * `input-facade` calls `admit` for prompts whose model selection uses provider `opencode-acp`;
 * everything else keeps the ZCode runtime path (docs/fungu/opencode-subscription.md §6–§7).
 */
import { createAcpController, type AcpControllerSeams } from "../acp-engine/index.js";
import type { ExternalEngineController, ExternalEngineControllerDeps } from "../external-engine/index.js";
import { OPENCODE_IDLE_PROCESS_TIMEOUT_MS, opencodeDescriptor } from "./opencodeDescriptor.js";

export { OPENCODE_IDLE_PROCESS_TIMEOUT_MS };

/** Test seams; the engine passes none, so production always starts the real `opencode acp`. */
export type OpencodeControllerSeams = AcpControllerSeams;

export function createOpencodeController(
  deps: ExternalEngineControllerDeps,
  seams: OpencodeControllerSeams = {},
): ExternalEngineController {
  return createAcpController(opencodeDescriptor, deps, seams);
}
