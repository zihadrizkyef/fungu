// Fungu: probe end-to-end dengan `opencode acp` ASLI dan model gratis (docs/fungu/opencode-subscription.md).
// Dijalankan manual saat debugging, bukan bagian suite reguler: butuh opencode terpasang dan jaringan.
//   FUNGU_REAL_OPENCODE_PROBE=1 vitest run tests/opencode-real-probe.test.ts
// Cakupan T6: pong mengalir + id sesi opencode terbentuk.
// Cakupan T7: tool baca (`read` → baris `Read` dengan path absolut) + hasil dan jawaban isi berkas.
// Cakupan T8: izin nyata — allow membuat berkas (`success`), reject tidak membuat berkas (`cancelled`).
// Cakupan T10: proses dibunuh lalu resume (`session/load`) — fakta diingat, replay tidak digandakan.
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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

const payload = (event: SessionEvent): Record<string, any> => event.payload as Record<string, any>;
const ofType = (events: SessionEvent[], type: SessionEventType): SessionEvent[] =>
  events.filter((event) => event.type === type);

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Answers each `PermissionRequested` once, until the turn is done. */
function answerPermissions(
  events: SessionEvent[],
  isDone: () => boolean,
  answer: { optionId: string; freeText?: string },
): void {
  const answered = new Set<string>();
  void (async () => {
    for (let i = 0; i < 3600; i += 1) {
      for (const event of ofType(events, SessionEventType.PermissionRequested)) {
        const requestId = String(payload(event).requestId);
        if (answered.has(requestId)) continue;
        answered.add(requestId);
        resolveOpencodeInteraction(requestId, answer);
      }
      if (isDone()) return;
      await delay(100);
    }
  })();
}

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

  it.skipIf(!process.env.FUNGU_REAL_OPENCODE_PROBE)(
    "T10 skenario 7: proses mati lalu resume — opencode mengingat fakta dan replay dibuang",
    { timeout: 600_000 },
    async () => {
      const report: string[] = [];
      const work = await mkdtemp(join(tmpdir(), "fungu-oc-real-resume-"));
      const fact = "BLUEBERRY-42";
      const firstAnswer = "PINEAPPLE-7";
      let opencodeSessionId: string | null = null;
      try {
        // Proses 1: tanam fakta unik.
        const firstEvents: SessionEvent[] = [];
        const first = new OpencodeAcpSession({
          sessionId,
          workingDirectory: work,
          traceContext,
          appendEvent: async (event) => {
            firstEvents.push(event);
          },
          readProjection: async () => ({}) as never,
          logger,
          onOpencodeSessionId: (id) => {
            opencodeSessionId = id;
          },
        });
        const firstReceipt = first.admitPrompt(
          `Remember this secret code: ${fact}. Reply with exactly ${firstAnswer} and nothing else.`,
          { traceContext, model: MODEL },
        );
        if (firstReceipt.kind !== "started") throw new Error("expected started");
        await firstReceipt.completion;
        const firstComplete = payload(firstEvents.at(-1)!);
        report.push(
          `first: resultType=${firstComplete.resultType} response=${JSON.stringify(String(firstComplete.response).slice(0, 80))} opencodeSessionId=${opencodeSessionId}`,
        );
        expect(firstComplete.resultType).toBe("success");
        expect(opencodeSessionId).toMatch(/^ses_/);
        // Tutup proses seperti menutup sesi (proses dibunuh), lalu buka lagi dengan id tersimpan.
        await first.close();

        const secondEvents: SessionEvent[] = [];
        const second = new OpencodeAcpSession({
          sessionId,
          workingDirectory: work,
          resumeSessionId: opencodeSessionId,
          traceContext,
          appendEvent: async (event) => {
            secondEvents.push(event);
          },
          readProjection: async () => ({}) as never,
          logger,
        });
        try {
          const secondReceipt = second.admitPrompt(
            "What was the secret code I asked you to remember? Reply with only the code.",
            { traceContext, model: MODEL },
          );
          if (secondReceipt.kind !== "started") throw new Error("expected started");
          await secondReceipt.completion;
          const secondComplete = payload(secondEvents.at(-1)!);
          const deltas = ofType(secondEvents, SessionEventType.ModelStreaming)
            .map((event) => String(payload(event).delta ?? ""))
            .join("");
          report.push(
            [
              `second: resultType=${secondComplete.resultType}`,
              `resumeFailed=${second.resumeFailed}`,
              `response=${JSON.stringify(String(secondComplete.response).slice(0, 120))}`,
              `replayedFirstAnswerInStream=${deltas.includes(firstAnswer)}`,
            ].join(" "),
          );
          expect(second.resumeFailed).toBe(false);
          expect(secondComplete.resultType).toBe("success");
          // opencode mengingat fakta dari proses sebelumnya (session/load memulihkan konteks).
          expect(String(secondComplete.response)).toContain(fact);
          // Riwayat yang diputar ulang tidak boleh masuk transkrip/stream Fungu (tidak ada ganda).
          expect(deltas).not.toContain(firstAnswer);
        } finally {
          await second.close();
        }
      } finally {
        console.log(`REAL_OPENCODE_RESUME_REPORT\n${report.join("\n")}`);
        await rm(work, { recursive: true, force: true });
      }
    },
  );

  /**
   * T8 skenario 3/4: minta model membuat berkas, lalu jawab dialog izinnya. Mengembalikan hasil
   * nyata (berkas ada/tidak, resultType, jumlah TurnError) untuk laporan.
   */
  async function runPermissionProbe(answer: { optionId: string; freeText?: string }) {
    const work = await mkdtemp(join(tmpdir(), "fungu-oc-real-perm-"));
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
    let done = false;
    try {
      const receipt = session.admitPrompt(
        "Create a file named hello.txt in the current working directory containing exactly: hi from opencode. Use the write tool.",
        { traceContext, model: MODEL },
      );
      if (receipt.kind !== "started") throw new Error("expected started");
      void receipt.completion.then(
        () => {
          done = true;
        },
        () => {
          done = true;
        },
      );
      answerPermissions(events, () => done, answer);
      await receipt.completion;

      let fileContent: string | null = null;
      try {
        fileContent = await readFile(join(work, "hello.txt"), "utf8");
      } catch {
        fileContent = null;
      }
      const requested = ofType(events, SessionEventType.PermissionRequested).map(payload);
      const denied = ofType(events, SessionEventType.PermissionDenied).map(payload);
      const errors = ofType(events, SessionEventType.TurnError).map(payload);
      const complete = payload(events.at(-1)!);
      return {
        report: [
          `requested=${JSON.stringify(requested.map((r) => ({ id: r.requestId, tool: r.toolName })))}`,
          `denied=${JSON.stringify(denied.map((d) => d.reason))}`,
          `file=${JSON.stringify(fileContent)}`,
          `resultType=${complete.resultType}`,
          `turnErrors=${errors.length}`,
          `response=${JSON.stringify(String(complete.response).slice(0, 160))}`,
        ].join(" "),
        requested,
        fileContent,
        resultType: complete.resultType as string,
        turnErrors: errors.length,
      };
    } finally {
      await session.close();
      await rm(work, { recursive: true, force: true });
    }
  }

  it.skipIf(!process.env.FUNGU_REAL_OPENCODE_PROBE)(
    "T8 skenario 3: izin allow membuat berkas dan giliran success",
    { timeout: 600_000 },
    async () => {
      const result = await runPermissionProbe({ optionId: "allow" });
      console.log(`REAL_OPENCODE_PERMISSION_ALLOW_REPORT\n${result.report}`);
      expect(result.requested.length).toBeGreaterThan(0);
      expect(result.fileContent).toContain("hi from opencode");
      expect(result.resultType).toBe("success");
      expect(result.turnErrors).toBe(0);
    },
  );

  it.skipIf(!process.env.FUNGU_REAL_OPENCODE_PROBE)(
    "T9 skenario 6: stop saat esai panjang → cancelled dalam hitungan detik, lalu prompt lagi tetap jalan",
    { timeout: 600_000 },
    async () => {
      const report: string[] = [];
      const work = await mkdtemp(join(tmpdir(), "fungu-oc-real-stop-"));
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
          "Write a very long essay (at least 3000 words) about the history of computing. Do not stop early.",
          { traceContext, model: MODEL },
        );
        if (receipt.kind !== "started") throw new Error("expected started");
        // Tunggu jawaban benar-benar mulai mengalir, lalu tekan stop seperti tombol UI.
        const startedAt = Date.now();
        while (
          !ofType(events, SessionEventType.ModelStreaming).some(
            (event) => payload(event).kind === "text_delta",
          )
        ) {
          if (Date.now() - startedAt > 120_000) throw new Error("no text before stop");
          await delay(50);
        }
        const stopAt = Date.now();
        session.stopTurn();
        const timeout = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("turn did not end within 15s after stop")), 15_000),
        );
        await Promise.race([receipt.completion, timeout]);
        const stopElapsedMs = Date.now() - stopAt;
        const stopped = payload(events.at(-1)!);
        report.push(
          `stop: elapsedMs=${stopElapsedMs} resultType=${stopped.resultType} turnErrors=${ofType(events, SessionEventType.TurnError).length}`,
        );
        expect(stopped.resultType).toBe("cancelled");
        expect(stopElapsedMs).toBeLessThan(10_000);
        expect(ofType(events, SessionEventType.TurnError)).toHaveLength(0);

        // Proses masih bisa dipakai: proses yang sama melanjutkan, atau proses baru memulai lagi.
        const again = session.admitPrompt("balas dengan kata pong", {
          traceContext,
          model: MODEL,
        });
        if (again.kind !== "started") throw new Error("expected started");
        await again.completion;
        const after = payload(events.at(-1)!);
        report.push(
          `after-stop: resultType=${after.resultType} response=${JSON.stringify(String(after.response).slice(0, 80))} turnErrors=${ofType(events, SessionEventType.TurnError).length}`,
        );
        expect(after.resultType).toBe("success");
        expect(String(after.response).toLowerCase()).toContain("pong");
      } finally {
        console.log(`REAL_OPENCODE_STOP_REPORT\n${report.join("\n")}`);
        await session.close();
        await rm(work, { recursive: true, force: true });
      }
    },
  );

  it.skipIf(!process.env.FUNGU_REAL_OPENCODE_PROBE)(
    "T8 skenario 4: izin reject tidak membuat berkas dan giliran cancelled (bukan error)",
    { timeout: 600_000 },
    async () => {
      const result = await runPermissionProbe({ optionId: "deny", freeText: "no thanks" });
      console.log(`REAL_OPENCODE_PERMISSION_DENY_REPORT\n${result.report}`);
      expect(result.requested.length).toBeGreaterThan(0);
      expect(result.fileContent).toBeNull();
      expect(result.resultType).toBe("cancelled");
      expect(result.turnErrors).toBe(0);
    },
  );
});
