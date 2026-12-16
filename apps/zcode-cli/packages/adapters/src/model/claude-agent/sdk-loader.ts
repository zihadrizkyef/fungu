// Pemuat SDK Claude Agent (keputusan C1/R6, docs/fungu/claude-sebagai-model.md).
//
// Satu-satunya tempat yang menyebut `@anthropic-ai/claude-agent-sdk` pada runtime. Pemuatan
// malas (`import()`), jadi SDK (~1 MB setelah dibundel) tidak ikut dievaluasi saat CLI start
// atau saat user tidak memakai model Claude Agent. Di bundel `zcode.cjs`, esbuild tetap
// menyertakannya; `import.meta.url` milik SDK ditambal oleh plugin build
// (`apps/zcode-cli/packages/cli/scripts/claude-agent-sdk-bundle.mjs`).
//
// Fungu SELALU memberi `pathToClaudeCodeExecutable` (binary `claude` milik user). Binary
// per platform di paket SDK sengaja tidak terpasang (`ignoredOptionalDependencies` di
// `pnpm-workspace.yaml`), jadi tanpa path itu SDK gagal dengan pesan "Native CLI binary
// ... not found" dan tidak pernah jatuh ke binary lain.

import type * as ClaudeAgentSdk from "@anthropic-ai/claude-agent-sdk";

export type ClaudeAgentSdkModule = typeof ClaudeAgentSdk;

let loading: Promise<ClaudeAgentSdkModule> | undefined;

/** Muat SDK sekali; kegagalan tidak di-cache supaya percobaan berikutnya bisa pulih. */
export function loadClaudeAgentSdk(): Promise<ClaudeAgentSdkModule> {
  loading ??= import("@anthropic-ai/claude-agent-sdk").catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}
