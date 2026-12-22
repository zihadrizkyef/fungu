// C8 (docs/fungu/claude-sebagai-model.md, "Cache prompt lintas giliran pengguna"): isi pesan user pertama proses
// `claude` baru harus STABIL SEBAGAI PREFIKS dari giliran ke giliran supaya cache prompt Anthropic cocok.
// Tes ini membuktikan sifat bentuknya (urutan blok, byte identik, jumlah blok) tanpa login dan tanpa panggilan nyata.
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import {
  ClaudeAgentLanguageModel,
  ClaudeAgentSessionRegistry,
  type LanguageModelV3CallOptions,
  type LanguageModelV3StreamPart,
} from "../src/model/claude-agent/index.js";
import { buildFreshContent, splitPrompt } from "../src/model/claude-agent/convert-to-claude-prompt.js";
import {
  FakeClaude,
  type FakeScript,
  fakeDependencies,
  initMessage,
  resultSuccess,
  textReply,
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

const textsOf = (conversation: readonly Message[]): string[] =>
  (buildFreshContent(conversation) as Array<{ type: string; text?: string }>).map((block) =>
    block.type === "text" ? (block.text ?? "") : `<${block.type}>`,
  );

type Block = { type: string; text?: string; cache_control?: unknown };
const withoutCachePoint = (content: unknown) =>
  (content as Block[]).map(({ cache_control: _point, ...block }) => block);
/** Teks blok yang membawa titik cache. */
const cachePoints = (conversation: readonly Message[]) =>
  (buildFreshContent(conversation) as Block[]).filter((block) => block.cache_control);

/** Konteks awal ZCode (Environment, daftar skill, tanggal...) sebagai pesan user, seperti di sesi nyata. */
const CONTEXT = [user("# Environment\nrepo"), user("Skills:\n- a\n- b"), user("Today's date is 2026-12-21.")];

describe("C8: bentuk isi proses baru stabil sebagai prefiks", () => {
  it("giliran N+1 diawali persis blok giliran N dan hanya menambah balasan assistant + pesan user baru", () => {
    const turn1: Message[] = [...CONTEXT, user("q1")];
    const turn2: Message[] = [...turn1, assistant("a1"), user("q2")];
    const turn3: Message[] = [...turn2, ...toolStep("t1", "FILE-ONE"), assistant("a2"), user("q3")];
    const [one, two, three] = [textsOf(turn1), textsOf(turn2), textsOf(turn3)];

    expect(one).toHaveLength(1 + CONTEXT.length + 1); // blok pembuka + satu blok per pesan
    expect(two.slice(0, one.length)).toEqual(one);
    expect(two.slice(one.length)).toEqual(["[assistant]\na1", "[user]\nq2"]);
    expect(three.slice(0, two.length)).toEqual(two);
    // Tool call, hasil tool, dan balasan akhir giliran itu satu blok; lalu pesan user baru.
    expect(three.slice(two.length)).toHaveLength(2);
    expect(three.at(-1)).toBe("[user]\nq3");
  });

  it("satu giliran dengan puluhan langkah tool tetap hanya satu blok (batas telusur ~20 blok cache)", () => {
    const steps = Array.from({ length: 40 }, (_, index) => toolStep(`t${index}`, `out ${index}`)).flat();
    const before = textsOf([...CONTEXT, user("q1")]);
    const after = textsOf([...CONTEXT, user("q1"), ...steps, assistant("done"), user("q2")]);
    expect(after.length - before.length).toBe(2);
  });

  it("pesan user terakhir berlabel sama dengan saat menjadi riwayat (byte identik)", () => {
    const asLast = textsOf([...CONTEXT, user("q1")]).at(-1);
    const asHistory = textsOf([...CONTEXT, user("q1"), assistant("a1"), user("q2")]).at(-3);
    expect(asLast).toBe("[user]\nq1");
    expect(asHistory).toBe(asLast);
  });

  it("blok pembuka konstan: tidak bergantung pada riwayat", () => {
    expect(textsOf([...CONTEXT, user("x")])[0]).toBe(textsOf([user("lain"), assistant("y"), user("z")])[0]);
  });

  it("satu pesan user tanpa riwayat (judul, verifier, probe) tetap mentah, tanpa label dan blok pembuka", () => {
    expect(buildFreshContent([user("buat judul")])).toEqual([{ type: "text", text: "buat judul" }]);
  });

  it("gambar user terakhir tetap blok gambar; di riwayat menjadi catatan teks (prefiks putus hanya di pesan itu)", () => {
    const withImage = {
      role: "user",
      content: [
        { type: "text", text: "lihat" },
        { type: "file", mediaType: "image/png", data: new Uint8Array([1, 2, 3]), filename: "a.png" },
      ],
    } as Message;
    const asLast = buildFreshContent([...CONTEXT, withImage]) as Array<{ type: string; text?: string }>;
    expect(asLast.slice(-2).map((block) => block.type)).toEqual(["text", "image"]);
    expect(asLast.at(-2)!.text).toBe("[user]\nlihat");
    const later = textsOf([...CONTEXT, withImage, assistant("ok"), user("lanjut")]);
    expect(later.at(-3)).toBe("[user]\nlihat\n[attachment omitted: a.png]");
    // Blok sebelum pesan bergambar tetap prefiks yang sama.
    expect(later.slice(0, asLast.length - 2)).toEqual(
      asLast.slice(0, -2).map((block) => block.text),
    );
  });

  it("riwayat yang berakhir di hasil tool (restart tengah putaran) ditutup catatan lanjut", () => {
    const content = textsOf([...CONTEXT, user("q1"), ...toolStep("t1", "OUT")]);
    expect(content.at(-1)).toBe("Continue from the transcript above.");
    expect(content.at(-2)).toContain("[tool result for read_file (id t1)]\nOUT");
  });

  it("pesan system di awal masuk systemPrompt, bukan blok isi", () => {
    const { system, conversation } = splitPrompt([
      { role: "system", content: "be brief" } as Message,
      ...CONTEXT,
      user("q1"),
    ]);
    expect(system).toBe("be brief");
    expect(textsOf(conversation).join("\n")).not.toContain("be brief");
  });
});

describe("C8: model: giliran pengguna berurutan membangun proses baru dengan prefiks yang sama", () => {
  const plain = (text: string): FakeScript =>
    async function* () {
      yield initMessage();
      yield* textReply("msg", text);
      yield resultSuccess(text);
    };
  const drain = async (stream: ReadableStream<LanguageModelV3StreamPart>) => {
    const reader = stream.getReader();
    while (!(await reader.read()).done);
  };

  it("proses tidak dipakai ulang lintas giliran (ZCode pemilik riwayat), tetapi system dan prefiks blok identik", async () => {
    const fake = new FakeClaude([plain("a1"), plain("a2")]);
    const sessions = new ClaudeAgentSessionRegistry();
    const model = new ClaudeAgentLanguageModel("sonnet", fakeDependencies(fake, { sessions }));
    const system = { role: "system", content: "stable system" } as Message;
    const turn1: Message[] = [system, ...CONTEXT, user("q1")];
    await drain((await model.doStream({ prompt: turn1 })).stream);
    await drain((await model.doStream({ prompt: [...turn1, assistant("a1"), user("q2")] })).stream);

    expect(sessions.stats).toMatchObject({ starts: 2, continuations: 0 });
    const [first, second] = fake.runs;
    expect(second!.options.systemPrompt).toBe(first!.options.systemPrompt);
    const a = withoutCachePoint(first!.firstContent);
    const b = withoutCachePoint(second!.firstContent);
    expect(b.slice(0, a.length)).toEqual(a);
    expect(b).toHaveLength(a.length + 2);
  });
});

describe("C10: titik cache Fungu di blok terakhir yang tetap", () => {
  const POINT = { type: "ephemeral", ttl: "1h" };

  it("tepat satu titik, di pesan user terakhir", () => {
    const turn2 = [...CONTEXT, user("q1"), ...toolStep("t1", "OUT"), assistant("a1"), user("q2")];
    expect(cachePoints(turn2)).toEqual([{ type: "text", text: "[user]\nq2", cache_control: POINT }]);
  });

  it("pesan terakhir bergambar: titik di blok sebelumnya, karena gambar berubah bentuk di riwayat", () => {
    const withImage = {
      role: "user",
      content: [
        { type: "text", text: "lihat" },
        { type: "file", mediaType: "image/png", data: new Uint8Array([1]), filename: "a.png" },
      ],
    } as Message;
    expect(cachePoints([...CONTEXT, user("q1"), assistant("a1"), withImage])).toEqual([
      { type: "text", text: "[assistant]\na1", cache_control: POINT },
    ]);
  });

  it("restart tengah putaran: titik di pesan user, bukan di rentetan tool yang masih bertambah", () => {
    expect(cachePoints([...CONTEXT, user("q1"), ...toolStep("t1", "OUT")])).toEqual([
      { type: "text", text: "[user]\nq1", cache_control: POINT },
    ]);
  });

  it("satu pesan tanpa riwayat tidak ditandai", () => {
    expect(cachePoints([user("buat judul")])).toEqual([]);
  });

  it("semua titik cache `claude` dipaksa 1 jam dan judul otomatis mati", async () => {
    const fake = new FakeClaude([
      async function* () {
        yield initMessage();
        yield* textReply("msg", "ok");
        yield resultSuccess("ok");
      },
    ]);
    const model = new ClaudeAgentLanguageModel(
      "sonnet",
      fakeDependencies(fake, { env: { PATH: "/bin", FORCE_PROMPT_CACHING_5M: "1" } }),
    );
    const reader = (await model.doStream({ prompt: [...CONTEXT, user("q1")] })).stream.getReader();
    while (!(await reader.read()).done);
    const { env, title } = fake.runs[0]!.options;
    expect(env).toMatchObject({ ENABLE_PROMPT_CACHING_1H: "1" });
    expect(env).not.toHaveProperty("FORCE_PROMPT_CACHING_5M");
    expect(title).toBeTruthy();
  });
});

// Run nyata: FUNGU_CLAUDE_AGENT_LIVE=1, butuh `claude` yang sudah login. Memakai kuota langganan (sekitar 20K token).
// Default Sonnet karena hanya model itu yang diketahui menerima pesan "# Environment" di ekor (Haiku tidak).
describe.skipIf(process.env.FUNGU_CLAUDE_AGENT_LIVE !== "1")("C10 live: cache terbaca lintas giliran", () => {
  it("giliran 2 dan 3 membaca prefiks giliran sebelumnya, juga dengan putaran tool", { timeout: 180_000 }, async () => {
    const sessions = new ClaudeAgentSessionRegistry();
    const model = new ClaudeAgentLanguageModel(process.env.FUNGU_CLAUDE_AGENT_LIVE_MODEL ?? "sonnet", {
      sessions,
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
          for (const call of calls) history.push(...toolStep(call.toolCallId, `content ${call.toolCallId}`));
        }
      }
    } finally {
      sessions.stopAll();
      process.stdout.write(`[claude-agent-cache] ${JSON.stringify(rows)}\n`);
    }
    const [first, second, third] = [1, 2, 3].map((turn) => rows.find((row) => row.turn === turn)!);
    // Yang ditulis di awal giliran hanya lalu lintas giliran sebelumnya, bukan riwayat.
    expect(second!.read).toBeGreaterThan((first!.read + first!.write) * 0.9);
    expect(second!.write).toBeLessThan(2_000);
    expect(third!.read).toBeGreaterThan(second!.read);
    expect(third!.write).toBeLessThan(2_000);
  });
});
