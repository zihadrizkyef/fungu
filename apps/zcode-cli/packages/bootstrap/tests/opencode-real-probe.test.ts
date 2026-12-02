// Fungu: probe end-to-end dengan `opencode acp` ASLI dan model gratis (docs/fungu/opencode-subscription.md).
// Dijalankan manual saat debugging, bukan bagian suite reguler: butuh opencode terpasang dan jaringan.
//   FUNGU_REAL_OPENCODE_PROBE=1 vitest run tests/opencode-real-probe.test.ts
// Cakupan T6: pong mengalir + id sesi opencode terbentuk.
// Cakupan T7: tool baca (`read` → baris `Read` dengan path absolut) + hasil dan jawaban isi berkas.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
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

  it.skipIf(!process.env.FUNGU_REAL_OPENCODE_PROBE)(
    "T7 skenario 2: tool baca menghasilkan baris Read dengan path absolut dan jawaban berisi isi berkas",
    { timeout: 600_000 },
    async () => {
      const report: string[] = [];
      const work = await mkdtemp(join(tmpdir(), "fungu-oc-real-read-"));
      const file = join(work, "notes.txt");
      const secret = "tomat-ungu-42";
      await writeFile(file, `secret: ${secret}\n`, "utf8");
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
      });

      try {
        const receipt = session.admitPrompt(
          "Use the read tool to open notes.txt in the current working directory, then reply with the exact contents of the file.",
          { traceContext, model: MODEL },
        );
        if (receipt.kind !== "started") throw new Error("expected started");
        await receipt.completion;

        const scheduled = ofType(events, SessionEventType.ToolCallScheduled).map(payload);
        const started = ofType(events, SessionEventType.ToolCallStarted).map(payload);
        const results = ofType(events, SessionEventType.ToolCallResult).map(payload);
        const complete = payload(events.at(-1)!);
        report.push(
          [
            `tools=${JSON.stringify(scheduled.map((s) => ({ tool: s.toolName, input: s.input })))}`,
            `readOnly=${JSON.stringify(started.map((s) => ({ tool: s.toolName, readOnly: s.readOnly })))}`,
            `results=${JSON.stringify(results.map((r) => ({ success: r.result?.success, content: String(r.result?.content ?? "").slice(0, 80) })))}`,
            `resultType=${complete.resultType}`,
            `response=${JSON.stringify(String(complete.response).slice(0, 200))}`,
          ].join(" "),
        );

        const read = scheduled.find((row) => row.toolName === "Read");
        expect(read).toBeDefined();
        expect(String(read!.input.file_path)).toBe(file);
        expect(started.some((row) => row.toolName === "Read" && row.readOnly === true)).toBe(true);
        const readResult = results.find((row) => row.result?.success === true);
        expect(readResult).toBeDefined();
        expect(complete.resultType).toBe("success");
        expect(String(complete.response)).toContain(secret);
      } finally {
        console.log(`REAL_OPENCODE_READ_REPORT\n${report.join("\n")}`);
        await session.close();
        await rm(work, { recursive: true, force: true });
      }
    },
  );
});
