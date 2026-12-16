import { readFile } from "node:fs/promises";
import { dirname } from "node:path";

// Fungu (docs/fungu/claude-sebagai-model.md, R6/C1): `@anthropic-ai/claude-agent-sdk` adalah ESM
// dan membaca `import.meta.url` saat modul dievaluasi (`createRequire(import.meta.url)`).
// zcode.cjs berformat CJS, jadi esbuild mengosongkan `import.meta` dan SDK langsung melempar
// ERR_INVALID_ARG_VALUE ketika pertama kali dimuat. Plugin ini hanya menambal berkas milik SDK
// (bukan seluruh bundel) dengan URL berkas bundel/biner yang sedang berjalan.
const SDK_FILE = /[\\/]@anthropic-ai[\\/]claude-agent-sdk[\\/][^\\/]+\.m?js$/;
const IMPORT_META_URL = "import.meta.url";
// Hanya dipakai SDK untuk menemukan binary bawaannya; Fungu selalu memberi
// `pathToClaudeCodeExecutable`, jadi nilainya cukup berupa URL berkas yang valid.
const CJS_MODULE_URL =
  'require("node:url").pathToFileURL(typeof __filename === "string" ? __filename : process.execPath).href';

export function createClaudeAgentSdkImportMetaPlugin() {
  return {
    name: "fungu-claude-agent-sdk-import-meta",
    setup(builder) {
      builder.onLoad({ filter: SDK_FILE }, async (args) => {
        const source = await readFile(args.path, "utf8");
        if (!source.includes(IMPORT_META_URL)) return undefined;
        return {
          contents: source.replaceAll(IMPORT_META_URL, CJS_MODULE_URL),
          loader: "js",
          resolveDir: dirname(args.path),
        };
      });
    },
  };
}
