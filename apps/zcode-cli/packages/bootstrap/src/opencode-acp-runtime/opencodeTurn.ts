/**
 * Turn-shape types of the opencode runtime: alias ke bentuk generik ACP di `../acp-engine/`
 * (bentuknya identik, pemanggil dan tes lama tidak berubah) + nama agen opencode.
 */
import type { AcpActiveTurn, AcpToolRecord } from "../acp-engine/index.js";

/**
 * Agent name stored on the messages this engine writes (catch-up and labels read it).
 * Dipindah dari `opencodeSession.ts` agar tracker subagent tidak mengimpor sesi (hindari siklus);
 * `opencodeSession.ts` mengekspor ulang nama ini untuk pemanggil lama.
 */
export const OPENCODE_AGENT_NAME = "opencode-acp";

/** One tracked opencode turn: bentuk giliran generik ACP (acp-engine/acpTurn.ts). */
export type OpencodeActiveTurn = AcpActiveTurn;

/** A tool call as opencode reports it over ACP: record generik ACP (acp-engine/acpTurn.ts). */
export type OpencodeToolRecord = AcpToolRecord;
