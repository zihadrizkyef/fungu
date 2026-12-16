// R3 (docs/fungu/claude-sebagai-model.md): putaran tool Claude Agent cocok dengan loop tool runtime ZCode.
// Runtime ZCode ASLI (`AgentRuntime` + `AiSdkModelAdapter`) menjalankan giliran; hanya `model` pada
// `streamText` diganti model Claude Agent dengan `query()` tiruan. Tool `TodoWrite` ZCode yang mengeksekusi
// (tidak butuh port file/shell, jadi runtime uji minimal sudah cukup).
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { generateText as aiGenerateText, streamText as aiStreamText } from "ai";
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
import { createSqliteSessionStore } from "../src/storage/session-store/sqlite-session-store.js";
import { AiSdkModelAdapter } from "../src/model/runner.js";
import type { AiSdkModelRuntime } from "../src/model/runner.js";
import { ClaudeAgentLanguageModel, ClaudeAgentSessionRegistry } from "../src/model/claude-agent/index.js";
import { AgentRuntime } from "../../core/src/runtime.js";
import { createTestModelProperties } from "./test-model-format.js";
import {
  FakeClaude,
  fakeDependencies,
  initMessage,
  resultSuccess,
  textReply,
  toolUseReply,
  type FakeScript,
} from "./claude-agent-fakes.js";

describe("R3: loop tool ZCode dengan model Claude Agent", () => {
  it("tool ZCode dijalankan runtime lalu hasilnya melanjutkan proses Claude yang sama", async () => {
    const root = await mkdtemp(join(tmpdir(), "zcode-claude-agent-loop-"));
    const store = await createSqliteSessionStore({ dbPath: join(root, "session.sqlite") });
    try {
      const offered: string[] = [];
      let todoShape: string[] = [];
      let received: { isError?: boolean; text: string } | undefined;
      const todos = [{ content: "ship C2", status: "pending", priority: "high" }];
      const script: FakeScript = async function* (run) {
        offered.push(...run.tools.keys());
        todoShape = Object.keys(
          (run.tools.get("TodoWrite")?.inputSchema as { shape?: object } | undefined)?.shape ?? {},
        );
        yield initMessage(["mcp__fungu__TodoWrite"]);
        yield* toolUseReply("msg_1", [
          { toolUseId: "toolu_loop", mcpName: "mcp__fungu__TodoWrite", input: { todos } },
        ]);
        const result = await run.callTool("TodoWrite", { todos }, "toolu_loop");
        received = {
          isError: result.isError,
          text: result.content.map((item) => ("text" in item ? item.text : "")).join(""),
        };
        yield* textReply("msg_2", "Todo list saved.");
        yield resultSuccess("done");
      };
      const fake = new FakeClaude([script]);
      const sessions = new ClaudeAgentSessionRegistry();
      const claude = new ClaudeAgentLanguageModel("haiku", fakeDependencies(fake, { sessions }));
      const runtimeHooks: AiSdkModelRuntime = {
        generateText: (options) => aiGenerateText({ ...options, model: claude }),
        streamText: (options) => aiStreamText({ ...options, model: claude }),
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
      const runtime = new AgentRuntime(
        createSessionId("claude-agent-loop"),
        {
          mode: "build",
          modelStreaming: "on",
          workingDirectory: root,
          modelSelection: {
            providerId: createModelProviderId("claude-agent"),
            modelId: createModelId("haiku"),
            options: { reasoningLevel: "disabled" },
          },
          memory: { enabled: false },
          compact: { enabled: false },
        },
        {
          sessionStore: store,
          eventStore: events,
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
        await runtime.executeTurn("write a todo list");
      } finally {
        runtime.beginShutdown();
      }
      // Runtime ZCode yang menjalankan tool (bukan Claude): eksekusi `TodoWrite` berhasil, satu giliran selesai.
      const sessionEvents = await events.getEvents(createSessionId("claude-agent-loop"));
      const types = sessionEvents.map((event) => event.type);
      expect(types).toContain(SessionEventType.ToolCallStarted);
      expect(types).toContain(SessionEventType.ToolCallResult);
      expect(types).not.toContain(SessionEventType.ToolCallError);
      expect(types.filter((type) => type === SessionEventType.TurnComplete)).toHaveLength(1);
      // Dua langkah model dalam satu giliran: tool-call lalu jawaban dari hasil tool.
      expect(types.filter((type) => type === SessionEventType.ModelRequest)).toHaveLength(2);
      const answers = sessionEvents
        .filter((event) => event.type === SessionEventType.ModelComplete)
        .map((event) => JSON.stringify(event));
      expect(answers.at(-1)).toContain("Todo list saved.");
      // Hasil tool dari runtime ZCode sampai ke handler MCP Claude sebagai hasil biasa.
      expect(received).toMatchObject({ isError: false });
      expect(received?.text.length).toBeGreaterThan(0);
      // Tool yang ditawarkan ke Claude = tool runtime ZCode (termasuk Agent untuk subagent, C3).
      expect(offered).toEqual(expect.arrayContaining(["Read", "Bash", "Edit", "Write", "Agent", "TodoWrite"]));
      expect(todoShape).toContain("todos");
      // Satu proses `claude` untuk seluruh putaran: tanpa restart, tanpa proses tertinggal.
      expect(fake.runs).toHaveLength(1);
      expect(sessions.stats).toMatchObject({ starts: 1, continuations: 1, restarts: 0 });
      expect(sessions.size).toBe(0);
    } finally {
      store.close();
      await rm(root, { recursive: true, force: true });
    }
  }, 60_000);
});
