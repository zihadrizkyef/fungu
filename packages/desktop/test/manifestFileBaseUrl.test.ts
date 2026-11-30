import { describe, expect, it } from "vitest";

import { resolveManifestFileBaseUrl } from "../src/main/manifestFileBaseUrl.js";

describe("manifest file base url", () => {
  it("默认从 origin 解析，保持 ZCode 服务端 manifest 语义", () => {
    const base = resolveManifestFileBaseUrl(
      new URL("https://zcode.z.ai/api/v1/releases/electron/manifest?platform=windows-x86_64"),
      false,
    );
    expect(base.href).toBe("https://zcode.z.ai/");
  });

  it("Fungu/GitHub Release: berkas relatif di-resolve ke direktori manifest", () => {
    const base = resolveManifestFileBaseUrl(
      new URL("https://github.com/zihadrizkyef/fungu/releases/latest/download/latest.yml"),
      true,
    );
    expect(base.href).toBe(
      "https://github.com/zihadrizkyef/fungu/releases/latest/download/",
    );
    expect(new URL("Fungu-4.0.1-win-x64.exe", base).href).toBe(
      "https://github.com/zihadrizkyef/fungu/releases/latest/download/Fungu-4.0.1-win-x64.exe",
    );
  });
});
