import { describe, expect, it } from "vitest";
import { titleFromInput } from "../src/runtime/helpers/project.js";
import { readableTitleText } from "../src/runtime/helpers/title-text.js";
import { normalizeTitleInput } from "../src/runtime/methods/title-generation-sidecar.js";

const SKILL_LINK = String.raw`[$mulai-sesi](C:\\Users\\zihad\\Documents\\Claude\\SipilOne\\.agents\\skills\\mulai-sesi\\SKILL.md)`;

describe("会话标题中的 skill mention", () => {
  it("skill mention 链接渲染为可读名称而不是路径", () => {
    expect(readableTitleText(SKILL_LINK)).toBe("Mulai Sesi");
  });

  it("保留 skill 后面的用户文本", () => {
    expect(titleFromInput(`${SKILL_LINK} buat halaman login`)).toBe(
      "Mulai Sesi buat halaman login",
    );
  });

  it("单反斜杠路径与已转义路径都按 label 处理", () => {
    expect(
      readableTitleText(String.raw`[$emil-design-eng](C:\Users\zihad\.zcode\skills\emil-design-eng\SKILL.md)`),
    ).toBe("Emil Design Eng");
  });

  it("技能名本身是短语时原样保留", () => {
    expect(titleFromInput("[$New Skill](C:\\skills\\new-skill\\SKILL.md) buat skrip")).toBe(
      "New Skill buat skrip",
    );
  });

  it("file mention 使用文件名，subagent 去掉 sigil", () => {
    expect(readableTitleText("[$fix-bug](C:\\skills\\fix-bug\\SKILL.md) [@reviewer](x)")).toBe(
      "Fix Bug reviewer",
    );
    expect(titleFromInput("[src/index.ts](./src/index.ts) rapikan ekspor")).toBe(
      "src/index.ts rapikan ekspor",
    );
  });

  it("teks biasa tidak berubah", () => {
    expect(titleFromInput("first prompt")).toBe("first prompt");
    expect(normalizeTitleInput("  first   prompt  ")).toBe("first prompt");
  });

  it("seed 标题生成也使用可读名称", () => {
    expect(normalizeTitleInput(`${SKILL_LINK} buat animasi`)).toBe("Mulai Sesi buat animasi");
  });
});
