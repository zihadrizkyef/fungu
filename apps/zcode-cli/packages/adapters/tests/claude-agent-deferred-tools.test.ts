// Tool ditunda (docs/fungu/claude-sebagai-model.md, "Tool ditunda (ToolSearch lokal)"): runtime ZCode ASLI
// + `AiSdkModelAdapter` + `query()` tiruan membuktikan bahwa model Claude Agent hanya ditawari tool inti
// dan dua tool kontrol (LocalToolSearch, DeferredToolCall), sedangkan tool tertunda (di sini `TodoRead`,
// tool `shouldDefer` bawaan ZCode; tool MCP memakai jalur `isDeferredTool` yang sama) tetap bisa dipanggil
// setelah skemanya dimuat lewat pencarian. Pengaturan pencarian tool sengaja `off` (nilai bawaan App).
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

const LOCAL_SEARCH = "mcp__fungu__LocalToolSearch";
const DEFERRED_CALL = "mcp__fungu__DeferredToolCall";

describe("Claude Agent: tool tertunda lewat ToolSearch Local", () => {
  it("tool inti dimuat, tool tertunda baru muncul setelah dicari dan tetap bisa dipanggil", async () => {
    const root = await mkdtemp(join(tmpdir(), "zcode-claude-agent-defer-"));
    const store = await createSqliteSessionStore({ dbPath: join(root, "session.sqlite") });
    try {
      let offered: string[] = [];
      let searchText = "";
      let callText = "";
      let callIsError: boolean | undefined;
      const text = (result: { content: ReadonlyArray<object> }) =>
        result.content.map((item) => ("text" in item ? String(item.text) : "")).join("");
      const script: FakeScript = async function* (run) {
        offered = [...run.tools.keys()];
        yield initMessage([DEFERRED_CALL]);
        yield* toolUseReply("msg_1", [
          { toolUseId: "toolu_search", mcpName: LOCAL_SEARCH, input: { query: "select:TodoRead" } },
        ]);
        const search = await run.callTool("LocalToolSearch", { query: "select:TodoRead" }, "toolu_search");
        searchText = text(search);
        yield* toolUseReply("msg_2", [
          {
            toolUseId: "toolu_call",
            mcpName: DEFERRED_CALL,
            input: { name: "TodoRead", input: {} },
          },
        ]);
        const call = await run.callTool("DeferredToolCall", { name: "TodoRead", input: {} }, "toolu_call");
        callText = text(call);
        callIsError = call.isError;
        yield* textReply("msg_3", "done");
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
        createSessionId("claude-agent-defer"),
        {
          mode: "build",
          modelStreaming: "on",
          workingDirectory: root,
          toolSearch: { mode: "off" },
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
        await runtime.executeTurn("what is on my todo list?");
      } finally {
        runtime.beginShutdown();
      }
      // Tool inti tetap dimuat penuh; tool kontrol Local ikut; tool tertunda tidak dikirim skemanya.
      expect(offered).toEqual(
        expect.arrayContaining(["Read", "Bash", "Edit", "Write", "Agent", "TodoWrite", "LocalToolSearch", "DeferredToolCall"]),
      );
      expect(offered).not.toContain("TodoRead");
      // Pencarian memuat skema tool tertunda ke hasil yang sampai ke Claude.
      expect(searchText).toContain("TodoRead");
      // Tool tertunda dieksekusi runtime ZCode lewat DeferredToolCall dan hasilnya kembali ke Claude.
      expect(callIsError).toBe(false);
      expect(callText.length).toBeGreaterThan(0);
      const types = (await events.getEvents(createSessionId("claude-agent-defer"))).map((event) => event.type);
      expect(types).not.toContain(SessionEventType.ToolCallError);
      expect(types.filter((type) => type === SessionEventType.ToolCallResult)).toHaveLength(2);
      expect(types.filter((type) => type === SessionEventType.TurnComplete)).toHaveLength(1);
      expect(fake.runs).toHaveLength(1);
    } finally {
      store.close();
      await rm(root, { recursive: true, force: true });
    }
  }, 60_000);
});
