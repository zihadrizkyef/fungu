/**
 * qwen-cli-service implementation (Node). Runs only `qwen --version` and one short-lived
 * `qwen --acp` session to read the model list (docs/fungu/qwen-cli.md). Never reads
 * credentials or auth files (`~/.qwen/*`), never installs qwen, never runs login.
 */
import { fetchQwenModels, readQwenStatus, resolveQwenCommand } from "@zcode/shared/qwen-cli/node";
import type { QwenModelList, QwenStatus } from "@zcode/shared/qwen-cli";
import { createServiceLogger } from "#src/logger/serviceLogger.js";
import type { IQwenCliService } from "./contract.js";

const logger = createServiceLogger("qwen-cli-service");

export function createQwenCliService(options: { env?: NodeJS.ProcessEnv } = {}): IQwenCliService {
  const env = options.env ?? process.env;
  let lastVersion: string | null = null;
  let cached: { version: string | null; list: QwenModelList } | null = null;
  let pending: Promise<QwenModelList> | null = null;

  const getStatus = async (): Promise<QwenStatus> => {
    const status = await readQwenStatus(env);
    if (status.installed) lastVersion = status.version;
    return status;
  };

  const getModels = (refresh = false): Promise<QwenModelList> => {
    if (!refresh && cached && cached.version === lastVersion) return Promise.resolve(cached.list);
    if (!pending) {
      pending = (async () => {
        // Versi binary adalah kunci cache; pastikan diketahui dulu agar entri cache tidak
        // tersimpan dengan versi `null` lalu langsung dianggap basi pada panggilan berikutnya.
        if (lastVersion === null) await getStatus();
        const version = lastVersion;
        const command = await resolveQwenCommand(env);
        if (!command)
          return { source: "unavailable", models: [], effortLevels: [] } satisfies QwenModelList;
        const list = await fetchQwenModels(env, command);
        // Hanya jawaban nyata dari qwen yang di-cache; `needs-login` dan kegagalan dicoba
        // ulang pada panggilan berikutnya (user bisa login `/auth` kapan saja).
        cached = list.source === "qwen" ? { version, list } : null;
        logger.info(undefined, "qwen model list loaded", {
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
