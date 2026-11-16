import { describe, expect, it } from "vitest";
import { CLAUDE_CLI_PROVIDER_ID } from "@/lib/modelSelectionGroups.js";
import { createComposerSubmissionConfig } from "./composerSubmissionConfig.js";

describe("createComposerSubmissionConfig (T-209)", () => {
  it("menerima model Claude langganan walau tidak ada di katalog registry", () => {
    const hasil = createComposerSubmissionConfig(
      {
        mode: "build",
        modelSelection: {
          providerId: CLAUDE_CLI_PROVIDER_ID,
          modelId: "claude-haiku-5-5",
        },
      },
      null,
    );
    expect(hasil).toEqual({
      mode: "build",
      planEnabled: false,
      modelSelection: {
        providerId: CLAUDE_CLI_PROVIDER_ID,
        modelId: "claude-haiku-5-5",
      },
    });
  });

  it("menyimpan effort bila model Claude memakainya", () => {
    const hasil = createComposerSubmissionConfig(
      {
        mode: "build",
        modelSelection: {
          providerId: CLAUDE_CLI_PROVIDER_ID,
          modelId: "claude-sonnet-5-5",
          options: { reasoningLevel: "medium" },
        },
      },
      null,
    );
    expect(hasil?.modelSelection.options?.reasoningLevel).toBe("medium");
  });

  it("tetap menolak model biasa tanpa katalog", () => {
    expect(
      createComposerSubmissionConfig(
        { mode: "build", modelSelection: { providerId: "zcode", modelId: "unknown" } },
        null,
      ),
    ).toBeNull();
  });
});
