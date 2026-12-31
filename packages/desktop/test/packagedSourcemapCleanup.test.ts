import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { createPackageWithOptions, extractAll, getRawHeader } from "@electron/asar";
import { describe, expect, it } from "vitest";
import {
  cleanupPackagedSourcemaps,
  removeSourceMapFilesInDirectory,
  stripSourceMappingUrlComments,
  stripSourceMappingUrlCommentsInDirectory,
} from "../scripts/packaged-sourcemap-cleanup.mjs";

describe("packaged sourcemap cleanup", () => {
  it("应删除 JS/CSS 里的 sourceMappingURL 注释但保留普通内容", () => {
    expect(
      stripSourceMappingUrlComments(
        [
          "const answer = 42;",
          "//# sourceMappingURL=index.js.map",
          "body{color:red}",
          "/*# sourceMappingURL=index.css.map */",
        ].join("\n"),
      ),
    ).toBe(["const answer = 42;", "body{color:red}"].join("\n"));
  });

  it("应递归清理发布资源目录里的 sourcemap 文件和路径注释", () => {
    const rootDir = mkdtempSync(resolve(tmpdir(), "zcode-sourcemap-cleanup-test-"));
    try {
      const nestedDir = resolve(rootDir, "nested");
      mkdirSync(nestedDir, { recursive: true });
      const jsFile = resolve(nestedDir, "index.js");
      const cssFile = resolve(rootDir, "style.css");
      const mapFile = resolve(nestedDir, "index.js.map");
      const jsonFile = resolve(rootDir, "package.json");

      writeFileSync(jsFile, "console.log('ok');\n//# sourceMappingURL=index.js.map\n");
      writeFileSync(cssFile, ".x{color:red}\n/*# sourceMappingURL=style.css.map */");
      writeFileSync(mapFile, "{}");
      writeFileSync(jsonFile, '{"sourceMappingURL":"keep"}');

      expect(stripSourceMappingUrlCommentsInDirectory(rootDir)).toEqual({
        filesChanged: 2,
        referencesRemoved: 2,
      });
      expect(removeSourceMapFilesInDirectory(rootDir)).toEqual({ filesRemoved: 1 });

      expect(readFileSync(jsFile, "utf8")).toBe("console.log('ok');\n");
      expect(readFileSync(cssFile, "utf8")).toBe(".x{color:red}");
      expect(readFileSync(jsonFile, "utf8")).toBe('{"sourceMappingURL":"keep"}');
      expect(existsSync(mapFile)).toBe(false);
    } finally {
      rmSync(rootDir, { force: true, recursive: true });
    }
  });
});

type AsarEntry = {
  files?: Record<string, AsarEntry>;
  unpacked?: boolean;
  integrity?: { hash: string; blockSize: number; blocks: string[] };
};

const sha256 = (content: Buffer) => createHash("sha256").update(content).digest("hex");

async function withAsar(
  files: Record<string, string | Buffer>,
  run: (context: {
    rootDir: string;
    appAsarPath: string;
    cleanup: () => Promise<{ logs: string[]; repacks: number }>;
  }) => Promise<void>,
) {
  const rootDir = mkdtempSync(resolve(tmpdir(), "zcode-sourcemap-asar-test-"));
  try {
    const sourceDir = resolve(rootDir, "source");
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(resolve(sourceDir, path)), { recursive: true });
      writeFileSync(resolve(sourceDir, path), content);
    }
    const resourcesDir = resolve(rootDir, "resources");
    const appAsarPath = resolve(resourcesDir, "app.asar");
    mkdirSync(resourcesDir);
    await createPackageWithOptions(sourceDir, appAsarPath, { unpack: "unpacked-*" });

    await run({
      rootDir,
      appAsarPath,
      cleanup: async () => {
        const logs: string[] = [];
        let repacks = 0;
        await cleanupPackagedSourcemaps({
          appAsarPath,
          resourcesDir,
          targetPlatformKey: "win32-x64",
          // fallback hanya perlu dibuktikan terpicu; extract dan repack diganti stub.
          runAsarCommand: ([, , stagingDir]: string[]) => extractAll(appAsarPath, stagingDir!),
          runTimedSync: (_label: string, fn: () => unknown) => fn(),
          runTimedAsync: async (_label: string, fn: () => unknown) => fn(),
          replaceAppAsarFromStaging: () => {
            repacks += 1;
          },
          logger: { log: (line: string) => logs.push(line) },
        });
        return { logs, repacks };
      },
    });
  } finally {
    rmSync(rootDir, { force: true, recursive: true });
  }
}

function expectIntegrityMatches(appAsarPath: string, extractedDir: string) {
  const visit = (node: AsarEntry, path: string) => {
    for (const [name, entry] of Object.entries(node.files ?? {})) {
      const entryPath = path ? `${path}/${name}` : name;
      if (entry.files) {
        visit(entry, entryPath);
        continue;
      }
      const content = readFileSync(resolve(extractedDir, entryPath));
      const { hash, blockSize, blocks } = entry.integrity!;
      expect(hash, entryPath).toBe(sha256(content));
      expect(blocks, entryPath).toEqual(
        blocks.map((_, i) => sha256(content.subarray(i * blockSize, (i + 1) * blockSize))),
      );
    }
  };
  visit(getRawHeader(appAsarPath).header as AsarEntry, "");
}

describe("packaged sourcemap cleanup di dalam app.asar", () => {
  it("menambal di tempat: ukuran tetap, integrity cocok, teks tengah baris utuh", async () => {
    const line = "//# sourceMappingURL=a.js.map";
    const block = "/*# sourceMappingURL=a.css.map */";
    const inline = "const t = `x //# sourceMappingURL=keep`;";
    const big = `${"x".repeat(5 * 1024 * 1024)}\n${line}\n`;
    const invalidUtf8 = Buffer.concat([Buffer.from([0xff, 0xfe, 0x0a]), Buffer.from(line)]);
    const files = {
      "out/a.js": `const s = "héllo — 世界";\n${inline}\r\n  ${line}\r\n`,
      "out/a.css": `.x{}\n${block}`,
      "out/big.js": big,
      "out/raw.mjs": invalidUtf8,
      // isi identik dengan a.css: entry bisa berbagi offset.
      "out/copy.css": `.x{}\n${block}`,
      "out/data.json": `\n${line}`,
      // berkas kosong berbagi offset dengan berkas yang disimpan sesudahnya.
      "out/_empty.js": "",
      "out/a-empty.txt": "",
      "out/bi-empty.js": "",
      "unpacked-b.cjs": `ok();\n${line}`,
    };

    await withAsar(files, async ({ rootDir, appAsarPath, cleanup }) => {
      const sizeBefore = readFileSync(appAsarPath).length;
      const { logs, repacks } = await cleanup();

      expect(repacks).toBe(0);
      expect(logs).toContain("[afterPack] sourcemap cleanup path=in-place");
      expect(logs).toContain("[afterPack] stripped sourceMappingURL references=6 files=6 maps=0");
      expect(readFileSync(appAsarPath).length).toBe(sizeBefore);

      const extractedDir = resolve(rootDir, "extracted");
      extractAll(appAsarPath, extractedDir);
      const read = (path: string) => readFileSync(resolve(extractedDir, path));
      const blanked = (content: string | Buffer, comment: string) => {
        const expected = Buffer.from(content);
        const at = expected.lastIndexOf(comment);
        expected.fill(" ", at, at + comment.length);
        return expected;
      };
      const js = Buffer.from(files["out/a.js"]);
      js.fill(" ", js.lastIndexOf(`  ${line}`), js.length - 2);
      expect(read("out/a.js").equals(js)).toBe(true);
      expect(read("out/a.css").equals(blanked(files["out/a.css"], block))).toBe(true);
      expect(read("out/copy.css").equals(blanked(files["out/copy.css"], block))).toBe(true);
      expect(read("out/big.js").equals(blanked(big, line))).toBe(true);
      expect(read("out/raw.mjs").equals(blanked(invalidUtf8, line))).toBe(true);
      expect(read("unpacked-b.cjs").equals(blanked(files["unpacked-b.cjs"], line))).toBe(true);
      expect(read("out/data.json").toString()).toBe(files["out/data.json"]);
      expectIntegrityMatches(appAsarPath, extractedDir);
    });
  });

  it.each([
    ["berkas .map", "out/a.js.map", "ada berkas .map di app.asar: out/a.js.map"],
    ["native", "out/addon.node", "ada native di dalam app.asar: out/addon.node"],
  ])("memakai jalur extract+pack bila ada %s di dalam asar", async (_name, path, reason) => {
    const files = { "out/a.js": "a();\n//# sourceMappingURL=a.js.map", [path]: "{}" };

    await withAsar(files, async ({ cleanup }) => {
      const { logs, repacks } = await cleanup();

      expect(repacks).toBe(1);
      expect(logs).toContain(`[afterPack] sourcemap cleanup path=extract-pack reason=${reason}`);
    });
  });
});
