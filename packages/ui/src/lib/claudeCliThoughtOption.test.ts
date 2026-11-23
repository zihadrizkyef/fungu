import { describe, expect, it } from "vitest";
import type { DaftarModelClaudeView } from "@zcode/shared/claude-cli";
import { CLAUDE_CLI_PROVIDER_ID } from "./modelSelectionGroups.js";
import { bangunOpsiEffortClaude } from "./claudeCliThoughtOption.js";

const view: DaftarModelClaudeView = {
  sumber: "cli",
  models: [
    { nilai: "claude-opus-4-6", label: "Opus", effort: ["low", "medium", "high"] },
    { nilai: "claude-haiku-5-5", label: "Haiku", effort: [] },
  ],
};

describe("bangunOpsiEffortClaude (T-214)", () => {
  it("membangun opsi thought dari effort model Claude", () => {
    const hasil = bangunOpsiEffortClaude({
      view,
      providerId: CLAUDE_CLI_PROVIDER_ID,
      modelId: "claude-opus-4-6",
      currentValue: "medium",
    });
    expect(hasil).toMatchObject({
      id: "thought_level",
      type: "select",
      currentValue: "medium",
      options: [
        { value: "low", name: "low" },
        { value: "medium", name: "medium" },
        { value: "high", name: "high" },
      ],
    });
  });

  it("memakai medium saat nilai belum dipilih atau tidak didukung model", () => {
    const hasil = bangunOpsiEffortClaude({
      view,
      providerId: CLAUDE_CLI_PROVIDER_ID,
      modelId: "claude-opus-4-6",
      currentValue: "max",
    });
    expect(hasil?.currentValue).toBe("medium");
    expect(
      bangunOpsiEffortClaude({
        view,
        providerId: CLAUDE_CLI_PROVIDER_ID,
        modelId: "claude-opus-4-6",
      })?.currentValue,
    ).toBe("medium");
  });

  it("tidak membuat opsi untuk model tanpa effort", () => {
    expect(
      bangunOpsiEffortClaude({
        view,
        providerId: CLAUDE_CLI_PROVIDER_ID,
        modelId: "claude-haiku-5-5",
      }),
    ).toBeNull();
  });

  it("tidak membuat opsi untuk provider bukan Claude", () => {
    expect(
      bangunOpsiEffortClaude({ view, providerId: "zcode", modelId: "claude-opus-4-6" }),
    ).toBeNull();
  });
});
