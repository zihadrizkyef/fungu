// Fungu: probe end-to-end dengan `opencode acp` ASLI dan model gratis (docs/fungu/opencode-subscription.md).
// Dijalankan manual saat debugging, bukan bagian suite reguler: butuh opencode terpasang dan jaringan.
//   FUNGU_REAL_OPENCODE_PROBE=1 vitest run tests/opencode-real-probe.test.ts
// Cakupan T6: pong mengalir + id sesi opencode terbentuk. Tool/izin/resume belum (T7/T8/T10).
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  SessionEventType,
  type Logger,
  type SessionEvent,
  type SessionId,
  type TraceContext,
} from "@zcode/contracts";
import { fetchOpencodeFreeModels, readOpencodeStatus } from "@zcode/shared/opencode/node";
import { OpencodeAcpSession } from "../src/opencode-acp-runtime/opencodeSession.js";

const traceContext = { traceId: "trc_real_opencode" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;

const MODEL = process.env.FUNGU_REAL_OPENCODE_MODEL ?? "opencode/mimo-v2.6-flash-free";
const sessionId = "ses_real_opencode_probe" as SessionId;

const payload = (event: SessionEvent): Record<string, any> => event.payload as Record<string, any>;
const ofType = (events: SessionEvent[], type: SessionEventType): SessionEvent[] =>
  events.filter((event) => event.type === type);

describe("opencode real binary (manual probe, T6 pong)", () => {
  it.skipIf(!process.env.FUNGU_REAL_OPENCODE_PROBE)(
    "pong with a free model and a stored opencode session id",
    { timeout: 600_000 },
    async () => {
      const report: string[] = [];
      const status = await readOpencodeStatus();
      report.push(`status=${JSON.stringify(status)}`);
      const models = await fetchOpencodeFreeModels();
      report.push(`freeModels=${models?.length ?? "null"} first=${models?.[0]?.value}`);
      expect(models?.some((m) => m.value === MODEL)).toBe(true);

      const work = await mkdtemp(join(tmpdir(), "fungu-oc-real-"));
      let opencodeSessionId: string | null = null;
      const events: SessionEvent[] = [];
      const session = new OpencodeAcpSession({
        sessionId,
        workingDirectory: work,
        traceContext,
        appendEvent: async (event) => {
          events.push(event);
        },
        readProjection: async () => ({}) as never,
        logger,
        onOpencodeSessionId: (id) => {
          opencodeSessionId = id;
        },
      });

      try {
        const receipt = session.admitPrompt("balas dengan kata pong", {
          traceContext,
          model: MODEL,
        });
        if (receipt.kind !== "started") throw new Error("expected started");
        await receipt.completion;

        const complete = payload(events.at(-1)!);
        const streamed = ofType(events, SessionEventType.ModelStreaming);
        report.push(
          [
            `pong: resultType=${complete.resultType}`,
            `response=${JSON.stringify(String(complete.response).slice(0, 120))}`,
            `streamChunks=${streamed.filter((e) => payload(e).kind === "text_delta").length}`,
            `opencodeSessionId=${opencodeSessionId}`,
          ].join(" "),
        );
        expect(complete.resultType).toBe("success");
        expect(String(complete.response).toLowerCase()).toContain("pong");
        expect(streamed.some((e) => payload(e).kind === "text_start")).toBe(true);
        expect(streamed.some((e) => payload(e).kind === "text_delta")).toBe(true);
        expect(opencodeSessionId).toMatch(/^ses_/);
      } finally {
        console.log(`REAL_OPENCODE_REPORT\n${report.join("\n")}`);
        await session.close();
        await rm(work, { recursive: true, force: true });
      }
    },
  );
});
