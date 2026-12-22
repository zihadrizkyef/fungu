// C11 (docs/fungu/claude-sebagai-model.md, "Sesi `claude` disimpan dan dilanjutkan"): giliran berikutnya
// meneruskan sesi `claude` yang disimpan dan hanya mengirim pesan yang belum dilihat Claude.
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ClaudeAgentCheckpoints,
  ClaudeAgentLanguageModel,
  ClaudeAgentSessionRegistry,
  type ClaudeAgentMessage,
  type LanguageModelV3CallOptions,
  type LanguageModelV3StreamPart,
} from "../src/model/claude-agent/index.js";
import {
  FakeClaude,
  type FakeScript,
  asSdk,
  fakeDependencies,
  initMessage,
  resultError,
  resultSuccess,
  textReply,
  toolUseReply,
} from "./claude-agent-fakes.js";

type Message = LanguageModelV3CallOptions["prompt"][number];

const user = (text: string) => ({ role: "user", content: [{ type: "text", text }] }) as Message;
const assistant = (text: string) => ({ role: "assistant", content: [{ type: "text", text }] }) as Message;
const toolStep = (id: string, output: string): Message[] => [
  {
    role: "assistant",
    content: [{ type: "tool-call", toolCallId: id, toolName: "read_file", input: { path: `${id}.txt` } }],
  } as Message,
  {
    role: "tool",
    content: [
      { type: "tool-result", toolCallId: id, toolName: "read_file", output: { type: "text", value: output } },
    ],
  } as Message,
];
const TOOLS = [
  { type: "function", name: "read_file", description: "Read", inputSchema: { type: "object" } },
] as unknown as NonNullable<LanguageModelV3CallOptions["tools"]>;
const CONTEXT = [user("# Environment\nrepo"), user("Today's date is 2026-12-22.")];

/** Pesan tiruan milik sesi `claude` tertentu (id sesi bawaan tiruan selalu "s1"). */
const inSession = (sessionId: string, messages: readonly ClaudeAgentMessage[]) =>
  messages.map((message) => asSdk({ ...(message as object), session_id: sessionId }));
const reply = (text: string, sessionId = "s1"): FakeScript =>
  async function* (run) {
    yield initMessage(run.tools.size > 0 ? ["mcp__fungu__read_file"] : []);
    yield* inSession(sessionId, textReply(`msg-${randomUUID()}`, text));
    yield resultSuccess(text);
  };
const missing: FakeScript = async function* () {
  yield asSdk({
    type: "result",
    subtype: "error_during_execution",
    is_error: true,
    errors: ["No conversation found with session ID: s1"],
    usage: {},
  });
};

const read = async (model: ClaudeAgentLanguageModel, prompt: Message[], tools?: typeof TOOLS) => {
  const parts: LanguageModelV3StreamPart[] = [];
  const reader = (await model.doStream({ prompt, ...(tools ? { tools } : {}) })).stream.getReader();
  for (let next = await reader.read(); !next.done; next = await reader.read()) parts.push(next.value);
  return parts;
};
const setup = (scripts: FakeScript[], checkpoints = new ClaudeAgentCheckpoints()) => {
  const fake = new FakeClaude(scripts);
  const sessions = new ClaudeAgentSessionRegistry();
  const dependencies = fakeDependencies(fake, { sessions, checkpoints });
  const model = new ClaudeAgentLanguageModel("sonnet", dependencies);
  const sent = (index: number) =>
    (fake.runs[index]!.firstContent as Array<{ text?: string }>).map((block) => block.text);
  const options = (index: number) => {
    const { resume, forkSession, resumeSessionAt, persistSession } = fake.runs[index]!.options;
    return { resume, forkSession, resumeSessionAt, persistSession };
  };
  return { fake, sessions, model, dependencies, sent, options };
};
const TURN1 = [...CONTEXT, user("q1")];
const TURN2 = [...TURN1, assistant("a1"), user("q2")];

describe("C11: giliran berikutnya meneruskan sesi yang disimpan", () => {
  it("hanya mengirim pesan baru; spasi balasan dan reasoning tidak memutus sesi", async () => {
    const { model, sent, options, sessions, fake } = setup([reply("a 1"), reply("a2")]);
    await read(model, TURN1);
    const shaped = {
      role: "assistant",
      content: [{ type: "reasoning", text: "hm" }, { type: "text", text: "a  1\n" }],
    } as Message;
    await read(model, [...TURN1, shaped, user("q2")]);
    expect(options(0)).toMatchObject({ persistSession: true, resume: undefined });
    expect(sent(0)).toEqual(["# Environment\nrepo", "Today's date is 2026-12-22.", "q1"]);
    expect(options(1)).toMatchObject({ resume: "s1", forkSession: undefined });
    expect(sent(1)).toEqual(["q2"]);
    expect(sessions.stats).toMatchObject({ starts: 2, resumes: 1 });
    // Tanpa titik cache buatan Fungu: titik yang ikut tersimpan bisa melewati batas 4.
    expect(JSON.stringify(fake.runs.map((run) => run.firstContent))).not.toContain("cache_control");
  });

  it("pesan diedit: bercabang di titik sebelum pesan itu", async () => {
    const { model, sent, options } = setup([reply("a1"), reply("a2"), reply("a2b", "s2"), reply("a3")]);
    await read(model, TURN1);
    await read(model, TURN2);
    await read(model, [...TURN1, assistant("a1"), user("q2 diedit")]);
    expect(options(2)).toMatchObject({ resume: "s1", forkSession: true, resumeSessionAt: expect.any(String) });
    expect(sent(2)).toEqual(["q2 diedit"]);
    // Giliran sesudahnya meneruskan cabang itu, bukan sesi lama.
    await read(model, [...TURN1, assistant("a1"), user("q2 diedit"), assistant("a2b"), user("q3")]);
    expect(options(3)).toMatchObject({ resume: "s2", forkSession: undefined });
  });

  it("gambar yang diganti dihitung sebagai perubahan", async () => {
    const image = (byte: number) =>
      ({
        role: "user",
        content: [
          { type: "text", text: "lihat" },
          { type: "file", mediaType: "image/png", data: new Uint8Array([byte]) },
        ],
      }) as Message;
    const { model, options } = setup([reply("a1"), reply("b1"), reply("b2")]);
    await read(model, [...CONTEXT, image(1)]);
    await read(model, [...CONTEXT, image(2), assistant("a1"), user("q2")]);
    expect(options(1).resume).toBeUndefined();
  });

  it("dua request bersamaan dari titik yang sama: yang kedua bercabang", async () => {
    const { model, options } = setup([reply("a1"), reply("x"), reply("y")]);
    await read(model, TURN1);
    await Promise.all([read(model, TURN2), read(model, [...TURN1, assistant("a1"), user("lain")])]);
    expect([options(1), options(2)].filter((option) => option.forkSession)).toHaveLength(1);
    expect([options(1).resume, options(2).resume]).toEqual(["s1", "s1"]);
  });

  it("pesan dari model lain dikirim sebagai susulan berlabel", async () => {
    const { model, sent } = setup([reply("a1"), reply("a3")]);
    await read(model, TURN1);
    await read(model, [...TURN2, ...toolStep("glm1", "ISI"), assistant("jawaban glm"), user("q3")]);
    const content = sent(1);
    expect(content[0]).toContain("continued without you");
    expect(content[1]).toBe("[user]\nq2");
    expect(content[2]).toContain("ISI");
    expect(content[2]).toContain("jawaban glm");
    expect(content.at(-1)).toBe("[user]\nq3");
    expect(content.join()).not.toContain("a1");
  });

  it("riwayat diringkas (compaction): sesi baru", async () => {
    const { model, sent, options } = setup([reply("a1"), reply("a2")]);
    await read(model, TURN1);
    await read(model, [...CONTEXT, user("Ringkasan: ..."), user("q2")]);
    expect(options(1).resume).toBeUndefined();
    expect(sent(1)).toHaveLength(4);
  });

  it("giliran gagal: percobaan berikutnya bercabang dari titik bersih terakhir", async () => {
    const failing: FakeScript = async function* () {
      yield initMessage();
      yield resultError("overloaded");
    };
    const { model, options, sent } = setup([reply("a1"), failing, reply("a2")]);
    await read(model, TURN1);
    await read(model, TURN2);
    await read(model, TURN2);
    expect(options(2)).toMatchObject({ resume: "s1", forkSession: true });
    expect(sent(2)).toEqual(["q2"]);
  });

  it("transkrip hilang: diam-diam mulai sesi baru dengan riwayat penuh", async () => {
    const { model, options, sent } = setup([reply("a1"), missing, reply("a2")]);
    await read(model, TURN1);
    const parts = await read(model, TURN2);
    expect(parts.some((part) => part.type === "error")).toBe(false);
    expect(parts.filter((part) => part.type === "finish")).toHaveLength(1);
    expect(options(1).resume).toBe("s1");
    expect(options(2).resume).toBeUndefined();
    expect(sent(2).join("\n")).toContain("[assistant]\na1");
  });

  it("satu pesan tanpa riwayat dan tanpa tool (judul) tidak disimpan", async () => {
    const { model, options, sent } = setup([reply("judul"), reply("x")]);
    await read(model, [user("buat judul")]);
    await read(model, [user("buat judul"), assistant("judul"), user("lagi")]);
    expect(options(0).persistSession).toBe(false);
    expect(sent(0)).toEqual(["buat judul"]);
    expect(options(1).resume).toBeUndefined();
  });

  it("semua titik cache `claude` dipaksa 1 jam dan judul otomatis mati", async () => {
    const fake = new FakeClaude([reply("ok")]);
    const model = new ClaudeAgentLanguageModel(
      "sonnet",
      fakeDependencies(fake, { env: { PATH: "/bin", FORCE_PROMPT_CACHING_5M: "1" } }),
    );
    await read(model, TURN1);
    const { env, title } = fake.runs[0]!.options;
    expect(env).toMatchObject({ ENABLE_PROMPT_CACHING_1H: "1" });
    expect(env).not.toHaveProperty("FORCE_PROMPT_CACHING_5M");
    expect(title).toBeTruthy();
  });
});

describe("C11: putaran tool", () => {
  const toolTurn: FakeScript = async function* (run) {
    yield initMessage(["mcp__fungu__read_file"]);
    yield* toolUseReply("m1", [{ toolUseId: "t1", mcpName: "mcp__fungu__read_file", input: {} }]);
    await run.callTool("read_file", {}, "t1");
    yield asSdk({
      type: "user",
      parent_tool_use_id: null,
      session_id: "s1",
      uuid: "uuid-hasil-t1",
      message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t1" }] },
    });
    yield* textReply("m2", "selesai");
    yield resultSuccess("selesai");
  };

  it("giliran sesudah putaran tool tidak mengirim ulang hasil tool, walau ZCode sudah memangkasnya", async () => {
    const { model, sent, options, sessions } = setup([toolTurn, reply("a2")]);
    await read(model, TURN1, TOOLS);
    await read(model, [...TURN1, ...toolStep("t1", "ISI BESAR")], TOOLS);
    await read(
      model,
      [...TURN1, ...toolStep("t1", "[dipangkas]"), assistant("selesai"), user("q2")],
      TOOLS,
    );
    expect(sessions.stats).toMatchObject({ starts: 2, continuations: 1, resumes: 1 });
    expect(options(1)).toMatchObject({ resume: "s1", forkSession: undefined });
    expect(sent(1)).toEqual(["q2"]);
  });

  it("dibatalkan sesudah hasil tool: diteruskan dari hasil tool itu, bukan dari awal giliran", async () => {
    const { model, sent, options } = setup([toolTurn, reply("a2")]);
    await read(model, TURN1, TOOLS);
    await read(model, [...TURN1, ...toolStep("t1", "ISI BESAR")], TOOLS);
    // Jawaban terpotong: teksnya tidak sama dengan balasan lengkap yang disimpan.
    await read(model, [...TURN1, ...toolStep("t1", "ISI BESAR"), assistant("sel"), user("ganti")], TOOLS);
    expect(options(1)).toMatchObject({
      resume: "s1",
      forkSession: true,
      resumeSessionAt: "uuid-hasil-t1",
    });
    expect(sent(1).join("\n")).not.toContain("ISI BESAR");
    expect(sent(1).at(-1)).toBe("[user]\nganti");
  });
});

describe("C11: penunjuk di disk", () => {
  it("bertahan setelah aplikasi ditutup dan hanya berisi id, bukan isi percakapan", async () => {
    const directory = await mkdtemp(join(tmpdir(), "fungu-checkpoints-"));
    try {
      const before = setup([reply("a1")], new ClaudeAgentCheckpoints(directory));
      await read(before.model, TURN1);
      expect(await readdir(directory)).toEqual([expect.stringMatching(/^[0-9a-f]{64}\.json$/u)]);
      const after = setup([reply("a2"), reply("x")], new ClaudeAgentCheckpoints(directory));
      await read(after.model, TURN2);
      expect(after.options(0)).toMatchObject({ resume: "s1", forkSession: undefined });
      // Titik yang sudah dipakai tetap tercatat "maju" sesudah aplikasi dibuka lagi.
      const again = setup([reply("y")], new ClaudeAgentCheckpoints(directory));
      await read(again.model, [...TURN1, assistant("a1"), user("lain")]);
      expect(again.options(0)).toMatchObject({ resume: "s1", forkSession: true });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("folder yang tidak bisa ditulis tidak menggagalkan chat", async () => {
    const { model } = setup([reply("a1")], new ClaudeAgentCheckpoints(join(process.execPath, "x")));
    const parts = await read(model, TURN1);
    expect(parts.some((part) => part.type === "error")).toBe(false);
  });
});

// Run nyata: FUNGU_CLAUDE_AGENT_LIVE=1, butuh `claude` yang sudah login. Memakai kuota langganan (sekitar 20K token).
// Default Sonnet karena hanya model itu yang diketahui menerima pesan "# Environment" di ekor (Haiku tidak).
describe.skipIf(process.env.FUNGU_CLAUDE_AGENT_LIVE !== "1")("C11 live: sesi dilanjutkan", () => {
  it("giliran 2 dan 3 membaca prefiks giliran sebelumnya, juga dengan putaran tool", { timeout: 180_000 }, async () => {
    const sessions = new ClaudeAgentSessionRegistry();
    const model = new ClaudeAgentLanguageModel(process.env.FUNGU_CLAUDE_AGENT_LIVE_MODEL ?? "sonnet", {
      sessions,
      checkpoints: new ClaudeAgentCheckpoints(),
      cwd: tmpdir(),
    });
    const tools = [
      {
        type: "function",
        name: "read_file",
        description: "Read a file and return its content.",
        inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
      },
    ] as unknown as NonNullable<LanguageModelV3CallOptions["tools"]>;
    // Hasil tool besar (~4K token): inilah yang dulu ditulis ulang di giliran berikutnya.
    const bigResult = Array.from({ length: 1000 }, (_, index) => `row${index}`).join(" ");
    // Id acak supaya run sebelumnya tidak ikut menghangatkan cache.
    const reference = Array.from({ length: 1500 }, (_, index) => `item${index} value`).join(", ");
    const history: Message[] = [
      { role: "system", content: "You are a terse test assistant." } as Message,
      user(`Reference ${randomUUID()}: ${reference}`),
    ];
    const rows: Array<{ turn: number; step: number; read: number; write: number }> = [];
    try {
      for (const turn of [1, 2, 3]) {
        history.push(user(`Read a${turn}.txt, then b${turn}.txt (one call at a time), then reply with only: ok`));
        for (let step = 1; step <= 6; step++) {
          const parts: LanguageModelV3StreamPart[] = [];
          const reader = (await model.doStream({ prompt: [...history], tools })).stream.getReader();
          for (let next = await reader.read(); !next.done; next = await reader.read()) parts.push(next.value);
          expect(parts.filter((part) => part.type === "error")).toEqual([]);
          const finish = parts.find((part) => part.type === "finish")!;
          const { cacheRead = 0, cacheWrite = 0 } = finish.usage.inputTokens;
          rows.push({ turn, step, read: cacheRead, write: cacheWrite });
          const calls = parts.filter((part) => part.type === "tool-call");
          if (calls.length === 0) {
            history.push(
              assistant(parts.flatMap((part) => (part.type === "text-delta" ? [part.delta] : [])).join("")),
            );
            break;
          }
          for (const call of calls) history.push(...toolStep(call.toolCallId, bigResult));
        }
      }
    } finally {
      sessions.stopAll();
      process.stdout.write(`[claude-agent-cache] ${JSON.stringify(rows)}\n`);
    }
    const [first, second, third] = [1, 2, 3].map((turn) => rows.find((row) => row.turn === turn)!);
    // Yang ditulis di awal giliran hanya lalu lintas giliran sebelumnya, bukan riwayat.
    expect(second!.read).toBeGreaterThan((first!.read + first!.write) * 0.9);
    expect(second!.write).toBeLessThan(1_000);
    expect(third!.read).toBeGreaterThan(second!.read);
    expect(third!.write).toBeLessThan(1_000);
  });

  it("batal sesudah hasil tool dan edit pesan bercabang di sesi asli", { timeout: 120_000 }, async () => {
    const sessions = new ClaudeAgentSessionRegistry();
    const model = new ClaudeAgentLanguageModel(process.env.FUNGU_CLAUDE_AGENT_LIVE_MODEL ?? "sonnet", {
      sessions,
      checkpoints: new ClaudeAgentCheckpoints(),
      cwd: tmpdir(),
    });
    const textOf = (parts: LanguageModelV3StreamPart[]) =>
      parts.flatMap((part) => (part.type === "text-delta" ? [part.delta] : [])).join("");
    try {
      const start = [
        { role: "system", content: "You are a terse test assistant." } as Message,
        user(`Session ${randomUUID()}`),
        user("Read a.txt, then reply with only: ok"),
      ];
      const call = (await read(model, start, TOOLS)).find((part) => part.type === "tool-call")!;
      const afterTool = [...start, ...toolStep(call.toolCallId, "The code word is PERSIMMON.")];
      const done = textOf(await read(model, afterTool, TOOLS));
      // ZCode memangkas hasil tool dan jawabannya terpotong: hanya sesi `claude` yang masih tahu katanya.
      const cancelled = [...start, ...toolStep(call.toolCallId, "[trimmed]"), assistant("Reading")];
      const ask = user("What is the code word in a.txt? One word, do not read again.");
      expect(textOf(await read(model, [...cancelled, ask], TOOLS)).toLowerCase()).toContain("persimmon");
      // Pesan sesudah jawaban pertama diedit: versi lama tidak boleh ikut terbaca.
      const base = [...afterTool, assistant(done)];
      await read(model, [...base, user("My number is 77. Reply with only: ok")], TOOLS);
      const edited = user("Which number did I tell you? Reply with the number, or NONE.");
      expect(textOf(await read(model, [...base, edited], TOOLS))).toContain("NONE");
      expect(sessions.stats).toMatchObject({ starts: 4, resumes: 3 });
    } finally {
      sessions.stopAll();
    }
  });
});
