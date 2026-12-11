/**
 * Public contract of qwen-cli-service (docs/fungu/qwen-cli.md): status of the user's own
 * `qwen` binary and its model list for the composer. Registered only on the desktop local
 * Host. Never reads Qwen credentials (`~/.qwen/*`), never installs anything, never runs login.
 */
import { ServiceChannels } from "@zcode/shared";
import type { QwenModelList, QwenStatus } from "@zcode/shared/qwen-cli";
import { createServiceDescriptor } from "#src/descriptors.js";

export type { QwenModelList, QwenStatus } from "@zcode/shared/qwen-cli";

export interface IQwenCliService {
  /** Runs `qwen --version` (after resolving the real spawn pair). Cheap; no session opened. */
  getStatus(): Promise<QwenStatus>;
  /**
   * Models of the user's Qwen account, from `models.availableModels` of one short-lived
   * `qwen --acp` session in a scratch directory, cached per binary version. `source` is
   * `needs-login` when `session/new` rejects with `-32000` (status, not an error) and
   * `unavailable` when qwen is missing or does not answer within 30 s. `refresh` ignores
   * the cache; only a real answer (`source: "qwen"`) is cached.
   */
  getModels(refresh?: boolean): Promise<QwenModelList>;
}

export const IQwenCliService = createServiceDescriptor<IQwenCliService>(ServiceChannels.QwenCli);
