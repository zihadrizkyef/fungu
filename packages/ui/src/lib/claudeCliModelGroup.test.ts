// Grup "Claude (langganan)" di pemilih model composer (T-208). Murni: tanpa render.
import { describe, expect, it } from "vitest";
import type { DaftarModelClaudeView } from "@zcode/shared/claude-cli";
import {
  CLAUDE_CLI_GROUP_KEY,
  buildClaudeCliModelSelectGroup,
  isClaudeCliModelValue,
} from "./modelSelectionGroups.js";
import { decodeCustomModelValue } from "./zcodeCustomModelValue.js";

const view: DaftarModelClaudeView = {
  sumber: "cli",
  models: [
    { nilai: "opus", label: "Opus 5.5", effort: ["low", "max"] },
    { nilai: "claude-haiku-4-5-20251001", label: "Haiku 4.5", effort: [] },
  ],
};

describe("buildClaudeCliModelSelectGroup", () => {
  it("membuat satu grup dengan label dan badge dari caller", () => {
    const grup = buildClaudeCliModelSelectGroup(view, {
      label: "Claude (langganan)",
      badge: "Soon",
    });
    expect(grup.key).toBe(CLAUDE_CLI_GROUP_KEY);
    expect(grup.label).toBe("Claude (langganan)");
    expect(grup.labelBadge).toBe("Soon");
    expect(grup.items.map((item) => item.name)).toEqual(["Opus 5.5", "Haiku 4.5"]);
  });

  it("nilai item dikodekan sebagai penyedia claude-cli dengan nilai --model", () => {
    const grup = buildClaudeCliModelSelectGroup(view, { label: "Claude" });
    expect(grup.labelBadge).toBeUndefined();
    const [opus] = grup.items;
    expect(decodeCustomModelValue(opus!.value)).toEqual({
      providerId: "claude-cli",
      modelName: "opus",
    });
    expect(grup.items.every((item) => isClaudeCliModelValue(item.value))).toBe(true);
  });

  it("daftar kosong menghasilkan grup tanpa item", () => {
    const grup = buildClaudeCliModelSelectGroup({ sumber: "cli", models: [] }, { label: "Claude" });
    expect(grup.items).toEqual([]);
  });

  it("pilihan centang di Pengaturan menyaring model yang tampil di composer (T-228)", () => {
    const grup = buildClaudeCliModelSelectGroup(
      view,
      { label: "Claude" },
      ["claude-haiku-4-5-20251001"],
    );
    expect(grup.items.map((item) => item.name)).toEqual(["Haiku 4.5"]);
  });

  it("tanpa pilihan tersimpan dan pilihan kosong: semua vs tidak ada", () => {
    expect(
      buildClaudeCliModelSelectGroup(view, { label: "Claude" }, null).items.length,
    ).toBe(2);
    expect(buildClaudeCliModelSelectGroup(view, { label: "Claude" }, []).items).toEqual([]);
  });
});

describe("isClaudeCliModelValue", () => {
  it("hanya mengenali nilai penyedia claude-cli", () => {
    expect(isClaudeCliModelValue("opus")).toBe(false);
    expect(isClaudeCliModelValue("registry-provider:glm/glm-5")).toBe(false);
    const grup = buildClaudeCliModelSelectGroup(view, { label: "Claude" });
    expect(isClaudeCliModelValue(grup.items[0]!.value)).toBe(true);
  });
});
