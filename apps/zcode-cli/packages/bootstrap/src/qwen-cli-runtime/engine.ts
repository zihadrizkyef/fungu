/**
 * Qwen as an external engine (see ../external-engine/contract.ts, docs/fungu/qwen-cli.md).
 * Seluruh mekanik (sesi, controller, izin, stream) hidup generik di `../acp-engine/`; objek ini
 * hanya menyuntik `qwenDescriptor` ke controller generik dan mengeksposnya di balik interface
 * `ExternalEngine`. Didaftarkan oleh composition root (`app/create-app.ts`).
 */
import { QWEN_CLI_PROVIDER_ID } from "@zcode/shared/qwen-cli";
import { createAcpController } from "../acp-engine/index.js";
import type { ExternalEngine } from "../external-engine/index.js";
import {
  resolveQwenInteraction,
  stopQwenTurn,
  syncQwenLivePermissionMode,
} from "./interactionBridge.js";
import { QWEN_AGENT_NAME, qwenDescriptor } from "./qwenDescriptor.js";

export const qwenExternalEngine: ExternalEngine = {
  providerId: QWEN_CLI_PROVIDER_ID,
  agentName: QWEN_AGENT_NAME,
  agentLabel: "Qwen",
  // Lampiran gambar dikirim inline sebagai blok image ACP (`promptCapabilities.image: true`, Q0).
  inlineArtifactAttachments: true,
  // Judul tidak dibuat ulang oleh Fungu: bila `session_info_update` tiba, controller
  // meneruskannya sekali ke `deps.persistGeneratedTitle`; bila tidak pernah tiba (Q0 tidak
  // mengamatinya), judul fallback dari prompt pertama (titleSource `first_input`) tetap milik core.
  createController: (deps) => createAcpController(qwenDescriptor, deps),
  resolveInteraction: resolveQwenInteraction,
  stopTurn: stopQwenTurn,
  syncLivePermissionMode: syncQwenLivePermissionMode,
};
