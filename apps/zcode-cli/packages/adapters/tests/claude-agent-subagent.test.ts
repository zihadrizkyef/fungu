// C3 (docs/fungu/claude-sebagai-model.md, aturan 2 dan 3): tool Agent ZCode dengan model Claude Agent
// berjalan sebagai sesi anak ZCode, bukan subagent internal Claude. `AgentRuntime` ZCode ASLI menjalankan
// induk dan anak; hanya `model` pada `streamText` diganti model Claude Agent dengan `query()` tiruan
// (satu `FakeClaude` per id model, jadi induk dan anak = dua proses `claude` terpisah, tanpa login).
//
// Model subagent datang dari profil agent (Pengaturan atau frontmatter `model:`) atau, sejak C9, dari
// parameter `model` tool Agent yang menang atas profil.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  generateText as aiGenerateText,
  simulateReadableStream,
  streamText as aiStreamText,
  type LanguageModel,
} from "ai";
import { MockLanguageModelV3 } from "ai/test";
import {
  InMemorySessionEventStore,
  SessionEventType,
  createModelId,
  createModelProviderId,
  createSessionId,
} from "@zcode/contracts";
import {
  createRegistryModelConfig,
  createRegistryProviderConfig,
  parseModelConfig,
  parseProviderConfig,
} from "@zcode/provider";
import { parseAgentProfileFromMarkdown } from "@zcode/shared";
import { createSqliteSessionStore } from "../src/storage/session-store/sqlite-session-store.js";
import { AiSdkModelAdapter } from "../src/model/runner.js";
import type { AiSdkModelRuntime } from "../src/model/runner.js";
import {
  ClaudeAgentLanguageModel,
  ClaudeAgentSessionRegistry,
  type ClaudeAgentMessage,
  type ClaudeAgentQuery,
} from "../src/model/claude-agent/index.js";
import { loadClaudeAgentSdk } from "../src/model/claude-agent/sdk-loader.js";
import { AgentRuntime } from "../../core/src/runtime.js";
import { readSubagentRunMetadata } from "../../core/src/subagent/runner.js";
import { createTestModelProperties } from "./test-model-format.js";
import {
  FakeClaude,
  fakeDependencies,
  initMessage,
  resultSuccess,
  textReply,
  toolUseReply,
  type FakeRun,
  type FakeScript,
} from "./claude-agent-fakes.js";

const PARENT_MODEL = "claude-sonnet-5-5";
const CHILD_MODEL = "claude-haiku-5-5";
const OTHER_MODEL = "glm-test";
const AGENT_INPUT = {
  description: "Research X",
  prompt: "Find out everything about X and report back.",
  subagent_type: "haiku-researcher",
};
// Profil agent dari markdown, jalur yang sama dengan `.zcode/agents/*.md`: id model `claude-agent/<id>`
// dari daftar model Claude Agent diurai menjadi seleksi provider `claude-agent` (bukan provider lain).
const parsedProfile = parseAgentProfileFromMarkdown({
  source: "user",
  content: [
    "---",
    "name: haiku-researcher",
    "description: Research agent running on Haiku 5.5",
    "tools: TodoWrite",
    `model: claude-agent/${CHILD_MODEL}`,
    "thoughtLevel: disabled",
    "---",
    "You are a research subagent.",
  ].join("\n"),
});
if (!parsedProfile.profile) throw new Error("fixture profile must parse");
const profile = parsedProfile.profile;

const textOf = (result: { content: ReadonlyArray<{ type: string }> }) =>
  result.content.map((item) => ("text" in item ? String(item.text) : "")).join("");

/** Tunggu sampai kondisi benar (poll singkat); gagal jelas bila tidak tercapai. */
async function until(condition: () => boolean, what: string, ms = 10_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`timeout waiting for: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function closedWithin(run: FakeRun | undefined, ms: number): Promise<boolean> {
  if (!run) return false;
  return Promise.race([
    run.closed.then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms)),
  ]);
}

/** Induk BUKAN Claude Agent: model tiruan provider lain yang memanggil tool Agent lalu menjawab. */
function otherProviderParent(): MockLanguageModelV3 {
  const usage = {
    inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 1, text: 1, reasoning: 0 },
  };
  let step = 0;
  return new MockLanguageModelV3({
    provider: "other-provider",
    modelId: OTHER_MODEL,
    doStream: async () => {
      step += 1;
      return {
        stream: simulateReadableStream({
          chunks:
            step === 1
              ? [
                  { type: "stream-start" as const, warnings: [] },
                  {
                    type: "tool-call" as const,
                    toolCallId: "call_other_agent",
                    toolName: "Agent",
                    input: JSON.stringify(AGENT_INPUT),
                  },
                  { type: "finish" as const, finishReason: { unified: "tool-calls" as const, raw: "tool_use" }, usage },
                ]
              : [
                  { type: "stream-start" as const, warnings: [] },
                  { type: "text-start" as const, id: "t1" },
                  { type: "text-delta" as const, id: "t1", delta: "Got the report." },
                  { type: "text-end" as const, id: "t1" },
                  { type: "finish" as const, finishReason: { unified: "stop" as const, raw: "stop" }, usage },
                ],
        }),
      };
    },
  });
}

async function withRuntime(
  scripts: {
    parent?: FakeScript | FakeScript[];
    child?: FakeScript | FakeScript[];
    /** Tes live: model Claude Agent nyata menggantikan `query()` tiruan. */
    live?: (modelId: string, sessions: ClaudeAgentSessionRegistry) => LanguageModel;
  },
  body: (context: {
    runtime: AgentRuntime;
    events: InMemorySessionEventStore;
    parentFake: FakeClaude;
    childFake: FakeClaude;
    sessions: ClaudeAgentSessionRegistry;
    sessionId: ReturnType<typeof createSessionId>;
    agentOutputRoot: string;
  }) => Promise<void>,
): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "zcode-claude-agent-subagent-"));
  const store = await createSqliteSessionStore({ dbPath: join(root, "session.sqlite") });
  try {
    const otherParent = scripts.parent || scripts.live ? undefined : otherProviderParent();
    const parentFake = new FakeClaude([scripts.parent ?? []].flat());
    const childFake = new FakeClaude([scripts.child ?? []].flat());
    const fakes = new Map([
      [PARENT_MODEL, parentFake],
      [CHILD_MODEL, childFake],
    ]);
    // Registri bersama seperti `defaultClaudeAgentSessions`: induk dan anak berbagi satu proses ZCode.
    const sessions = new ClaudeAgentSessionRegistry();
    const modelFor = (model: unknown) => {
      const id = (model as { modelId: string }).modelId;
      if (otherParent && id === OTHER_MODEL) return otherParent;
      if (scripts.live) return scripts.live(id, sessions);
      const fake = fakes.get(id);
      if (!fake) throw new Error(`no fake claude for model ${id}`);
      return new ClaudeAgentLanguageModel(id, fakeDependencies(fake, { sessions }));
    };
    const runtimeHooks: AiSdkModelRuntime = {
      generateText: (options) => aiGenerateText({ ...options, model: modelFor(options.model) }),
      streamText: (options) => aiStreamText({ ...options, model: modelFor(options.model) }),
    };
    const provider = createRegistryProviderConfig(
      parseProviderConfig({
        group: "standard-personal",
        access: { type: "api-key", apiKey: "unused" },
        api: { type: "anthropic-messages", baseUrl: "https://claude-agent.invalid/v1" },
      }),
    );
    const model = createRegistryModelConfig(
      parseModelConfig({
        enabled: true,
        properties: createTestModelProperties(),
        optionSpecs: {
          reasoningLevel: { values: ["disabled"], map: "{}" },
          maxOutputTokens: { max: 32_000, map: '{"max_tokens": maxOutputTokens}' },
        },
      }),
    );
    if (!provider.ok || !model.ok) throw new Error("Invalid fixture config");
    const adapter = new AiSdkModelAdapter({ env: {}, retry: { maxAttempts: 1 }, runtime: runtimeHooks });
    const events = new InMemorySessionEventStore({ retention: "unbounded" });
    const sessionId = createSessionId("claude-agent-subagent");
    const runtime = new AgentRuntime(
      sessionId,
      {
        mode: "yolo",
        modelStreaming: "on",
        workingDirectory: root,
        modelSelection: {
          providerId: createModelProviderId(otherParent ? "other-provider" : "claude-agent"),
          modelId: createModelId(otherParent ? OTHER_MODEL : PARENT_MODEL),
          options: { reasoningLevel: "disabled" },
        },
        memory: { enabled: false },
        compact: { enabled: false },
        titleGeneration: { enabled: false },
        // Sinkron: induk menunggu hasil anak, jadi dua proses `claude` hidup bersamaan.
        subagents: {
          alwaysBackground: false,
          profiles: [profile],
          outputRootDir: join(root, "agents"),
        },
      },
      {
        sessionStore: store,
        eventStore: events,
        modelCatalogPort: {
          listModels: () =>
            [PARENT_MODEL, CHILD_MODEL].map((modelId) => ({
              providerId: "claude-agent",
              modelId,
              reasoningLevels: ["disabled"],
              defaultReasoningLevel: "disabled",
              current: modelId === PARENT_MODEL,
            })),
        },
        modelFactory: ({ selection }) =>
          adapter.createModel({
            providerId: selection.providerId,
            modelId: selection.modelId,
            providerConfig: provider.config,
            modelConfig: model.config,
            options: { maxOutputTokens: 32_000, ...selection.options },
          }),
      },
    );
    try {
      const agentOutputRoot = join(root, "agents");
      await body({ runtime, events, parentFake, childFake, sessions, sessionId, agentOutputRoot });
    } finally {
      runtime.beginShutdown();
      sessions.stopAll();
    }
  } finally {
    store.close();
    await rm(root, { recursive: true, force: true });
  }
}

describe("C3: subagent ZCode dengan model Claude Agent", () => {
  it("id model Claude Agent di profil agent diurai ke provider claude-agent", () => {
    expect(profile.modelSelection).toEqual({
      providerId: "claude-agent",
      modelId: CHILD_MODEL,
      options: { reasoningLevel: "disabled" },
    });
    expect(profile.tools).toEqual(["TodoWrite"]);
  });

  it("tool Agent memakai profil haiku 5.5 sebagai sesi anak ZCode dan hasilnya kembali ke induk", async () => {
    let parentOffered: string[] = [];
    let parentAgentDescription = "";
    let childOffered: string[] = [];
    let received = "";
    await withRuntime(
      {
        parent: async function* (run) {
          parentOffered = [...run.tools.keys()];
          parentAgentDescription = run.tools.get("Agent")?.description ?? "";
          yield initMessage(["mcp__fungu__Agent"]);
          yield* toolUseReply("msg_p1", [
            { toolUseId: "toolu_parent_agent", mcpName: "mcp__fungu__Agent", input: AGENT_INPUT },
          ]);
          // Handler MCP menahan panggilan sampai runtime ZCode selesai menjalankan anak.
          received = textOf(await run.callTool("Agent", AGENT_INPUT, "toolu_parent_agent"));
          yield* textReply("msg_p2", "The subagent finished.");
          yield resultSuccess("done");
        },
        child: async function* (run) {
          childOffered = [...run.tools.keys()];
          yield initMessage(["mcp__fungu__TodoWrite"]);
          const todos = [{ content: "look up X", status: "pending", priority: "high" }];
          yield* toolUseReply("msg_c1", [
            { toolUseId: "toolu_child_todo", mcpName: "mcp__fungu__TodoWrite", input: { todos } },
          ]);
          // Tool ZCode juga untuk anak: ditahan, dieksekusi runtime anak, hasil melanjutkan proses anak.
          await run.callTool("TodoWrite", { todos }, "toolu_child_todo");
          yield* textReply("msg_c2", "FINDINGS-ABOUT-X");
          yield resultSuccess("done");
        },
      },
      async ({ runtime, events, parentFake, childFake, sessions, sessionId }) => {
        await runtime.executeTurn("make a haiku 5.5 subagent and find out about X");

        // Dua proses `claude` terpisah, masing-masing dengan model dan pengendali batalnya sendiri.
        expect(parentFake.runs).toHaveLength(1);
        expect(childFake.runs).toHaveLength(1);
        const parentRun = parentFake.runs[0]!;
        const childRun = childFake.runs[0]!;
        expect(parentRun.options.model).toBe(PARENT_MODEL);
        expect(childRun.options.model).toBe(CHILD_MODEL);
        expect(childRun.options.abortController).not.toBe(parentRun.options.abortController);

        // Aturan 2: tool bawaan Claude (termasuk Task/Agent milik Claude) tidak pernah diberikan.
        for (const run of [parentRun, childRun]) {
          expect(run.options.tools).toEqual([]);
          expect(run.options.allowedTools).toEqual(["mcp__fungu__*"]);
          expect(run.options.permissionMode).toBe("dontAsk");
          expect(run.options.settingSources).toEqual([]);
          expect(run.options.agents).toBeUndefined();
        }
        // Induk melihat tool Agent ZCode (deskripsinya ikut), bukan alias Task milik Claude Code.
        expect(parentOffered).toEqual(expect.arrayContaining(["Agent", "TodoWrite"]));
        expect(parentOffered).not.toContain("Task");
        expect(parentAgentDescription).toContain("Launch a new agent");
        // Anak hanya mendapat tool profilnya dan tidak bisa memanggil subagent lagi.
        expect(childOffered).toContain("TodoWrite");
        expect(childOffered).not.toContain("Agent");
        // Prompt anak = prompt yang dikirim induk lewat tool Agent ZCode.
        expect(JSON.stringify(childRun.firstContent)).toContain(AGENT_INPUT.prompt);

        // Hasil anak kembali ke induk lewat hand-back ZCode (bukan keluaran subagent Claude).
        expect(received).toContain("[Subagent hand-back]");
        expect(received).toContain("FINDINGS-ABOUT-X");

        // Anak adalah sesi ZCode: panel subagent bawaan ZCode digerakkan event ini.
        const parentEvents = await events.getEvents(sessionId);
        const types = parentEvents.map((event) => event.type);
        expect(types).toContain(SessionEventType.SubagentSpawned);
        expect(types).not.toContain(SessionEventType.ToolCallError);
        const spawned = parentEvents.find((event) => event.type === SessionEventType.SubagentSpawned);
        expect(JSON.stringify(spawned)).toContain("haiku-researcher");
        expect(types.filter((type) => type === SessionEventType.TurnComplete)).toHaveLength(1);

        // Dua putaran tool (Agent di induk, TodoWrite di anak) tanpa restart; tidak ada proses tertinggal.
        expect(sessions.stats).toMatchObject({ starts: 2, continuations: 2, restarts: 0 });
        expect(sessions.size).toBe(0);
        expect(await closedWithin(parentRun, 5_000)).toBe(true);
        expect(await closedWithin(childRun, 5_000)).toBe(true);
      },
    );
  }, 60_000);

  it("induk dari provider lain tetap bisa memakai subagent Claude Agent (satu proses `claude`, hanya anak)", async () => {
    let childOptions: FakeRun["options"] | undefined;
    await withRuntime(
      {
        child: async function* (run) {
          childOptions = run.options;
          yield initMessage(["mcp__fungu__TodoWrite"]);
          yield* textReply("msg_c1", "FINDINGS-ABOUT-X");
          yield resultSuccess("done");
        },
      },
      async ({ runtime, events, childFake, parentFake, sessions, sessionId }) => {
        await runtime.executeTurn("make a haiku 5.5 subagent and find out about X");
        expect(parentFake.runs).toHaveLength(0);
        expect(childFake.runs).toHaveLength(1);
        expect(childOptions).toMatchObject({ model: CHILD_MODEL, tools: [], permissionMode: "dontAsk" });
        const parentEvents = await events.getEvents(sessionId);
        const types = parentEvents.map((event) => event.type);
        expect(types).toContain(SessionEventType.SubagentSpawned);
        expect(types).not.toContain(SessionEventType.ToolCallError);
        expect(JSON.stringify(parentEvents.filter((e) => e.type === SessionEventType.ModelComplete).at(-1))).toContain(
          "Got the report.",
        );
        expect(sessions.size).toBe(0);
        expect(await closedWithin(childFake.runs[0], 5_000)).toBe(true);
      },
    );
  }, 60_000);

  it("batal induk saat anak berjalan menutup proses `claude` anak, lalu induk pada request berikutnya", async () => {
    await withRuntime(
      {
        parent: [
          async function* (run) {
            yield initMessage(["mcp__fungu__Agent"]);
            yield* toolUseReply("msg_p1", [
              { toolUseId: "toolu_parent_agent", mcpName: "mcp__fungu__Agent", input: AGENT_INPUT },
            ]);
            await run.callTool("Agent", AGENT_INPUT, "toolu_parent_agent");
            yield resultSuccess("cancelled");
          },
          async function* () {
            yield initMessage(["mcp__fungu__Agent"]);
            yield* textReply("msg_p3", "Back to normal.");
            yield resultSuccess("done");
          },
        ],
        child: async function* (run) {
          yield initMessage(["mcp__fungu__TodoWrite"]);
          // Anak "bekerja" sampai prosesnya ditutup.
          await run.closed;
          yield resultSuccess("cancelled");
        },
      },
      async ({ runtime, parentFake, childFake, sessions }) => {
        const turn = runtime.executeTurn("make a haiku 5.5 subagent and find out about X");
        const settled = turn.catch(() => undefined);
        await until(() => childFake.runs.length === 1 && sessions.size === 1, "child running, parent parked");
        const parentRun = parentFake.runs[0]!;
        const childRun = childFake.runs[0]!;
        expect(parentRun.options.model).toBe(PARENT_MODEL);
        expect(childRun.options.model).toBe(CHILD_MODEL);
        // Induk diparkir menunggu tool Agent; belum ada yang menutup proses mana pun.
        expect(await closedWithin(parentRun, 50)).toBe(false);
        expect(await closedWithin(childRun, 50)).toBe(false);

        runtime.stopActiveForegroundExecution({ reason: "user cancelled" });

        // Anak sedang streaming: sinyal batal ZCode sampai ke model dan menutup prosesnya seketika.
        expect(await closedWithin(childRun, 5_000)).toBe(true);
        await settled;
        // Induk diparkir menunggu tool: sinyal batal tidak sampai ke model (dilepas saat langkah
        // selesai), jadi ia ditutup saat request berikutnya melihat tool-nya sudah ditutup ZCode.
        expect(sessions.size).toBe(1);
        expect(await closedWithin(parentRun, 50)).toBe(false);
        await runtime.executeTurn("never mind, say hi");
        expect(await closedWithin(parentRun, 5_000)).toBe(true);
        expect(parentFake.runs).toHaveLength(2);
        expect(sessions.size).toBe(0);
      },
    );
  }, 60_000);
});

describe("C9: model subagent dari parameter `model` tool Agent", () => {
  // Tanpa `subagent_type` = general-purpose, yang tidak punya model sendiri.
  const call = (model: string) => ({ description: "Research X", prompt: "Find X.", model });
  const childReply: FakeScript = async function* () {
    yield initMessage(["mcp__fungu__TodoWrite"]);
    yield* textReply("msg_c1", "FINDINGS-ABOUT-X");
    yield resultSuccess("done");
  };
  const parentCalling = (model: string, onResult: (text: string) => void): FakeScript =>
    async function* (run) {
      yield initMessage(["mcp__fungu__Agent"]);
      yield* toolUseReply("msg_p1", [
        { toolUseId: "toolu_agent", mcpName: "mcp__fungu__Agent", input: call(model) },
      ]);
      onResult(textOf(await run.callTool("Agent", call(model), "toolu_agent")));
      yield* textReply("msg_p2", "Done.");
      yield resultSuccess("done");
    };

  for (const requested of [`claude-agent/${CHILD_MODEL}`, CHILD_MODEL]) {
    it(`\`model: "${requested}"\` menjalankan anak dengan model itu`, async () => {
      let received = "";
      let search = "";
      const lookup = { query: "select:ListModels" };
      const parent = parentCalling(requested, (text) => (received = text));
      await withRuntime(
        {
          parent: async function* (run) {
            // Deskripsi `model` menyuruh mencari id lewat ListModels: ia harus terjangkau (tertunda).
            yield* toolUseReply("msg_p0", [
              { toolUseId: "toolu_search", mcpName: "mcp__fungu__LocalToolSearch", input: lookup },
            ]);
            search = textOf(await run.callTool("LocalToolSearch", lookup, "toolu_search"));
            yield* parent(run);
          },
          child: childReply,
        },
        async ({ runtime, events, childFake, sessionId }) => {
          await runtime.executeTurn("make a haiku subagent");
          expect(search).toContain('"name":"ListModels"');
          expect(childFake.runs).toHaveLength(1);
          expect(childFake.runs[0]!.options.model).toBe(CHILD_MODEL);
          expect(received).toContain("FINDINGS-ABOUT-X");
          const spawned = (await events.getEvents(sessionId)).find(
            (event) => event.type === SessionEventType.SubagentSpawned,
          );
          expect(JSON.stringify(spawned)).toContain(`claude-agent/${CHILD_MODEL}`);
        },
      );
    }, 60_000);
  }

  it("model panggilan menang atas model profil agent", async () => {
    const input = { ...AGENT_INPUT, model: PARENT_MODEL };
    await withRuntime(
      {
        // Anak memakai model induk, jadi `query()` tiruannya juga milik induk (script kedua).
        parent: [
          async function* (run) {
            yield initMessage(["mcp__fungu__Agent"]);
            yield* toolUseReply("msg_p1", [
              { toolUseId: "toolu_agent", mcpName: "mcp__fungu__Agent", input },
            ]);
            await run.callTool("Agent", input, "toolu_agent");
            yield* textReply("msg_p2", "Done.");
            yield resultSuccess("done");
          },
          childReply,
        ],
      },
      async ({ runtime, parentFake, childFake }) => {
        await runtime.executeTurn("make a researcher on sonnet");
        expect(parentFake.runs).toHaveLength(2);
        expect(childFake.runs).toHaveLength(0);
      },
    );
  }, 60_000);

  it("id tak dikenal menggagalkan tool dengan petunjuk ListModels; anak tidak dibuat", async () => {
    let received = "";
    await withRuntime(
      { parent: parentCalling("claude-agent/nope", (text) => (received = text)) },
      async ({ runtime, events, childFake, sessionId }) => {
        await runtime.executeTurn("make a nope subagent");
        expect(received).toContain("ListModels");
        expect(childFake.runs).toHaveLength(0);
        const types = (await events.getEvents(sessionId)).map((event) => event.type);
        expect(types).not.toContain(SessionEventType.SubagentSpawned);
      },
    );
  }, 60_000);

  it("melanjutkan subagent lewat SendMessage tetap memakai model panggilan", async () => {
    let agentId = "";
    const spawn = parentCalling(CHILD_MODEL, (text) => (agentId = /agentId: (\S+)/.exec(text)![1]!));
    const message = () => ({
      name: "SendMessage",
      input: { to: agentId, summary: "one more", message: "Go on." },
    });
    await withRuntime(
      {
        parent: [
          spawn,
          async function* (run) {
            yield initMessage(["mcp__fungu__DeferredToolCall"]);
            yield* toolUseReply("msg_p3", [
              { toolUseId: "toolu_send", mcpName: "mcp__fungu__DeferredToolCall", input: message() },
            ]);
            await run.callTool("DeferredToolCall", message(), "toolu_send");
            yield* textReply("msg_p4", "Sent.");
            yield resultSuccess("done");
          },
          // Notifikasi selesainya anak latar belakang memicu satu giliran lagi.
          async function* () {
            yield initMessage([]);
            yield* textReply("msg_p5", "Noted.");
            yield resultSuccess("done");
          },
        ],
        child: [childReply, childReply],
      },
      async ({ runtime, parentFake, childFake, sessionId, agentOutputRoot }) => {
        await runtime.executeTurn("make a haiku subagent");
        // Sumber untuk SendMessage setelah aplikasi dibuka ulang.
        const metadata = await readSubagentRunMetadata({
          agentId,
          outputFile: join(agentOutputRoot, sessionId, agentId, "output.txt"),
        });
        expect(metadata?.modelSelection).toMatchObject({ modelId: CHILD_MODEL });

        await runtime.executeTurn("ask it to continue");
        await until(() => childFake.runs.length === 2, "resumed child");
        expect(childFake.runs[1]!.options.model).toBe(CHILD_MODEL);
        expect(parentFake.runs.every((run) => run.options.model === PARENT_MODEL)).toBe(true);
      },
    );
  }, 60_000);
});

// Run nyata (FUNGU_CLAUDE_AGENT_LIVE=1, butuh `claude` yang sudah login; memakai kuota langganan):
// runtime ZCode asli, induk dan anak sama-sama proses `claude` nyata lewat model Claude Agent.
// Induk memanggil tool Agent ZCode (profil haiku 5.5), anak berjalan sebagai sesi anak ZCode.
describe.skipIf(process.env.FUNGU_CLAUDE_AGENT_LIVE !== "1")("C3 live: subagent haiku 5.5 dengan claude nyata", () => {
  it("induk memanggil tool Agent ZCode, anak jawab lewat sesi anak, tanpa tool bawaan Claude", { timeout: 480_000 }, async () => {
    const sdk = await loadClaudeAgentSdk();
    const inits: Array<{ model: string; tools: readonly string[] }> = [];
    const query: ClaudeAgentQuery = (params) => {
      const handle = sdk.query(params as never) as unknown as AsyncIterable<ClaudeAgentMessage> & {
        close?: () => void;
      };
      return {
        async *[Symbol.asyncIterator]() {
          for await (const message of handle) {
            if (message.type === "system" && message.subtype === "init") {
              inits.push({ model: message.model, tools: message.tools });
            }
            yield message;
          }
        },
        close: () => handle.close?.(),
      };
    };
    const parentModel = process.env.FUNGU_CLAUDE_AGENT_LIVE_MODEL ?? CHILD_MODEL;
    await withRuntime(
      {
        live: (id, sessions) =>
          new ClaudeAgentLanguageModel(id === PARENT_MODEL ? parentModel : id, {
            query,
            createSdkMcpServer: sdk.createSdkMcpServer as never,
            sessions,
            cwd: tmpdir(),
          }),
      },
      async ({ runtime, events, sessions, sessionId }) => {
        const started = Date.now();
        await runtime.executeTurn(
          'Call the Agent tool exactly once with subagent_type "haiku-researcher", description "Say mango" and prompt "Reply with only the single word MANGO." ' +
            "When it returns, reply with only the word the subagent returned.",
        );
        const parentEvents = await events.getEvents(sessionId);
        const types = parentEvents.map((event) => event.type);
        const answer = JSON.stringify(parentEvents.filter((e) => e.type === SessionEventType.ModelComplete).at(-1));
        process.stdout.write(
          `[claude-agent-c3-live] ms=${Date.now() - started} inits=${JSON.stringify(inits)} subagentSpawned=${types.includes(SessionEventType.SubagentSpawned)} answer=${answer.slice(0, 160)}\n`,
        );
        expect(types).toContain(SessionEventType.SubagentSpawned);
        expect(types).not.toContain(SessionEventType.ToolCallError);
        expect(answer.toLowerCase()).toContain("mango");
        // Dua proses `claude` (induk, anak) dan semuanya hanya melihat tool server `fungu`: tidak ada Task/Agent/Bash milik Claude.
        expect(inits.length).toBeGreaterThanOrEqual(2);
        for (const init of inits) {
          expect(init.tools.length).toBeGreaterThan(0);
          expect(init.tools.every((tool) => tool.startsWith("mcp__fungu__"))).toBe(true);
        }
        expect(inits.some((init) => init.model.includes("haiku"))).toBe(true);
        expect(sessions.size).toBe(0);
      },
    );
  });
});
