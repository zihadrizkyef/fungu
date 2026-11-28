// Fungu: probe end-to-end dengan biner `claude` ASLI (tanpa mock spawn) untuk memastikan
// rate_limit_event sungguhan mengalir ke payload ModelComplete (docs/fungu/kuota-claude.md).
// Test ini dijalankan manual saat debugging, bukan bagian suite reguler (butuh CLI terpasang
// dan langganan Claude aktif).
import { describe, expect, it } from "vitest";
import {
  SessionEventType,
  type Logger,
  type SessionEvent,
  type SessionId,
  type TraceContext,
} from "@zcode/contracts";
import { ClaudeChatSession } from "../src/claude-cli-runtime/claudeChatSession.js";
import type { ClaudeModelSelection } from "../src/claude-cli-runtime/contract.js";

const traceContext = { traceId: "trc_real_quota" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;

const selection: ClaudeModelSelection = {
  providerId: "claude-cli",
  modelId: "haiku",
};

describe("claude real binary quota stream (manual probe)", () => {
  it.skipIf(!process.env.FUNGU_REAL_CLAUDE_PROBE)(
    "attaches real rate_limit_event data to ModelComplete",
    { timeout: 180_000 },
    async () => {
      const events: SessionEvent[] = [];
      let resolveComplete: (payload: Record<string, unknown>) => void = () => {};
      const completePromise = new Promise<Record<string, unknown>>((resolve) => {
        resolveComplete = resolve;
      });

      const session = new ClaudeChatSession({
        sessionId: "ses_probe" as SessionId,
        workingDirectory: process.cwd(),
        model: "haiku",
        traceContext,
        appendEvent: async (event) => {
          events.push(event);
          if (event.type === SessionEventType.ModelComplete) {
            resolveComplete(event.payload as Record<string, unknown>);
          }
        },
        readProjection: async () => ({}) as never,
        logger,
      });

      session.admitPrompt("say hi in one word", {
        traceContext,
        model: selection.modelId,
      });

      const payload = await completePromise;
      console.log("[probe] ModelComplete keys:", Object.keys(payload).join(","));
      console.log("[probe] claudeQuota:", JSON.stringify(payload.claudeQuota));

      // Kuota bisa saja tidak dipancarkan CLI pada giliran pertama; kalau ada, wajib valid.
      const quota = payload.claudeQuota as
        | {
            status: string;
            fiveHour: { usedPercent: number; resetAt: string | null } | null;
            sevenDay: { usedPercent: number; resetAt: string | null } | null;
            updatedAt: string;
          }
        | undefined;
      if (quota === undefined) {
        console.log("[probe] tanpa claudeQuota — CLI tidak mengirim rate_limit_event di giliran ini");
      } else {
        expect(quota.status.length).toBeGreaterThan(0);
        if (quota.fiveHour !== null) {
          expect(quota.fiveHour.usedPercent).toBeGreaterThanOrEqual(0);
          expect(quota.fiveHour.usedPercent).toBeLessThanOrEqual(100);
        }
        if (quota.sevenDay !== null) {
          expect(quota.sevenDay.usedPercent).toBeGreaterThanOrEqual(0);
          expect(quota.sevenDay.usedPercent).toBeLessThanOrEqual(100);
        }
        expect(() => new Date(quota.updatedAt).toISOString()).not.toThrow();
      }
      // TurnComplete diantrikan tepat setelah ModelComplete; tunggu singkat agar event sempat
      // masuk sebelum asersi (appendEvent async, urutan tetap terjaga oleh eventQueue).
      for (let i = 0; i < 40 && !events.some((e) => e.type === SessionEventType.TurnComplete); i++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      expect(events.some((event) => event.type === SessionEventType.TurnComplete)).toBe(true);
      void session;
    },
  );
});
