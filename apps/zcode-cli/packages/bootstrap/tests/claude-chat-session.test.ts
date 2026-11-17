import { describe, expect, it, vi } from "vitest";
import { jawabIzinClaude } from "../src/app/claudePermissionBridge.js";
import {
  SessionEventType,
  createSessionId,
  type MessageInfo,
  type MessagePart,
  type SessionEvent,
  type SessionStorePort,
  type TraceContext,
} from "@zcode/contracts";
import type { FungsiSpawnChatClaude, ProsesChatClaude } from "../src/app/claudeChatSession.js";
import { ClaudeChatSesi } from "../src/app/claudeChatSession.js";

interface TangkapanSpawn {
  args: string[];
  env: Record<string, string | undefined>;
  cwd?: string;
}

class ProsesPalsu {
  pid = 4242;
  readonly stdinTulis: string[] = [];
  private readonly penutupStdin: Array<() => void> = [];
  private readonly padaError: Array<(galat: Error) => void> = [];
  private readonly padaClose: Array<(kode: number | null, sinyal: string | null) => void> = [];
  private readonly padaData: Array<(potongan: Buffer | string) => void> = [];

  stdin = {
    write: (potongan: string) => {
      this.stdinTulis.push(potongan);
      return true;
    },
    end: () => {
      for (const fn of this.padaError.length ? [] : this.penutupStdin) fn();
    },
    on: (_: string, fn: () => void) => {
      this.penutupStdin.push(fn);
    },
  };
  stdout = {
    setEncoding: () => undefined,
    on: (_: string, fn: (potongan: Buffer | string) => void) => {
      this.padaData.push(fn);
    },
  };
  stderr = {
    setEncoding: () => undefined,
    on: () => undefined,
  };

  on(kejadian: string, fn: (...args: never[]) => void): void {
    if (kejadian === "error") this.padaError.push(fn as (galat: Error) => void);
    if (kejadian === "close")
      this.padaClose.push(fn as (kode: number | null, sinyal: string | null) => void);
  }

  kirimBaris(baris: string): void {
    for (const fn of this.padaData) fn(`${baris}\n`);
  }

  keluar(kode: number | null = 0, sinyal: string | null = null): void {
    for (const fn of this.padaClose) fn(kode, sinyal);
  }

  sebagaiProses(): ProsesChatClaude {
    return this as unknown as ProsesChatClaude;
  }
}

function siapkan(
  opsi: {
    env?: Record<string, string | undefined>;
    lanjutDari?: string;
    forkDariInduk?: boolean;
  } = {},
) {
  const proses = new ProsesPalsu();
  const tangkapan: TangkapanSpawn = { args: [], env: {} };
  const spawnFn: FungsiSpawnChatClaude = (perintah, args, opsiSpawn) => {
    expect(perintah).toBe("claude");
    tangkapan.args = args;
    tangkapan.env = (opsiSpawn.env ?? {}) as Record<string, string | undefined>;
    tangkapan.cwd = opsiSpawn.cwd;
    return proses.sebagaiProses();
  };
  const events: SessionEvent[] = [];
  const pesan: MessageInfo[] = [];
  const bagian: MessagePart[] = [];
  const sessionStore = {
    saveMessage: async (input: MessageInfo) => {
      pesan.push(input);
    },
    savePart: async (input: MessagePart) => {
      bagian.push(input);
    },
  } as unknown as SessionStorePort;
  const traceContext: TraceContext = { traceId: "trace-uji" as never };
  const sessionId = createSessionId("uji");
  const sesi = new ClaudeChatSesi({
    sessionId,
    folderKerja: "/tmp/fungu",
    model: "claude-haiku-5-5",
    effort: "medium",
    lanjutDari: opsi.lanjutDari,
    forkDariInduk: opsi.forkDariInduk,
    env: {
      CLAUDE_CODE_SOME_VAR: "hapus",
      CLAUDECODE: "1",
      ANTHROPIC_API_KEY: "sk-jangan-dipakai",
      PATH: "/usr/bin",
      ...(opsi.env ?? {}),
    },
    traceContext,
    appendEvent: async (event) => {
      events.push(event);
    },
    sessionStore,
    spawnFn,
  });
  return { proses, tangkapan, events, pesan, bagian, sesi, sessionId };
}

describe("ClaudeChatSesi (T-209)", () => {
  it("memakai --resume --fork-session sekali untuk chat hasil fork (T-234)", () => {
    const { tangkapan, sesi } = siapkan({ lanjutDari: "sesi-induk", forkDariInduk: true });
    expect(tangkapan.args).toContain("--resume");
    expect(tangkapan.args).toContain("sesi-induk");
    expect(tangkapan.args).toContain("--fork-session");
    void sesi.tutup();
  });

  it("tidak memakai --fork-session untuk resume biasa (T-234)", () => {
    const { tangkapan, sesi } = siapkan({ lanjutDari: "sesi-induk" });
    expect(tangkapan.args).toContain("--resume");
    expect(tangkapan.args).not.toContain("--fork-session");
    void sesi.tutup();
  });

  it("menjalankan claude dengan stream-json dan env yang dibersihkan", () => {
    const { tangkapan, sesi } = siapkan();
    expect(tangkapan.args).toContain("-p");
    expect(tangkapan.args).toContain("stream-json");
    expect(tangkapan.args).toContain("--include-partial-messages");
    expect(tangkapan.args).not.toContain("--bare");
    expect(tangkapan.args).toContain("--model");
    expect(tangkapan.args).toContain("claude-haiku-5-5");
    expect(tangkapan.env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(tangkapan.env.CLAUDE_CODE_SOME_VAR).toBeUndefined();
    expect(tangkapan.env.CLAUDECODE).toBeUndefined();
    expect(tangkapan.env.PATH).toBe("/usr/bin");
    void sesi.tutup();
  });

  it("mengubah giliran menjadi TurnStarted, teks bertahap, dan TurnComplete", async () => {
    const { proses, events, pesan, bagian, sesi, sessionId } = siapkan();
    const admission = sesi.admitPrompt("halo", {
      inputId: "input-1",
      traceContext: { traceId: "trace-uji" as never },
    });
    expect(admission.kind).toBe("started");
    expect(proses.stdinTulis[0]).toBe(
      `${JSON.stringify({ type: "user", message: { role: "user", content: "halo" } })}\n`,
    );

    proses.kirimBaris(
      JSON.stringify({
        type: "stream_event",
        event: { type: "content_block_delta", delta: { type: "text_delta", text: "Hai " } },
      }),
    );
    proses.kirimBaris(
      JSON.stringify({
        type: "stream_event",
        event: { type: "content_block_delta", delta: { type: "text_delta", text: "dunia" } },
      }),
    );
    proses.kirimBaris(
      JSON.stringify({
        type: "result",
        subtype: "success",
        is_error: false,
        stop_reason: "end_turn",
        total_cost_usd: 0.002,
      }),
    );

    const hasil = await admission.completion;
    expect(hasil.response).toBe("Hai dunia");
    expect(hasil.turnId).toBe(admission.turnId);

    const jenis = events.map((event) => event.type);
    expect(jenis[0]).toBe(SessionEventType.TurnStarted);
    expect(jenis).toContain(SessionEventType.ModelStreaming);
    expect(jenis.at(-1)).toBe(SessionEventType.TurnComplete);
    const started = events.find((event) => event.type === SessionEventType.TurnStarted);
    expect((started?.payload as { inputId?: string }).inputId).toBe("input-1");
    expect((started?.payload as { messageId?: string }).messageId).toBeTruthy();
    const streaming = events.filter((event) => event.type === SessionEventType.ModelStreaming);
    expect(streaming[0]?.payload).toMatchObject({ kind: "text_start" });
    expect(streaming.some((e) => (e.payload as { delta?: string }).delta === "Hai ")).toBe(true);
    expect(streaming.at(-1)?.payload).toMatchObject({ kind: "text_end", done: true });

    expect(pesan.map((p) => p.role)).toEqual(["user", "assistant"]);
    expect(pesan[1]?.sessionID).toBe(sessionId);
    expect(bagian.some((b) => b.type === "text" && b.text === "Hai dunia")).toBe(true);
    void sesi.tutup();
  });

  it("menampilkan thinking sebagai reasoning stream", async () => {
    const { proses, events, sesi } = siapkan();
    const admission = sesi.admitPrompt("pikir", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.kirimBaris(
      JSON.stringify({
        type: "stream_event",
        event: {
          type: "content_block_delta",
          delta: { type: "thinking_delta", thinking: "sedang berpikir" },
        },
      }),
    );
    proses.kirimBaris(JSON.stringify({ type: "result", subtype: "success", is_error: false }));
    await admission.completion;
    const reasoning = events.filter(
      (event) =>
        event.type === SessionEventType.ModelStreaming &&
        String((event.payload as { kind?: string }).kind ?? "").startsWith("reasoning"),
    );
    expect(reasoning.length).toBeGreaterThanOrEqual(2);
    void sesi.tutup();
  });

  it("mengirim interrupt tanpa mematikan proses", () => {
    const { proses, sesi } = siapkan();
    void sesi.admitPrompt("jalan", { traceContext: { traceId: "trace-uji" as never } });
    sesi.hentikanGiliran();
    const interrupt = proses.stdinTulis.find((t) => t.includes('"interrupt"'));
    expect(interrupt).toContain("control_request");
    expect(sesi.hidup).toBe(true);
    void sesi.tutup();
  });

  it("menutup giliran saat proses mati di tengah jalan", async () => {
    const { proses, events, sesi } = siapkan();
    const admission = sesi.admitPrompt("halo", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.keluar(1, null);
    const hasil = await admission.completion;
    expect(hasil.response).toContain("kode keluar 1");
    const complete = events.find((e) => e.type === SessionEventType.TurnComplete);
    expect((complete?.payload as { resultType?: string }).resultType).toBe(
      "error_during_execution",
    );
  });

  it("merekam session_id Claude untuk resume", () => {
    const { proses, sesi } = siapkan();
    const onSesiClaude = vi.fn();
    void sesi.tutup();
    expect(onSesiClaude).not.toHaveBeenCalled();
    // Sesi baru supaya callback bisa dipasang sejak konstruksi.
    const proses2 = new ProsesPalsu();
    const sesi2 = new ClaudeChatSesi({
      sessionId: createSessionId("uji2"),
      folderKerja: "/tmp/fungu",
      traceContext: { traceId: "trace-uji" as never },
      appendEvent: async () => undefined,
      spawnFn: () => proses2.sebagaiProses(),
      onSesiClaude,
    });
    proses2.kirimBaris(
      JSON.stringify({ type: "system", subtype: "init", session_id: "sesi-claude-123" }),
    );
    expect(onSesiClaude).toHaveBeenCalledWith("sesi-claude-123");
    expect(sesi2.sessionIdClaude).toBe("sesi-claude-123");
    void sesi2.tutup();
  });

  it("mengubah tool_use/tool_result menjadi kartu tool dan tool part", async () => {
    const { proses, events, bagian, sesi } = siapkan();
    const admission = sesi.admitPrompt("baca berkas", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.kirimBaris(
      JSON.stringify({
        type: "assistant",
        message: {
          role: "assistant",
          content: [
            {
              type: "tool_use",
              id: "toolu_baca",
              name: "Read",
              input: { file_path: "/tmp/a.txt" },
            },
          ],
        },
      }),
    );
    proses.kirimBaris(
      JSON.stringify({
        type: "user",
        message: {
          role: "user",
          content: [{ type: "tool_result", tool_use_id: "toolu_baca", content: "isi berkas" }],
        },
      }),
    );
    proses.kirimBaris(JSON.stringify({ type: "result", subtype: "success", is_error: false }));
    await admission.completion;

    const scheduled = events.find((e) => e.type === SessionEventType.ToolCallScheduled);
    expect(scheduled?.payload).toMatchObject({ toolName: "Read" });
    expect(
      (scheduled?.payload as { schedule?: { executionOrder: string[] } }).schedule?.executionOrder,
    ).toHaveLength(1);
    const started = events.find((e) => e.type === SessionEventType.ToolCallStarted);
    expect(started?.payload).toMatchObject({ readOnly: true });
    const selesai = events.find((e) => e.type === SessionEventType.ToolCallResult);
    expect(selesai?.payload).toMatchObject({ result: { success: true, content: "isi berkas" } });
    expect(bagian.some((b) => b.type === "tool" && String(b.callID).includes("toolu_baca"))).toBe(
      true,
    );
    void sesi.tutup();
  });

  it("tidak menampilkan isi diff Write sebelum izin diberikan", async () => {
    const { proses, events, sesi } = siapkan();
    const admission = sesi.admitPrompt("tulis berkas", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.kirimBaris(
      JSON.stringify({
        type: "assistant",
        message: {
          role: "assistant",
          content: [
            {
              type: "tool_use",
              id: "toolu_tulis",
              name: "Write",
              input: { file_path: "/tmp/a.txt", content: "isi rahasia" },
            },
          ],
        },
      }),
    );
    proses.kirimBaris(JSON.stringify({ type: "result", subtype: "success", is_error: false }));
    await admission.completion;
    const scheduled = events.find((e) => e.type === SessionEventType.ToolCallScheduled);
    expect(JSON.stringify(scheduled?.payload)).not.toContain("isi rahasia");
    void sesi.tutup();
  });

  it("menjembatani can_use_tool ke dialog izin lalu menjawab lewat stdin", async () => {
    const { proses, events, sesi } = siapkan();
    const admission = sesi.admitPrompt("tulis berkas", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.kirimBaris(
      JSON.stringify({
        type: "control_request",
        request_id: "req-iz-1",
        request: {
          subtype: "can_use_tool",
          tool_name: "Write",
          tool_use_id: "toolu_iz",
          input: { file_path: "/tmp/a.txt" },
          description: "Tulis berkas",
        },
      }),
    );
    await new Promise((selesai) => setImmediate(selesai));
    const diminta = events.find((e) => e.type === SessionEventType.PermissionRequested);
    expect(diminta?.payload).toMatchObject({ toolName: "Write", requestId: "claude:req-iz-1" });
    const interactionId = (diminta?.payload as { requestId: string }).requestId;
    expect(jawabIzinClaude(interactionId, { optionId: "allowOnce" })).toBe(true);
    const jawaban = proses.stdinTulis.find((t) => t.includes('"control_response"'));
    expect(jawaban).toContain('"behavior":"allow"');
    expect(jawaban).toContain('"request_id":"req-iz-1"');
    await new Promise((selesai) => setImmediate(selesai));
    expect(events.some((e) => e.type === SessionEventType.PermissionResolved)).toBe(true);
    proses.kirimBaris(JSON.stringify({ type: "result", subtype: "success", is_error: false }));
    await admission.completion;
    void sesi.tutup();
  });

  it("meneruskan penolakan izin ke CLI dan menutup dialog", async () => {
    const { proses, events, sesi } = siapkan();
    const admission = sesi.admitPrompt("tulis berkas", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.kirimBaris(
      JSON.stringify({
        type: "control_request",
        request_id: "req-iz-2",
        request: { subtype: "can_use_tool", tool_name: "Bash", input: {} },
      }),
    );
    await new Promise((selesai) => setImmediate(selesai));
    const diminta = events.find((e) => e.type === SessionEventType.PermissionRequested);
    const interactionId = (diminta?.payload as { requestId: string }).requestId;
    expect(jawabIzinClaude(interactionId, { action: "decline", freeText: "Jangan" })).toBe(true);
    const jawaban = proses.stdinTulis.find((t) => t.includes('"control_response"'));
    expect(jawaban).toContain('"behavior":"deny"');
    expect(jawaban).toContain("Jangan");
    await new Promise((selesai) => setImmediate(selesai));
    expect(events.some((e) => e.type === SessionEventType.PermissionDenied)).toBe(true);
    proses.kirimBaris(JSON.stringify({ type: "result", subtype: "success", is_error: false }));
    await admission.completion;
    void sesi.tutup();
  });

  it("membalas permintaan kontrol yang belum didukung agar CLI tidak menggantung", () => {
    const { proses, sesi } = siapkan();
    void sesi.admitPrompt("halo", { traceContext: { traceId: "trace-uji" as never } });
    proses.kirimBaris(
      JSON.stringify({
        type: "control_request",
        request_id: "req-lain",
        request: { subtype: "jenis_tak_dikenal" },
      }),
    );
    const jawaban = proses.stdinTulis.find((t) => t.includes('"control_response"'));
    expect(jawaban).toContain('"subtype":"error"');
    void sesi.tutup();
  });

  it("mengirim set_model dan effort baru di tengah sesi", async () => {
    const { proses, sesi } = siapkan();
    const pertama = sesi.admitPrompt("halo", {
      traceContext: { traceId: "trace-uji" as never },
      model: "claude-haiku-5-5",
      effort: "low",
    });
    proses.kirimBaris(JSON.stringify({ type: "result", subtype: "success", is_error: false }));
    await pertama.completion;

    const kedua = sesi.admitPrompt("halo lagi", {
      traceContext: { traceId: "trace-uji" as never },
      model: "claude-sonnet-5-5",
      effort: "medium",
    });
    const setModel = proses.stdinTulis.filter((t) => t.includes('"set_model"')).at(-1);
    const setEffort = proses.stdinTulis.filter((t) => t.includes('"apply_flag_settings"')).at(-1);
    expect(setModel).toContain('"model":"claude-sonnet-5-5"');
    expect(setEffort).toContain('"effortLevel":"medium"');
    proses.kirimBaris(JSON.stringify({ type: "result", subtype: "success", is_error: false }));
    await kedua.completion;
    void sesi.tutup();
  });

  it("memetakan hook CLI dan penanda compact ke transcript", async () => {
    const { proses, events, sesi } = siapkan();
    const admission = sesi.admitPrompt("halo", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.kirimBaris(
      JSON.stringify({ type: "system", subtype: "hook_started", hook_id: "hook-1" }),
    );
    proses.kirimBaris(
      JSON.stringify({ type: "system", subtype: "hook_response", hook_id: "hook-1" }),
    );
    proses.kirimBaris(JSON.stringify({ type: "system", subtype: "compact_boundary" }));
    proses.kirimBaris(JSON.stringify({ type: "result", subtype: "success", is_error: false }));
    await admission.completion;
    expect(events.some((e) => e.type === SessionEventType.HookRunStarted)).toBe(true);
    expect(events.some((e) => e.type === SessionEventType.HookRunCompleted)).toBe(true);
    const penanda = events
      .filter((e) => e.type === SessionEventType.ModelStreaming)
      .map((e) => (e.payload as { delta?: string }).delta ?? "")
      .join("");
    expect(penanda).toContain("[Pesan CLI belum dikenal: system/compact_boundary]");
    void sesi.tutup();
  });

  it("menampilkan dialog elicitation MCP dan menjawabnya", async () => {
    const { proses, events, sesi } = siapkan();
    const admission = sesi.admitPrompt("halo", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.kirimBaris(
      JSON.stringify({
        type: "control_request",
        request_id: "req-elisitasi",
        request: { subtype: "elicitation", message: "Isi nama Anda" },
      }),
    );
    await new Promise((selesai) => setImmediate(selesai));
    const diminta = events.find((e) => e.type === SessionEventType.PermissionRequested);
    expect(diminta?.payload).toMatchObject({ toolName: "McpElicitation", reason: "Isi nama Anda" });
    const interactionId = (diminta?.payload as { requestId: string }).requestId;
    expect(jawabIzinClaude(interactionId, { content: { nama: "Fungu" } })).toBe(true);
    const jawaban = proses.stdinTulis.find((t) => t.includes('"control_response"'));
    expect(jawaban).toContain('"behavior":"allow"');
    expect(jawaban).toContain('"nama":"Fungu"');
    proses.kirimBaris(JSON.stringify({ type: "result", subtype: "success", is_error: false }));
    await admission.completion;
    void sesi.tutup();
  });

  it("mengirim lampiran sebagai blok konten stream-json", async () => {
    const { proses, sesi } = siapkan();
    void sesi.admitPrompt("lihat", {
      traceContext: { traceId: "trace-uji" as never },
      lampiran: [
        {
          type: "image",
          mimeType: "image/png",
          content: "data:image/png;base64,QUJD",
        },
      ],
    });
    const baris = proses.stdinTulis[0];
    expect(baris).toContain('"type":"image"');
    expect(baris).toContain('"data":"QUJD"');
    void sesi.tutup();
  });

  it("memancarkan usage ke ModelComplete", async () => {
    const { proses, events, sesi } = siapkan();
    const admission = sesi.admitPrompt("halo", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.kirimBaris(
      JSON.stringify({
        type: "result",
        subtype: "success",
        is_error: false,
        usage: { input_tokens: 100, output_tokens: 20 },
      }),
    );
    await admission.completion;
    const selesai = events.find((e) => e.type === SessionEventType.ModelComplete);
    expect(selesai?.payload).toMatchObject({
      usage: { inputTokens: 100, outputTokens: 20, totalTokens: 120 },
    });
    void sesi.tutup();
  });

  it("mengubah galat login menjadi TurnError berkode", async () => {
    const { proses, events, sesi } = siapkan();
    const admission = sesi.admitPrompt("halo", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.kirimBaris(
      JSON.stringify({
        type: "result",
        subtype: "success",
        is_error: true,
        result: "Failed to authenticate: OAuth session expired",
      }),
    );
    await admission.completion;
    const galat = events.find((e) => e.type === SessionEventType.TurnError);
    expect(galat?.payload).toMatchObject({
      error: { code: "fungu.claude.loginExpired" },
    });
    expect((galat?.payload as { error: { message: string } }).error.message).toContain(
      "login ulang",
    );
    void sesi.tutup();
  });

  it("memetakan Task/Agent menjadi siklus hidup subagent", async () => {
    const { proses, events, sesi } = siapkan();
    const admission = sesi.admitPrompt("jalankan agen", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.kirimBaris(
      JSON.stringify({
        type: "assistant",
        message: {
          role: "assistant",
          content: [
            {
              type: "tool_use",
              id: "toolu_agent",
              name: "Task",
              input: { description: "Cari data" },
            },
          ],
        },
      }),
    );
    proses.kirimBaris(
      JSON.stringify({
        type: "assistant",
        message: { role: "user", content: "sedang bekerja" },
        parent_tool_use_id: "toolu_agent",
      }),
    );
    proses.kirimBaris(
      JSON.stringify({
        type: "user",
        message: {
          role: "user",
          content: [{ type: "tool_result", tool_use_id: "toolu_agent", content: "selesai" }],
        },
      }),
    );
    proses.kirimBaris(JSON.stringify({ type: "result", subtype: "success", is_error: false }));
    await admission.completion;
    expect(events.some((e) => e.type === SessionEventType.SubagentSpawned)).toBe(true);
    expect(
      events.some(
        (e) =>
          e.type === SessionEventType.SubagentMessage &&
          (e.payload as { text?: string }).text === "sedang bekerja",
      ),
    ).toBe(true);
    const dihentikan = events.find((e) => e.type === SessionEventType.SubagentStopped);
    expect(dihentikan?.payload).toMatchObject({ status: "success" });
    void sesi.tutup();
  });

  it("menampilkan dialog pertanyaan AskUserQuestion dan mengirim jawabannya", async () => {
    const { proses, events, sesi } = siapkan();
    const admission = sesi.admitPrompt("tanya", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.kirimBaris(
      JSON.stringify({
        type: "assistant",
        message: {
          role: "assistant",
          content: [
            {
              type: "tool_use",
              id: "toolu_tanya",
              name: "AskUserQuestion",
              input: { questions: [{ question: "Pilih warna?" }] },
            },
          ],
        },
      }),
    );
    await new Promise((selesai) => setImmediate(selesai));
    const diminta = events.find((e) => e.type === SessionEventType.PermissionRequested);
    expect(diminta?.payload).toMatchObject({
      toolName: "AskUserQuestion",
      reason: "Pilih warna?",
    });
    const interactionId = (diminta?.payload as { requestId: string }).requestId;
    expect(jawabIzinClaude(interactionId, { content: { jawaban: "biru" } })).toBe(true);
    const hasil = proses.stdinTulis.find((t) => t.includes('"tool_result"'));
    expect(hasil).toContain('"tool_use_id":"toolu_tanya"');
    expect(hasil).toContain("biru");
    proses.kirimBaris(JSON.stringify({ type: "result", subtype: "success", is_error: false }));
    await admission.completion;
    void sesi.tutup();
  });

  it("meneruskan TodoWrite supaya proyeksi membuat PlanState", async () => {
    const { proses, events, sesi } = siapkan();
    const admission = sesi.admitPrompt("atur rencana", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.kirimBaris(
      JSON.stringify({
        type: "assistant",
        message: {
          role: "assistant",
          content: [
            {
              type: "tool_use",
              id: "toolu_todo",
              name: "TodoWrite",
              input: {
                todos: [
                  { content: "Kerjakan A", status: "in_progress" },
                  { content: "Kerjakan B", status: "pending" },
                ],
              },
            },
          ],
        },
      }),
    );
    proses.kirimBaris(JSON.stringify({ type: "result", subtype: "success", is_error: false }));
    await admission.completion;
    const scheduled = events.find((e) => e.type === SessionEventType.ToolCallScheduled);
    expect(scheduled?.payload).toMatchObject({ toolName: "TodoWrite" });
    expect((scheduled?.payload as { input: { todos: unknown[] } }).input.todos).toHaveLength(2);
    void sesi.tutup();
  });

  it("menampilkan dialog persetujuan untuk ExitPlanMode", async () => {
    const { proses, events, sesi } = siapkan();
    const admission = sesi.admitPrompt("jalankan rencana", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.kirimBaris(
      JSON.stringify({
        type: "assistant",
        message: {
          role: "assistant",
          content: [{ type: "tool_use", id: "toolu_plan", name: "ExitPlanMode", input: {} }],
        },
      }),
    );
    await new Promise((selesai) => setImmediate(selesai));
    const diminta = events.find((e) => e.type === SessionEventType.PermissionRequested);
    expect(diminta?.payload).toMatchObject({ toolName: "ExitPlanMode" });
    const interactionId = (diminta?.payload as { requestId: string }).requestId;
    expect(jawabIzinClaude(interactionId, { action: "accept" })).toBe(true);
    await new Promise((selesai) => setImmediate(selesai));
    expect(events.some((e) => e.type === SessionEventType.PermissionResolved)).toBe(true);
    proses.kirimBaris(JSON.stringify({ type: "result", subtype: "success", is_error: false }));
    await admission.completion;
    void sesi.tutup();
  });

  it("menampilkan pesan CLI yang belum dikenal sebagai kartu cadangan", async () => {
    const { proses, events, sesi } = siapkan();
    const admission = sesi.admitPrompt("halo", {
      traceContext: { traceId: "trace-uji" as never },
    });
    proses.kirimBaris(JSON.stringify({ type: "prompt_suggestion", suggestions: ["x"] }));
    proses.kirimBaris(JSON.stringify({ type: "jenis_baru", detail: "apa" }));
    proses.kirimBaris(JSON.stringify({ type: "result", subtype: "success", is_error: false }));
    await admission.completion;
    const delta = events
      .filter((e) => e.type === SessionEventType.ModelStreaming)
      .map((e) => (e.payload as { delta?: string }).delta ?? "")
      .join("");
    expect(delta).toContain("[Pesan CLI belum dikenal: jenis_baru]");
    expect(delta).not.toContain("prompt_suggestion");
    void sesi.tutup();
  });
});
