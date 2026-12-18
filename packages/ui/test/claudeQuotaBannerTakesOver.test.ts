import { describe, expect, it } from "vitest";
import {
  CLAUDE_AGENT_PROVIDER_ID,
  CLAUDE_CLI_PROVIDER_ID,
  CLAUDE_QUOTA_EXHAUSTED_ERROR_CODE,
} from "@zcode/shared/claude-cli";
import { claudeQuotaBannerTakesOver } from "@/claude-subscription/useClaudeQuotaContinue.js";

// Regresi: kuota Claude habis dulu memunculkan dua popup sekaligus — banner kuota khusus dan
// banner error generik menampilkan error proyeksi yang sama (docs/fungu/claude-quota-continue.md
// aturan 10). Predikat ini satu-satunya gerbang "banner khusus mengambil alih error".
describe("claudeQuotaBannerTakesOver", () => {
  it("mengambil alih error kuota pada sesi Claude CLI", () => {
    expect(
      claudeQuotaBannerTakesOver(
        { code: CLAUDE_QUOTA_EXHAUSTED_ERROR_CODE },
        CLAUDE_CLI_PROVIDER_ID,
      ),
    ).toBe(true);
  });

  it("mengambil alih error kuota pada provider Claude Agent", () => {
    expect(
      claudeQuotaBannerTakesOver(
        { code: CLAUDE_QUOTA_EXHAUSTED_ERROR_CODE },
        CLAUDE_AGENT_PROVIDER_ID,
      ),
    ).toBe(true);
  });

  it("tidak mengambil alih error kuota dari provider lain (banner generik tetap tampil)", () => {
    expect(
      claudeQuotaBannerTakesOver({ code: CLAUDE_QUOTA_EXHAUSTED_ERROR_CODE }, "opencode"),
    ).toBe(false);
    expect(
      claudeQuotaBannerTakesOver({ code: CLAUDE_QUOTA_EXHAUSTED_ERROR_CODE }, null),
    ).toBe(false);
  });

  it("tidak mengambil alih error non-kuota milik Claude", () => {
    expect(claudeQuotaBannerTakesOver({ code: "fungu.claude.loginRequired" }, CLAUDE_CLI_PROVIDER_ID)).toBe(
      false,
    );
    expect(claudeQuotaBannerTakesOver({ code: undefined }, CLAUDE_CLI_PROVIDER_ID)).toBe(false);
  });

  it("tanpa error tidak mengambil alih", () => {
    expect(claudeQuotaBannerTakesOver(null, CLAUDE_CLI_PROVIDER_ID)).toBe(false);
  });
});
