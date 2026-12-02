/**
 * Public contract of opencode-service (docs/fungu/opencode-subscription.md): status of the user's
 * own `opencode` binary and its free-model list for the composer. Registered only on the desktop
 * local Host. Never reads opencode credentials, never installs anything.
 */
import { ServiceChannels } from "@zcode/shared";
import type { OpencodeModelList, OpencodeStatus } from "@zcode/shared/opencode";
import { createServiceDescriptor } from "#src/descriptors.js";

export type { OpencodeModelList, OpencodeStatus } from "@zcode/shared/opencode";

export interface IOpencodeService {
  /** Runs `opencode --version` (after resolving the real executable). Cheap; no session opened. */
  getStatus(): Promise<OpencodeStatus>;
  /**
   * Free models of the user's opencode, from the `configOptions` of one short-lived `opencode acp`
   * session (never `opencode models`), cached per binary version. Empty when opencode is not
   * installed or does not answer within 30 s. `refresh` ignores the cache.
   */
  getModels(refresh?: boolean): Promise<OpencodeModelList>;
}

export const IOpencodeService = createServiceDescriptor<IOpencodeService>(ServiceChannels.Opencode);
