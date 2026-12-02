// Fungu: probe end-to-end dengan `opencode acp` ASLI dan model gratis (docs/fungu/opencode-subscription.md).
// Dijalankan manual saat debugging, bukan bagian suite reguler: butuh opencode terpasang dan jaringan.
//   FUNGU_REAL_OPENCODE_PROBE=1 pnpm vitest run tests/opencode-real-probe.test.ts
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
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
import { resolveOpencodeInteraction } from "../src/opencode-acp-runtime/interactionBridge.js";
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

const exists = (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    () => false,
  );

const payload = (event: SessionEvent): Record<string, any> => event.payload as Record<string, any>;
const ofType = (events: SessionEvent[], type: SessionEventType): SessionEvent[] =>
  events.filter((event) => event.type === type);

describe("opencode real binary (manual probe)", () => {
  it.skipIf(!process.env.FUNGU_REAL_OPENCODE_PROBE)(
    "pong, read, permission allow/reject, cancel, resume",
    { timeout: 600_000 },
    async () => {
      const report: string[] = [];
      const status = await readOpencodeStatus();
      report.push(`status=${JSON.stringify(status)}`);
      const models = await fetchOpencodeFreeModels();
      report.push(`freeModels=${models?.length ?? "null"} first=${models?.[0]?.value}`);
      expect(models?.some((m) => m.value === MODEL)).toBe(true);

      const work = await mkdtemp(join(tmpdir(), "fungu-oc-real-"));
      await writeFile(join(work, "hello.txt"), "The secret code is BLUEBERRY-42.\n");
      let opencodeSessionId: string | null = null;
      const make = (resume: string | null) => {
        const events: SessionEvent[] = [];
        const session = new OpencodeAcpSession({
          sessionId,
          workingDirectory: work,
          resumeSessionId: resume,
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
        return { session, events };
      };
      const run = async (
        session: OpencodeAcpSession,
        text: string,
      ): Promise<{ completion: Promise<unknown> }> => {
        const receipt = session.admitPrompt(text, { traceContext, model: MODEL });
        if (receipt.kind !== "started") throw new Error("expected started");
        return { completion: receipt.completion };
      };
      /** Answers every PermissionRequested the moment it appears, by the given option id. */
      const answerPermissions = (events: SessionEvent[], optionId: string): (() => void) => {
        const seen = new Set<string>();
        const timer = setInterval(() => {
          for (const event of ofType(events, SessionEventType.PermissionRequested)) {
            const id = payload(event).requestId as string;
            if (seen.has(id)) continue;
            seen.add(id);
            resolveOpencodeInteraction(id, { optionId });
          }
        }, 50);
        return () => clearInterval(timer);
      };

      try {
        // 1. pong
        const a = make(null);
        await (await run(a.session, "reply with the single word pong")).completion;
        const pong = payload(a.events.at(-1)!);
        report.push(`pong: resultType=${pong.resultType} response=${JSON.stringify(String(pong.response).slice(0, 80))}`);
        expect(pong.resultType).toBe("success");
        expect(String(pong.response).toLowerCase()).toContain("pong");
        expect(opencodeSessionId).toMatch(/^ses_/);
        const firstOpencodeSession = opencodeSessionId!;

        // 2. read tool call
        await (await run(a.session, "Read the file hello.txt and tell me the secret code in one sentence.")).completion;
        const scheduled = ofType(a.events, SessionEventType.ToolCallScheduled).map(payload);
        const read = scheduled.find((p) => p.toolName === "Read");
        report.push(`read: tools=${scheduled.map((p) => p.toolName).join(",")} file_path=${read?.input?.file_path}`);
        expect(read?.input?.file_path).toBe(join(work, "hello.txt"));
        expect(ofType(a.events, SessionEventType.ToolCallResult).map(payload).some((p) => p.result.success)).toBe(true);
        expect(String(payload(a.events.at(-1)!).response)).toContain("BLUEBERRY-42");

        // 3. permission -> allow
        const stopAllow = answerPermissions(a.events, "allow");
        const before = a.events.length;
        await (await run(a.session, 'Create a file named out.txt containing exactly the text "allowed". Then reply done.')).completion;
        stopAllow();
        const asked = ofType(a.events.slice(before), SessionEventType.PermissionRequested);
        const written = (await exists(join(work, "out.txt"))) ? (await readFile(join(work, "out.txt"), "utf8")).trim() : null;
        report.push(`allow: dialogs=${asked.length} tool=${asked.map((e) => payload(e).toolName)} out.txt=${JSON.stringify(written)} resultType=${payload(a.events.at(-1)!).resultType}`);
        expect(asked.length).toBeGreaterThan(0);
        expect(written).toContain("allowed");

        // 4. permission -> reject
        const stopReject = answerPermissions(a.events, "deny");
        const before2 = a.events.length;
        await (await run(a.session, 'Create a file named rejected.txt containing exactly the text "nope". Then reply done.')).completion;
        stopReject();
        const denied = ofType(a.events.slice(before2), SessionEventType.PermissionDenied);
        const exists2 = await exists(join(work, "rejected.txt"));
        report.push(`reject: denied=${denied.length} rejected.txt exists=${exists2} resultType=${payload(a.events.at(-1)!).resultType}`);
        expect(denied.length).toBeGreaterThan(0);
        expect(exists2).toBe(false);
        expect(payload(a.events.at(-1)!).resultType).toBe("cancelled");

        // 5. cancel a long answer
        const long = await run(a.session, "Write a very long essay (2000 words) about the history of the Roman Empire.");
        await new Promise((resolve) => setTimeout(resolve, 4_000));
        const startedAt = Date.now();
        a.session.stopTurn();
        await long.completion;
        report.push(`cancel: resultType=${payload(a.events.at(-1)!).resultType} stoppedInMs=${Date.now() - startedAt}`);
        expect(payload(a.events.at(-1)!).resultType).toBe("cancelled");

        // 6. resume in a fresh process
        await a.session.close();
        const b = make(firstOpencodeSession);
        await (await run(b.session, "What was my very first message in this conversation? Quote it briefly.")).completion;
        const resumed = payload(b.events.at(-1)!);
        report.push(`resume: resumeFailed=${b.session.resumeFailed} sameSession=${opencodeSessionId === firstOpencodeSession} events=${b.events.length} response=${JSON.stringify(String(resumed.response).slice(0, 100))}`);
        expect(b.session.resumeFailed).toBe(false);
        expect(String(resumed.response).toLowerCase()).toContain("pong");
        // replayed history must not have become events of this turn
        expect(ofType(b.events, SessionEventType.TurnStarted)).toHaveLength(1);
        await b.session.close();
      } finally {
        console.log(`REAL_OPENCODE_REPORT\n${report.join("\n")}`);
        await rm(work, { recursive: true, force: true });
      }
    },
  );
});
