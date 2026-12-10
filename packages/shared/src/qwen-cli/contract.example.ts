/**
 * Contoh pemakaian qwen-cli: baca daftar model dari hasil `session/new` ACP, encode nilai model
 * composer, dan terjemahkan mode sesi Fungu ke approval mode Qwen.
 */
import { encodeQwenModelValue, qwenPolicyFromSessionMode, selectQwenModels } from "./index.js";

export function exampleQwenComposerOptions(
  sessionNewResult: unknown,
  sessionMode: string | null,
): { models: { label: string; value: string }[]; qwenMode: string } {
  return {
    models: selectQwenModels(sessionNewResult).map((model) => ({
      label: model.label,
      value: encodeQwenModelValue(model.value),
    })),
    qwenMode: qwenPolicyFromSessionMode(sessionMode).agentMode,
  };
}
