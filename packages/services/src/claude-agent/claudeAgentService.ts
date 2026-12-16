/**
 * claude-agent-service implementation (Node). Menemukan binary `claude` (override env, lalu PATH)
 * dan mendelegasikan status/login/daftar model ke `claude-cli-service` yang sudah ada, yang
 * diarahkan ke path hasil resolusi itu. Tidak membaca token atau berkas login, tidak memanggil API.
 */
import { resolveClaudeExecutable } from "@zcode/shared/claude-agent/node";
import { toClaudeAgentStatus, type ClaudeAgentStatus } from "@zcode/shared/claude-agent";
import { toClaudeModelList, type ClaudeCliModelList } from "@zcode/shared/claude-cli";
import { createServiceLogger } from "#src/logger/serviceLogger.js";
import type { IClaudeCliService } from "../claude-cli/contract.js";
import { createClaudeCliService } from "../claude-cli/node.js";
import type { ClaudeCliLoginStart, IClaudeAgentService } from "./contract.js";

const logger = createServiceLogger("claude-agent-service");

export interface ClaudeAgentServiceOptions {
  /** Pencari binary; default membaca `process.env` saat dipanggil (tes menyuntikkan tiruan). */
  resolveExecutable?: () => Promise<string | null>;
  /** Pembuat layanan `claude` untuk satu path; default `createClaudeCliService`. */
  createCliService?: (command: string) => IClaudeCliService;
}

export function createClaudeAgentService(
  options: ClaudeAgentServiceOptions = {},
): IClaudeAgentService {
  const resolveExecutable = options.resolveExecutable ?? (() => resolveClaudeExecutable());
  const createCliService =
    options.createCliService ?? ((command: string) => createClaudeCliService({ command }));
  // Satu instance per path binary: cache daftar model, satu proses login, dan single-flight
  // ikut terbawa. Path berubah (mis. user memasang ulang / mengubah env) = instance baru.
  let inner: { path: string; service: IClaudeCliService } | null = null;
  let lastState: string | null = null;

  const current = async (): Promise<IClaudeCliService | null> => {
    const path = await resolveExecutable();
    if (!path) return null;
    if (inner?.path !== path) {
      // Login yang masih jalan di binary lama dihentikan supaya tidak jadi proses yatim.
      void inner?.service.cancelLogin();
      inner = { path, service: createCliService(path) };
    }
    return inner.service;
  };

  const getStatus = async (): Promise<ClaudeAgentStatus> => {
    let status: ClaudeAgentStatus;
    try {
      const service = await current();
      status = toClaudeAgentStatus(
        service ? await service.getStatus() : { installed: false, reason: "not-found" },
      );
    } catch (cause) {
      // Defensif: kontrak "tidak pernah melempar"; kegagalan tak terduga dilaporkan sebagai failed.
      logger.warn(undefined, "claude agent status check threw", { error: String(cause) });
      status = toClaudeAgentStatus({ installed: false, reason: "failed" });
    }
    // Dicatat saat berubah saja (bukan tiap panggilan); tanpa data akun.
    if (status.state !== lastState) {
      lastState = status.state;
      logger.info(undefined, "claude agent status changed", { state: status.state });
    }
    return status;
  };

  const login = async (): Promise<ClaudeCliLoginStart> => {
    const service = await current();
    if (!service) return { started: false };
    return service.login();
  };

  const cancelLogin = async (): Promise<void> => {
    await inner?.service.cancelLogin();
  };

  const getModels = async (refresh = false): Promise<ClaudeCliModelList> => {
    const service = await current();
    return service ? service.getModels(refresh) : toClaudeModelList(null);
  };

  return { getStatus, login, cancelLogin, getModels };
}
