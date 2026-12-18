// Fungu: proyeksi v4 payload ModelComplete → snapshot.usage.claudeQuota
// (docs/fungu/kuota-claude.md). Terpisah dari test aliran stdout karena ProductProjection
// menarik modul shared yang memakai execFile dari node:child_process.
import { describe, expect, it } from "vitest";
import {
  SessionEventType,
  createSessionEvent,
  type ModelCompletePayload,
  type SessionId,
  type TraceId,
} from "@zcode/contracts";
import { ProductProjection } from "../src/zcode-protocol-v4/product-projection.js";

// Proyeksi v4: payload ModelComplete → snapshot.usage.claudeQuota (docs/fungu/kuota-claude.md).
describe("claude quota v4 projection (ModelComplete → snapshot.usage)", () => {
  const quotaPayload = {
    status: "allowed",
    fiveHour: { usedPercent: 42, resetAt: new Date(1767000000 * 1000).toISOString() },
    sevenDay: { usedPercent: 100, resetAt: new Date(1767600000 * 1000).toISOString() },
    updatedAt: new Date(1766990000 * 1000).toISOString(),
  };

  const modelComplete = (payload: ModelCompletePayload) =>
    createSessionEvent(
      SessionEventType.ModelComplete,
      "ses_1" as SessionId,
      payload,
      { traceId: "trc_quota" as TraceId },
    );

  it("projects payload.claudeQuota into snapshot.usage.claudeQuota for main turns", () => {
    const projection = new ProductProjection("ses_1", "epoch-1");
    projection.applyEvent(
      modelComplete({
        content: "oke",
        stopReason: "end_turn",
        claudeQuota: quotaPayload,
        usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      }),
    );

    const usage = projection.getSnapshot().usage;
    expect(usage.claudeQuota).toEqual(quotaPayload);
    expect(usage.cumulative).toEqual({
      inputTokens: 10,
      outputTokens: 5,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    });
  });

  it("drops claudeQuota when a later non-claude ModelComplete replaces the usage state", () => {
    const projection = new ProductProjection("ses_1", "epoch-1");
    projection.applyEvent(
      modelComplete({
        content: "oke",
        stopReason: "end_turn",
        claudeQuota: quotaPayload,
        usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      }),
    );
    // Sesi yang sama pindah ke provider lain: patch usage mengganti kunci utuh tanpa deep merge.
    projection.applyEvent(
      modelComplete({
        content: "halo",
        stopReason: "end_turn",
        usage: { inputTokens: 7, outputTokens: 3, totalTokens: 10 },
      }),
    );

    const usage = projection.getSnapshot().usage;
    expect(usage.claudeQuota).toBeUndefined();
    expect(usage.cumulative.inputTokens).toBe(17);
  });

  it("projects payload.engineQuota into snapshot.usage.engineQuota (Q16, engine luar generik)", () => {
    const projection = new ProductProjection("ses_1", "epoch-1");
    const engineQuota = {
      engine: "qwen-cli",
      engineLabel: "Qwen",
      status: "exhausted",
      window: "weekly",
      resetAt: new Date(1797600000 * 1000).toISOString(),
      plan: "pro",
      updatedAt: new Date(1797500000 * 1000).toISOString(),
    };
    projection.applyEvent(
      modelComplete({
        content: "ditolak",
        stopReason: "error",
        engineQuota,
        usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
      }),
    );
    expect(projection.getSnapshot().usage.engineQuota).toEqual(engineQuota);

    // Patch usage mengganti kunci utuh: ModelComplete tanpa engineQuota menghapusnya
    // (runtime engine mengirim snapshot terakhirnya di setiap ModelComplete agar tidak hilang).
    projection.applyEvent(
      modelComplete({
        content: "ok",
        stopReason: "end_turn",
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      }),
    );
    expect(projection.getSnapshot().usage.engineQuota).toBeUndefined();
  });

  it("projects payload.contextWindow so the composer token indicator renders", () => {
    const projection = new ProductProjection("ses_1", "epoch-1");
    projection.applyEvent(
      modelComplete({
        content: "oke",
        stopReason: "end_turn",
        contextWindow: 1_000_000,
        usage: { inputTokens: 107_581, outputTokens: 6, totalTokens: 107_587 },
      }),
    );

    const contextWindow = projection.getSnapshot().usage.contextWindow;
    expect(contextWindow?.maxTokens).toBe(1_000_000);
    expect(contextWindow?.usedTokens).toBe(107_587);
  });
});
