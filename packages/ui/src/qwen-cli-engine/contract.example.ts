/**
 * Contoh pemakaian qwen-cli-engine: satu grup "Qwen CLI" dari daftar model yang dilaporkan
 * `qwen-cli-service` (bentuk nyata probe Q0: modelId `<base>(<authType>)`).
 */
import { buildQwenModelSelectGroups } from "./qwenComposerOptions.js";

export function exampleQwenGroups() {
  return buildQwenModelSelectGroups(
    {
      source: "qwen",
      models: [
        {
          value: "qwen4-max(qwen-subscription)",
          label: "Qwen4-Max",
          baseModelId: "qwen4-max",
          authType: "qwen-subscription",
        },
        {
          value: "qwen3.8-flash(qwen-subscription)",
          label: "Qwen3.8-Flash",
          baseModelId: "qwen3.8-flash",
          authType: "qwen-subscription",
        },
      ],
      effortLevels: ["none", "low", "medium", "high"],
    },
    "Qwen CLI",
  );
}
