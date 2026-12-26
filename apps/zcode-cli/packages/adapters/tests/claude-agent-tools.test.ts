// C2 (docs/fungu/claude-sebagai-model.md): `LanguageModel` Claude Agent lengkap, tanpa login.
// Semua memakai `query()` dan `createSdkMcpServer()` tiruan (claude-agent-fakes.ts); urutan pesan
// tiruan mengikuti run nyata `claude` 2.1.335. Tes live opsional ada di claude-agent-language-model.test.ts.
import { describe, expect, it } from "vitest";
import {
  ClaudeAgentLanguageModel,
  ClaudeAgentSessionRegistry,
  CLAUDE_AGENT_TOOL_PREFIX,
  mcpToolName,
  type ClaudeAgentModelDependencies,
  type LanguageModelV3CallOptions,
  type LanguageModelV3StreamPart,
} from "../src/model/claude-agent/index.js";
import {
  buildContent,
  splitPrompt,
  toClaudeToolResult,
} from "../src/model/claude-agent/convert-to-claude-prompt.js";
import {
  FakeClaude,
  type FakeRun,
  type FakeScript,
  fakeDependencies,
  initMessage,
  rateLimitEvent,
  resultError,
  resultSuccess,
  textReply,
  toolUseReply,
} from "./claude-agent-fakes.js";

type Prompt = LanguageModelV3CallOptions["prompt"];
type Tool = NonNullable<LanguageModelV3CallOptions["tools"]>[number];

const READ_SCHEMA = {
  type: "object",
  properties: { path: { type: "string", description: "file path" } },
  required: ["path"],
  additionalProperties: false,
} as const;

const functionTool = (name: string, inputSchema: object = READ_SCHEMA): Tool =>
  ({ type: "function", name, description: `Tool ${name}`, inputSchema }) as Tool;
const userMessage = (text: string) =>
  ({ role: "user", content: [{ type: "text", text }] }) as Prompt[number];
const assistantText = (text: string) =>
  ({ role: "assistant", content: [{ type: "text", text }] }) as Prompt[number];
const assistantToolCalls = (calls: Array<{ id: string; name: string; input: unknown }>) =>
  ({
    role: "assistant",
    content: calls.map((call) => ({
      type: "tool-call",
      toolCallId: call.id,
      toolName: call.name,
      input: call.input,
    })),
  }) as Prompt[number];
const toolResults = (results: Array<{ id: string; name: string; value: string }>) =>
  ({
    role: "tool",
    content: results.map((result) => ({
      type: "tool-result",
      toolCallId: result.id,
      toolName: result.name,
      output: { type: "text", value: result.value },
    })),
  }) as Prompt[number];

async function readAll(
  stream: ReadableStream<LanguageModelV3StreamPart>,
): Promise<LanguageModelV3StreamPart[]> {
  const parts: LanguageModelV3StreamPart[] = [];
  const reader = stream.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) return parts;
    parts.push(value);
  }
}

const textOf = (parts: LanguageModelV3StreamPart[]) =>
  parts.flatMap((part) => (part.type === "text-delta" ? [part.delta] : [])).join("");
const finishOf = (parts: LanguageModelV3StreamPart[]) =>
  parts.find((part) => part.type === "finish") as Extract<LanguageModelV3StreamPart, { type: "finish" }>;

function newModel(fake: FakeClaude, extra: Partial<ClaudeAgentModelDependencies> = {}) {
  const sessions = extra.sessions ?? new ClaudeAgentSessionRegistry();
  const dependencies = fakeDependencies(fake, { sessions, ...extra });
  return { sessions, dependencies, model: new ClaudeAgentLanguageModel("haiku", dependencies) };
}

/** Giliran Claude yang memanggil `read_file` lalu menjawab dari hasilnya. */
const readFileRound: FakeScript = async function* (run: FakeRun) {
  yield initMessage(["mcp__fungu__read_file"]);
  yield* toolUseReply("msg_1", [
    { toolUseId: "toolu_1", mcpName: `${CLAUDE_AGENT_TOOL_PREFIX}read_file`, input: { path: "a.txt" } },
  ]);
  const result = await run.callTool("read_file", { path: "a.txt" }, "toolu_1");
  yield* textReply("msg_2", `file says ${(result.content[0] as { text: string }).text}`);
  yield resultSuccess("done");
};

const plainReply = (text: string, toolNames: string[] = []): FakeScript =>
  async function* () {
    yield initMessage(toolNames);
    yield* textReply("msg_plain", text);
    yield resultSuccess(text);
  };

describe("riwayat multi-giliran dan masukan", () => {
  it("mengirim riwayat sebelum pesan terakhir sebagai transkrip dan system sebagai systemPrompt", async () => {
    const fake = new FakeClaude([plainReply("ok")]);
    const { model } = newModel(fake);
    const { stream } = await model.doStream({
      prompt: [
        { role: "system", content: "be brief" },
        userMessage("what is 2+2?"),
        assistantText("4"),
        userMessage("and 3+3?"),
      ],
    });
    const parts = await readAll(stream);
    expect(textOf(parts)).toBe("ok");
    const run = fake.runs[0]!;
    expect(run.options.systemPrompt).toMatchObject({ prompt: "be brief" });
    // Tanpa sesi tersimpan yang cocok: satu blok berlabel per pesan.
    const blocks = run.firstContent as Array<{ type: string; text: string }>;
    expect(blocks.map((block) => block.text.split("\n")[0])).toEqual([
      expect.stringContaining("The conversation so far follows"),
      "[user]",
      "[assistant]",
      "[user]",
    ]);
    expect(blocks.slice(1).map((block) => block.text)).toEqual([
      "[user]\nwhat is 2+2?",
      "[assistant]\n4",
      "[user]\nand 3+3?",
    ]);
  });

  it("mengirim tool call dan hasilnya di transkrip, tanpa reasoning lama", () => {
    const prompt: Prompt = [
      userMessage("read a.txt"),
      {
        role: "assistant",
        content: [
          { type: "reasoning", text: "secret thoughts" },
          { type: "tool-call", toolCallId: "toolu_9", toolName: "read_file", input: { path: "a.txt" } },
        ],
      } as Prompt[number],
      toolResults([{ id: "toolu_9", name: "read_file", value: "PINEAPPLE" }]),
    ];
    const content = buildContent(splitPrompt(prompt).conversation) as Array<{ text: string }>;
    // Tool call dan hasilnya satu rentetan assistant+tool: satu blok.
    expect(content).toHaveLength(4);
    const transcript = content[2]!.text;
    expect(transcript).toContain("[assistant called tool read_file (id toolu_9)]");
    expect(transcript).toContain('{"path":"a.txt"}');
    expect(transcript).toContain("[tool result for read_file (id toolu_9)]\nPINEAPPLE");
    expect(transcript).not.toContain("secret thoughts");
    expect(content.at(-1)!.text).toBe("Continue from the transcript above.");
  });

  it("meneruskan gambar user sebagai blok base64 dan melewati lampiran non-gambar", () => {
    const prompt: Prompt = [
      {
        role: "user",
        content: [
          { type: "text", text: "look" },
          { type: "file", mediaType: "image/png", data: new Uint8Array([1, 2, 3]) },
          { type: "file", mediaType: "application/pdf", data: "AAAA", filename: "a.pdf" },
        ],
      } as Prompt[number],
    ];
    const content = buildContent(splitPrompt(prompt).conversation);
    expect(content).toEqual([
      { type: "text", text: "look" },
      { type: "image", source: { type: "base64", media_type: "image/png", data: "AQID" } },
      { type: "text", text: "[attachment omitted: a.pdf]" },
    ]);
  });

  it("meminta JSON saja bila responseFormat json", async () => {
    const fake = new FakeClaude([plainReply("{}")]);
    const { model } = newModel(fake);
    await readAll(
      (
        await model.doStream({
          prompt: [userMessage("give json")],
          responseFormat: { type: "json", schema: { type: "object" } },
        })
      ).stream,
    );
    expect(fake.runs[0]!.options.systemPrompt).toMatchObject({
      prompt: expect.stringContaining("single JSON value"),
    });
  });

  it("memberi effort dan thinking ringkas ke SDK, menolak effort tak dikenal, dan meneruskan batas output", async () => {
    const fake = new FakeClaude([plainReply("ok")]);
    const { model } = newModel(fake, { env: { PATH: "/bin", MCP_TOOL_TIMEOUT: "5" } });
    await readAll(
      (
        await model.doStream({
          prompt: [userMessage("hi")],
          maxOutputTokens: 4096,
          providerOptions: { "claude-agent": { effort: "high" } },
        })
      ).stream,
    );
    const options = fake.runs[0]!.options;
    expect(options.effort).toBe("high");
    expect(options.thinking).toMatchObject({ type: "adaptive", display: "summarized" });
    expect(options.env?.CLAUDE_CODE_MAX_OUTPUT_TOKENS).toBe("4096");
    expect(options.env).not.toHaveProperty("MCP_TOOL_TIMEOUT");
    await expect(
      model.doStream({
        prompt: [userMessage("hi")],
        providerOptions: { "claude-agent": { effort: "turbo" } },
      }),
    ).rejects.toThrow(/effort must be one of/);
  });
});

describe("tool ZCode lewat server MCP in-process", () => {
  it("menawarkan hanya tool ZCode dan mematikan tool bawaan Claude", async () => {
    const fake = new FakeClaude([readFileRound]);
    const { model } = newModel(fake);
    const longName = "mcp__weird tool/name".repeat(4);
    const { stream } = await model.doStream({
      prompt: [userMessage("read it")],
      tools: [functionTool("read_file"), functionTool(longName)],
    });
    await readAll(stream);
    const options = fake.runs[0]!.options;
    expect(options.tools).toEqual([]);
    expect(options.permissionMode).toBe("dontAsk");
    expect(options.allowedTools).toEqual([`${CLAUDE_AGENT_TOOL_PREFIX}*`]);
    expect(options.strictMcpConfig).toBe(true);
    expect(options.settingSources).toEqual([]);
    expect(Object.keys(options.mcpServers ?? {})).toEqual(["fungu"]);
    expect(options.maxTurns).toBeUndefined();
    const names = fake.lastServerTools.map((tool) => tool.name);
    expect(names[0]).toBe("read_file");
    expect(names[1]).toBe(mcpToolName(longName));
    expect(names[1]!.length + CLAUDE_AGENT_TOOL_PREFIX.length).toBeLessThanOrEqual(64);
    expect(names[1]).toMatch(/^[a-zA-Z0-9_-]+$/u);
    for (const tool of fake.lastServerTools) expect(tool.annotations).toEqual({ readOnlyHint: false });
  });

  it("memakai skema JSON tool, dan tool bermasalah tetap ditawarkan dengan skema longgar", async () => {
    const fake = new FakeClaude([readFileRound]);
    const { model } = newModel(fake);
    const { stream } = await model.doStream({
      prompt: [userMessage("x")],
      tools: [
        functionTool("read_file"),
        functionTool("exotic", { type: "array", items: { type: "string" } }),
      ],
    });
    await readAll(stream);
    const [read, exotic] = fake.lastServerTools;
    expect(read!.description).toBe("Tool read_file");
    expect(read!.inputSchema).toBeDefined();
    expect(exotic!.description).toContain("Input JSON schema:");
  });

  it("menahan panggilan tool: tool-call ke ZCode, proses diparkir, hasil melanjutkan proses yang sama", async () => {
    const fake = new FakeClaude([readFileRound]);
    const { model, sessions } = newModel(fake);
    const tools = [functionTool("read_file")];

    // Langkah 1: Claude memanggil tool -> tool-call non-providerExecuted + finish(tool-calls).
    const step1 = await readAll(
      (await model.doStream({ prompt: [userMessage("read a.txt")], tools })).stream,
    );
    const call = step1.find((part) => part.type === "tool-call");
    expect(call).toMatchObject({
      toolCallId: "toolu_1",
      toolName: "read_file",
      input: '{"path":"a.txt"}',
    });
    expect(call).not.toHaveProperty("providerExecuted");
    expect(finishOf(step1)).toMatchObject({
      finishReason: { unified: "tool-calls", raw: "tool_use" },
      usage: { inputTokens: { total: 15 }, outputTokens: { total: 9 } },
    });
    expect(sessions.size).toBe(1);
    expect(fake.runs).toHaveLength(1);

    // Langkah 2: ZCode mengeksekusi, lalu memanggil lagi dengan hasilnya.
    const step2 = await readAll(
      (
        await model.doStream({
          prompt: [
            userMessage("read a.txt"),
            assistantToolCalls([{ id: "toolu_1", name: "read_file", input: { path: "a.txt" } }]),
            toolResults([{ id: "toolu_1", name: "read_file", value: "PINEAPPLE" }]),
          ],
          tools,
        })
      ).stream,
    );
    expect(textOf(step2)).toBe("file says PINEAPPLE");
    // Usage per langkah, bukan kumulatif giliran Claude.
    expect(finishOf(step2)).toMatchObject({
      finishReason: { unified: "stop" },
      usage: { inputTokens: { total: 15 }, outputTokens: { total: 7 } },
    });
    expect(step2.some((part) => part.type === "tool-call")).toBe(false);
    // Proses yang sama, tanpa restart; ditutup setelah giliran Claude selesai.
    expect(fake.runs).toHaveLength(1);
    expect(sessions.size).toBe(0);
    expect(sessions.stats).toMatchObject({ starts: 1, continuations: 1, restarts: 0 });
    await fake.runs[0]!.closed;
  });

  it("memberi hasil error tool ke Claude sebagai isError", async () => {
    let seen: { isError?: boolean; text: string } | undefined;
    const script: FakeScript = async function* (run) {
      yield initMessage(["mcp__fungu__read_file"]);
      yield* toolUseReply("msg_1", [
        { toolUseId: "toolu_e", mcpName: `${CLAUDE_AGENT_TOOL_PREFIX}read_file`, input: {} },
      ]);
      const result = await run.callTool("read_file", {}, "toolu_e");
      seen = { isError: result.isError, text: (result.content[0] as { text: string }).text };
      yield* textReply("msg_2", "handled");
      yield resultSuccess("done");
    };
    const fake = new FakeClaude([script]);
    const { model } = newModel(fake);
    const tools = [functionTool("read_file")];
    await readAll((await model.doStream({ prompt: [userMessage("go")], tools })).stream);
    await readAll(
      (
        await model.doStream({
          prompt: [
            userMessage("go"),
            assistantToolCalls([{ id: "toolu_e", name: "read_file", input: {} }]),
            {
              role: "tool",
              content: [
                {
                  type: "tool-result",
                  toolCallId: "toolu_e",
                  toolName: "read_file",
                  output: { type: "execution-denied", reason: "user said no" },
                },
              ],
            } as Prompt[number],
          ],
          tools,
        })
      ).stream,
    );
    expect(seen).toEqual({ isError: true, text: "user said no" });
  });

  it("menyalurkan dua tool paralel: semua hasil dikirim, satu proses", async () => {
    const script: FakeScript = async function* (run) {
      yield initMessage(["mcp__fungu__read_file"]);
      yield* toolUseReply("msg_1", [
        { toolUseId: "toolu_a", mcpName: `${CLAUDE_AGENT_TOOL_PREFIX}read_file`, input: { path: "a" } },
        { toolUseId: "toolu_b", mcpName: `${CLAUDE_AGENT_TOOL_PREFIX}read_file`, input: { path: "b" } },
      ]);
      // `claude` menjalankan tool non-read-only satu per satu.
      const a = await run.callTool("read_file", { path: "a" }, "toolu_a");
      const b = await run.callTool("read_file", { path: "b" }, "toolu_b");
      yield* textReply(
        "msg_2",
        `${(a.content[0] as { text: string }).text}+${(b.content[0] as { text: string }).text}`,
      );
      yield resultSuccess("done");
    };
    const fake = new FakeClaude([script]);
    const { model } = newModel(fake);
    const tools = [functionTool("read_file")];
    const step1 = await readAll(
      (await model.doStream({ prompt: [userMessage("go")], tools })).stream,
    );
    expect(step1.filter((part) => part.type === "tool-call")).toHaveLength(2);
    const step2 = await readAll(
      (
        await model.doStream({
          prompt: [
            userMessage("go"),
            assistantToolCalls([
              { id: "toolu_a", name: "read_file", input: { path: "a" } },
              { id: "toolu_b", name: "read_file", input: { path: "b" } },
            ]),
            toolResults([
              { id: "toolu_a", name: "read_file", value: "AAA" },
              { id: "toolu_b", name: "read_file", value: "BBB" },
            ]),
          ],
          tools,
        })
      ).stream,
    );
    expect(textOf(step2)).toBe("AAA+BBB");
    expect(fake.runs).toHaveLength(1);
  });

  it("tool yang tidak kita tawarkan tidak dikeluarkan ke ZCode", async () => {
    const script: FakeScript = async function* () {
      yield initMessage(["mcp__fungu__read_file"]);
      yield* toolUseReply("msg_1", [
        { toolUseId: "toolu_x", mcpName: "mcp__fungu__ghost", input: {} },
      ]);
      yield* textReply("msg_2", "recovered");
      yield resultSuccess("done");
    };
    const fake = new FakeClaude([script]);
    const { model } = newModel(fake);
    const parts = await readAll(
      (await model.doStream({ prompt: [userMessage("go")], tools: [functionTool("read_file")] }))
        .stream,
    );
    expect(parts.some((part) => part.type === "tool-call")).toBe(false);
    expect(textOf(parts)).toBe("recovered");
  });

  it("toolChoice none tidak menawarkan tool", async () => {
    const fake = new FakeClaude([plainReply("ok")]);
    const { model } = newModel(fake);
    await readAll(
      (
        await model.doStream({
          prompt: [userMessage("hi")],
          tools: [functionTool("read_file")],
          toolChoice: { type: "none" },
        })
      ).stream,
    );
    expect(fake.runs[0]!.options.mcpServers).toBeUndefined();
    expect(fake.runs[0]!.options.allowedTools).toEqual([]);
    expect(fake.runs[0]!.options.maxTurns).toBe(1);
  });
});

describe("request gagal bila tool tidak bisa diberikan (tidak jatuh ke tool bawaan Claude)", () => {
  it("gagal bila pabrik server MCP tidak tersedia", async () => {
    const fake = new FakeClaude([plainReply("ok")]);
    const model = new ClaudeAgentLanguageModel("haiku", {
      ...fakeDependencies(fake),
      createSdkMcpServer: undefined,
    });
    const { stream } = await model.doStream({
      prompt: [userMessage("hi")],
      tools: [functionTool("read_file")],
    });
    await expect(readAll(stream)).rejects.toThrow(/cannot offer ZCode tools/);
    expect(fake.runs).toHaveLength(0);
  });

  it("gagal bila server tool tidak tersambung pada init", async () => {
    const script: FakeScript = async function* () {
      yield initMessage(["mcp__fungu__read_file"], "failed");
      yield* textReply("msg", "should not be used");
      yield resultSuccess("x");
    };
    const fake = new FakeClaude([script]);
    const { model } = newModel(fake);
    const { stream } = await model.doStream({
      prompt: [userMessage("hi")],
      tools: [functionTool("read_file")],
    });
    await expect(readAll(stream)).rejects.toThrow(/could not connect to the ZCode tool server/);
  });

  it("gagal bila `claude` memanggil tool tanpa id tool_use", async () => {
    const script: FakeScript = async function* (run) {
      yield initMessage(["mcp__fungu__read_file"]);
      const reply = toolUseReply("msg_1", [
        { toolUseId: "toolu_1", mcpName: `${CLAUDE_AGENT_TOOL_PREFIX}read_file`, input: {} },
      ]);
      yield* reply.slice(0, -1);
      await run.callTool("read_file", {}, undefined);
      yield reply.at(-1)!;
    };
    const fake = new FakeClaude([script]);
    const { model } = newModel(fake);
    const { stream } = await model.doStream({
      prompt: [userMessage("hi")],
      tools: [functionTool("read_file")],
    });
    await expect(readAll(stream)).rejects.toThrow(/without its tool_use id/);
  });

  it("gagal dengan kode cliNotFound bila binary `claude` tidak ada", async () => {
    const fake = new FakeClaude([plainReply("ok")]);
    const dependencies = fakeDependencies(fake, {
      executable: undefined,
      env: { PATH: "/definitely/not/here", FUNGU_CLAUDE_BIN: "/missing/claude" },
    });
    const model = new ClaudeAgentLanguageModel("haiku", dependencies);
    const { stream } = await model.doStream({ prompt: [userMessage("hi")] });
    await expect(readAll(stream)).rejects.toMatchObject({ code: "fungu.claude.cliNotFound" });
    expect(fake.runs).toHaveLength(0);
  });
});

describe("restart proses saat daftar tool berubah (R4)", () => {
  const followUp = (tools: Tool[], extraResults: Array<{ id: string; value: string }>) =>
    ({
      prompt: [
        userMessage("read a.txt"),
        assistantToolCalls([{ id: "toolu_1", name: "read_file", input: { path: "a.txt" } }]),
        toolResults(extraResults.map((r) => ({ id: r.id, name: "read_file", value: r.value }))),
      ],
      tools,
    }) satisfies LanguageModelV3CallOptions;

  it("mematikan proses lama dan memulai yang baru dari transkrip bila tool berubah", async () => {
    const fake = new FakeClaude([readFileRound, plainReply("fresh answer", ["mcp__fungu__read_file"])]);
    const { model, sessions } = newModel(fake);
    await readAll(
      (
        await model.doStream({
          prompt: [userMessage("read a.txt")],
          tools: [functionTool("read_file")],
        })
      ).stream,
    );
    expect(sessions.size).toBe(1);

    const step2 = await readAll(
      (
        await model.doStream(
          followUp([functionTool("read_file"), functionTool("write_file")], [
            { id: "toolu_1", value: "PINEAPPLE" },
          ]),
        )
      ).stream,
    );
    expect(textOf(step2)).toBe("fresh answer");
    expect(fake.runs).toHaveLength(2);
    await fake.runs[0]!.closed;
    expect(sessions.stats).toMatchObject({ starts: 2, restarts: 1, continuations: 0 });
    expect(sessions.stats.lastRestartStartupMs).toBeGreaterThanOrEqual(0);
    // Proses baru tahu hasil tool lewat transkrip.
    const blocks = fake.runs[1]!.firstContent as Array<{ text: string }>;
    expect(blocks.map((block) => block.text).join("\n")).toContain(
      "[tool result for read_file (id toolu_1)]\nPINEAPPLE",
    );
    expect(fake.runs[1]!.tools.has("write_file")).toBe(true);
  });

  it("restart bila system prompt berubah di tengah putaran tool", async () => {
    const fake = new FakeClaude([readFileRound, plainReply("again", ["mcp__fungu__read_file"])]);
    const { model, sessions } = newModel(fake);
    const tools = [functionTool("read_file")];
    await readAll(
      (
        await model.doStream({
          prompt: [{ role: "system", content: "v1" }, userMessage("read a.txt")],
          tools,
        })
      ).stream,
    );
    const next = followUp(tools, [{ id: "toolu_1", value: "X" }]);
    await readAll(
      (
        await model.doStream({
          ...next,
          prompt: [{ role: "system", content: "v2" }, ...next.prompt],
        })
      ).stream,
    );
    expect(sessions.stats.restarts).toBe(1);
    expect(fake.runs[1]!.options.systemPrompt).toMatchObject({ prompt: "v2" });
  });

  it("restart bila hasil tool tidak lengkap, dan tanpa proses hidup membangun dari transkrip", async () => {
    const script: FakeScript = async function* () {
      yield initMessage(["mcp__fungu__read_file"]);
      yield* toolUseReply("msg_1", [
        { toolUseId: "toolu_1", mcpName: `${CLAUDE_AGENT_TOOL_PREFIX}read_file`, input: {} },
        { toolUseId: "toolu_2", mcpName: `${CLAUDE_AGENT_TOOL_PREFIX}read_file`, input: {} },
      ]);
      await new Promise(() => {}); // menunggu selamanya; dimatikan model
    };
    const fake = new FakeClaude([
      script,
      plainReply("rebuilt", ["mcp__fungu__read_file"]),
      plainReply("cold", ["mcp__fungu__read_file"]),
    ]);
    const { model, sessions } = newModel(fake);
    const tools = [functionTool("read_file")];
    await readAll((await model.doStream({ prompt: [userMessage("go")], tools })).stream);
    const partial = await readAll(
      (await model.doStream(followUp(tools, [{ id: "toolu_1", value: "only one" }]))).stream,
    );
    expect(textOf(partial)).toBe("rebuilt");
    await fake.runs[0]!.closed;
    expect(sessions.stats.restarts).toBe(1);

    // Hasil tool yang tidak pernah punya proses (mis. setelah ganti model): dibangun dari transkrip.
    const cold = await readAll(
      (await model.doStream(followUp(tools, [{ id: "toolu_zzz", value: "orphan" }]))).stream,
    );
    expect(textOf(cold)).toBe("cold");
    expect(sessions.stats.restarts).toBe(1);
  });

  it("proses yang diparkir kedaluwarsa dan dimatikan setelah TTL", async () => {
    const fake = new FakeClaude([readFileRound]);
    const sessions = new ClaudeAgentSessionRegistry(25);
    const { model } = newModel(fake, { sessions });
    await readAll(
      (
        await model.doStream({
          prompt: [userMessage("go")],
          tools: [functionTool("read_file")],
        })
      ).stream,
    );
    expect(sessions.size).toBe(1);
    await fake.runs[0]!.closed;
    expect(sessions.size).toBe(0);
  });

  it("request segar dengan kunci sesi yang sama mematikan putaran tool yang tertinggal", async () => {
    const fake = new FakeClaude([readFileRound, plainReply("next")]);
    const { model, sessions } = newModel(fake);
    const providerOptions = { "claude-agent": { sessionKey: "chat-1" } };
    await readAll(
      (
        await model.doStream({
          prompt: [userMessage("go")],
          tools: [functionTool("read_file")],
          providerOptions,
        })
      ).stream,
    );
    expect(sessions.size).toBe(1);
    await readAll(
      (await model.doStream({ prompt: [userMessage("new topic")], providerOptions })).stream,
    );
    await fake.runs[0]!.closed;
    expect(sessions.size).toBe(0);
  });
});

describe("doGenerate mengumpulkan stream", () => {
  it("mengembalikan teks, reasoning, usage, dan finish", async () => {
    const script: FakeScript = async function* () {
      yield initMessage();
      yield* textReply("msg_g", "generated");
      yield resultSuccess("generated");
    };
    const fake = new FakeClaude([script]);
    const { model } = newModel(fake);
    const result = await model.doGenerate({ prompt: [userMessage("title please")] });
    expect(result.content).toEqual([{ type: "text", text: "generated" }]);
    expect(result.finishReason).toMatchObject({ unified: "stop" });
    expect(result.usage).toMatchObject({ inputTokens: { total: 15 }, outputTokens: { total: 7 } });
    expect(result.response).toMatchObject({ id: "msg_g", modelId: "claude-haiku" });
  });

  it("mengumpulkan tool-call, dan melempar error terklasifikasi saat result gagal", async () => {
    const fake = new FakeClaude([readFileRound]);
    const { model } = newModel(fake);
    const withTool = await model.doGenerate({
      prompt: [userMessage("go")],
      tools: [functionTool("read_file")],
    });
    expect(withTool.finishReason).toMatchObject({ unified: "tool-calls" });
    expect(withTool.content).toEqual([
      { type: "tool-call", toolCallId: "toolu_1", toolName: "read_file", input: '{"path":"a.txt"}' },
    ]);

    const failing = new FakeClaude([
      async function* () {
        yield initMessage();
        yield resultError("Not logged in · Please run /login");
      },
    ]);
    const { model: failingModel } = newModel(failing);
    await expect(failingModel.doGenerate({ prompt: [userMessage("x")] })).rejects.toMatchObject({
      code: "fungu.claude.loginRequired",
    });
  });
});

describe("klasifikasi error ke kode ZCode", () => {
  const failWith = async (script: FakeScript) => {
    const fake = new FakeClaude([script]);
    const { model } = newModel(fake);
    const { stream } = await model.doStream({ prompt: [userMessage("hi")] });
    const parts = await readAll(stream);
    const error = parts.find((part) => part.type === "error") as { error: unknown } | undefined;
    return { parts, error: error?.error as Record<string, unknown> | undefined };
  };

  it("login: kode loginRequired, tidak diulang otomatis, pesan asli di cause", async () => {
    const { parts, error } = await failWith(async function* () {
      yield initMessage();
      yield resultError("Not logged in · Please run /login");
    });
    expect(error).toMatchObject({
      name: "ClaudeAgentRequestError",
      code: "fungu.claude.loginRequired",
      isRetryable: false,
    });
    expect((error?.cause as Error).message).toBe("Not logged in · Please run /login");
    expect(finishOf(parts).finishReason.unified).toBe("error");
  });

  it("kuota: rate_limit_event rejected + result gagal -> quotaExhausted dengan waktu reset", async () => {
    const resetsAt = Math.floor(Date.now() / 1000) + 3 * 3600;
    const { error } = await failWith(async function* () {
      yield initMessage();
      yield rateLimitEvent({ status: "rejected", resetsAt, rateLimitType: "five_hour" });
      yield resultError("You've hit your limit", { api_error_status: 429 });
    });
    expect(error).toMatchObject({
      code: "fungu.claude.quotaExhausted",
      isRetryable: false,
      quotaResetAt: resetsAt * 1000,
    });
    expect(String(error?.message)).toContain("5-hour");
    expect((error?.cause as Error).message).toBe("You've hit your limit");
  });

  it("kuota dari teks result tanpa rate_limit_event", async () => {
    const { error } = await failWith(async function* () {
      yield initMessage();
      yield resultError("Claude AI usage limit reached|1900000000");
    });
    expect(error).toMatchObject({ code: "fungu.claude.quotaExhausted" });
  });

  it("error 5xx generik boleh diulang, error lain tidak", async () => {
    const server = await failWith(async function* () {
      yield initMessage();
      yield resultError("upstream exploded", { api_error_status: 503 });
    });
    expect(server.error).toMatchObject({ code: "fungu.claude.error", isRetryable: true });
    const other = await failWith(async function* () {
      yield initMessage();
      yield resultError("bad request body", { api_error_status: 400 });
    });
    expect(other.error).toMatchObject({ code: "fungu.claude.error", isRetryable: false });
  });

  it("gagal tersambung (termasuk TLS dicegat) boleh diulang, kecuali ada status HTTP yang menolak", async () => {
    for (const text of [
      "API Error: Unable to connect to API: Self-signed certificate detected (SELF_SIGNED_CERT_IN_CHAIN).",
      "API Error: Unable to connect to API: SSL certificate hostname mismatch",
      "Unable to connect to API (ECONNRESET)",
    ]) {
      const { error } = await failWith(async function* () {
        yield initMessage();
        yield resultError(text);
      });
      expect(error).toMatchObject({ code: "fungu.claude.error", isRetryable: true });
      expect((error?.cause as Error).message).toBe(text);
    }
    const rejected = await failWith(async function* () {
      yield initMessage();
      yield resultError("Unable to connect to API", { api_error_status: 403 });
    });
    expect(rejected.error).toMatchObject({ isRetryable: false });
  });

  it("exception dari SDK (proses keluar) diklasifikasikan, pesan asli di cause", async () => {
    const fake = new FakeClaude([
      async function* () {
        yield initMessage();
        throw new Error("Claude Code process exited with code 1: Not logged in");
      },
    ]);
    const { model } = newModel(fake);
    const { stream } = await model.doStream({ prompt: [userMessage("hi")] });
    await expect(readAll(stream)).rejects.toMatchObject({
      code: "fungu.claude.loginRequired",
      cause: { message: "Claude Code process exited with code 1: Not logged in" },
    });
  });
});

describe("batal", () => {
  it("abort dari pemanggil mematikan proses dan menutup stream dengan AbortError", async () => {
    const script: FakeScript = async function* () {
      yield initMessage();
      await new Promise(() => {});
    };
    const fake = new FakeClaude([script]);
    const { model } = newModel(fake);
    const controller = new AbortController();
    const { stream } = await model.doStream({
      prompt: [userMessage("hi")],
      abortSignal: controller.signal,
    });
    const pending = readAll(stream);
    await new Promise((resolve) => setTimeout(resolve, 30));
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    await fake.runs[0]!.closed;
  });

  it("cancel stream mematikan proses", async () => {
    const script: FakeScript = async function* () {
      yield initMessage();
      await new Promise(() => {});
    };
    const fake = new FakeClaude([script]);
    const { model } = newModel(fake);
    const { stream } = await model.doStream({ prompt: [userMessage("hi")] });
    const reader = stream.getReader();
    await reader.read();
    await new Promise((resolve) => setTimeout(resolve, 30));
    await reader.cancel();
    await fake.runs[0]!.closed;
  });
});

describe("konversi hasil tool ke MCP", () => {
  it("teks, json, error, penolakan, dan konten bergambar", () => {
    expect(toClaudeToolResult({ type: "text", value: "ok" })).toEqual({
      isError: false,
      content: [{ type: "text", text: "ok" }],
    });
    expect(toClaudeToolResult({ type: "json", value: { a: 1 } })).toMatchObject({
      isError: false,
      content: [{ type: "text", text: '{"a":1}' }],
    });
    expect(toClaudeToolResult({ type: "error-text", value: "boom" })).toMatchObject({
      isError: true,
      content: [{ type: "text", text: "boom" }],
    });
    expect(toClaudeToolResult({ type: "execution-denied" })).toMatchObject({
      isError: true,
      content: [{ type: "text", text: "Tool execution was denied by the user." }],
    });
    expect(
      toClaudeToolResult({
        type: "content",
        value: [
          { type: "text", text: "see" },
          { type: "image-data", data: "AAAA", mediaType: "image/png" },
          { type: "file-data", data: "BBBB", mediaType: "application/pdf" },
        ],
      } as never),
    ).toEqual({
      isError: false,
      content: [
        { type: "text", text: "see" },
        { type: "image", data: "AAAA", mimeType: "image/png" },
        { type: "text", text: "[file-data omitted]" },
      ],
    });
  });
});
