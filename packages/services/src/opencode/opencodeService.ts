/**
 * opencode-service implementation (Node). Runs only `opencode --version` and one short-lived
 * `opencode acp` session to read the model list (docs/fungu/opencode-subscription.md). Never reads
 * credentials or auth files, never installs opencode.
 */
import {
  fetchOpencodeFreeModels,
  readOpencodeStatus,
  resolveOpencodeCommand,
} from "@zcode/shared/opencode/node";
import {
  toOpencodeModelList,
  type OpencodeModelList,
  type OpencodeStatus,
} from "@zcode/shared/opencode";
import { createServiceLogger } from "#src/logger/serviceLogger.js";
import type { IOpencodeService } from "./contract.js";

const logger = createServiceLogger("opencode-service");

export function createOpencodeService(options: { env?: NodeJS.ProcessEnv } = {}): IOpencodeService {
  const env = options.env ?? process.env;
  let lastVersion: string | null = null;
  let cached: { version: string | null; list: OpencodeModelList } | null = null;
  let pending: Promise<OpencodeModelList> | null = null;

  const getStatus = async (): Promise<OpencodeStatus> => {
    const status = await readOpencodeStatus(env);
    if (status.installed) lastVersion = status.version;
    return status;
  };

  const getModels = (refresh = false): Promise<OpencodeModelList> => {
    if (!refresh && cached && cached.version === lastVersion) return Promise.resolve(cached.list);
    if (!pending) {
      pending = (async () => {
        // Versi binary adalah kunci cache; pastikan diketahui dulu agar entri cache tidak
        // tersimpan dengan versi `null` lalu langsung dianggap basi pada panggilan berikutnya.
        if (lastVersion === null) await getStatus();
        const version = lastVersion;
        const command = await resolveOpencodeCommand(env);
        if (!command) return toOpencodeModelList(null);
        const list = toOpencodeModelList(await fetchOpencodeFreeModels(env, command));
        // Only a real opencode answer is cached; a failure is retried the next time.
        cached = list.source === "opencode" ? { version, list } : null;
        logger.info(undefined, "opencode model list loaded", {
          source: list.source,
          count: list.models.length,
        });
        return list;
      })().finally(() => {
        pending = null;
      });
    }
    return pending;
  };

  return { getStatus, getModels };
}
