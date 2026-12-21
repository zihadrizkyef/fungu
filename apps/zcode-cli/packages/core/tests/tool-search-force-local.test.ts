// Fungu (docs/fungu/claude-sebagai-model.md, "Tool ditunda (ToolSearch lokal)"):
// model dengan capability `toolSearch.forceLocal` (Claude Agent) selalu memakai ToolSearch Local,
// sehingga tool MCP tidak dikirim penuh tiap request sementara tool inti tetap dimuat.
import { describe, expect, it } from "vitest";
import type { Model, ToolSearchMode } from "@zcode/contracts";
import { buildToolExposure, resolveToolSearchMode } from "../src/tool/search/exposure.js";
import { createToolRegistry } from "../src/tool/registry.js";
import { toolSearchToolEntry } from "../src/tool/handlers/tool-search.js";
import { deferredToolCallEntry } from "../src/tool/handlers/deferred-tool-call.js";
import { readToolEntry } from "../src/tool/handlers/read.js";
import { todoReadToolEntry, todoWriteToolEntry } from "../src/tool/handlers/todo.js";
import { createTestRuntimeModel } from "./test-runtime-model.js";

const MCP_TOOL = "mcp__demo__lookup";

const baseModel = createTestRuntimeModel({
  generateText: async () => ({ text: "", finishReason: "stop", usage: {} }),
});

/** Bentuk capability yang dipasang factory model untuk provider claude-agent. */
const claudeAgent: Model = {
  ...baseModel,
  requestCapabilities: {
    toolSearch: { protocolSupported: false, defaultEnabled: false, forceLocal: true },
  },
};

/** Provider biasa (mis. GLM lewat API chat): tanpa forceLocal. */
const plainProvider: Model = {
  ...baseModel,
  requestCapabilities: { toolSearch: { protocolSupported: false, defaultEnabled: false } },
};

function registryWithMcpTool() {
  const registry = createToolRegistry();
  [toolSearchToolEntry, deferredToolCallEntry, readToolEntry, todoWriteToolEntry].forEach(
    (entry) => registry.register(entry),
  );
  // Tool MCP: metadata `mcpPresentation` membuatnya tertunda di runtime (isDeferredTool).
  registry.register({
    ...todoReadToolEntry,
    metadata: {
      ...todoReadToolEntry.metadata,
      name: MCP_TOOL,
      mcpPresentation: { serverName: "demo", toolName: "lookup" },
    },
  });
  return registry;
}

function expose(model: Model, mode: ToolSearchMode | undefined) {
  const registry = registryWithMcpTool();
  return buildToolExposure({
    mode,
    model,
    registry,
    tools: registry.toContracts(),
    entries: [],
  });
}

describe("ToolSearch Local dipaksa untuk model forceLocal (Claude Agent)", () => {
  it.each<ToolSearchMode | undefined>(["off", undefined, "auto", "local", "native"])(
    "pengaturan %s tetap menjadi local",
    (mode) => {
      expect(resolveToolSearchMode(claudeAgent, mode)).toBe("local");
    },
  );

  it("model tanpa dukungan tool call tidak dipaksa", () => {
    const noTools: Model = {
      ...claudeAgent,
      properties: { ...claudeAgent.properties, supportsToolCall: false },
    };
    expect(resolveToolSearchMode(noTools, "off")).toBe("off");
  });

  it("A1: pengaturan off, tool MCP tidak ada di daftar tool, tool inti tetap penuh", () => {
    const exposed = expose(claudeAgent, "off");
    const names = exposed.tools.map((tool) => tool.name);
    expect(exposed.enabled).toBe(true);
    expect(exposed.context.mode).toBe("local");
    // Inti tetap dimuat, tool kontrol Local ikut dikirim.
    expect(names).toEqual(
      expect.arrayContaining(["Read", "TodoWrite", "LocalToolSearch", "DeferredToolCall"]),
    );
    // Skema tool MCP tidak dikirim; ia hanya ada di katalog (nama) untuk dicari.
    expect(names).not.toContain(MCP_TOOL);
    expect(exposed.context.catalog.find((tool) => tool.name === MCP_TOOL)?.deferred).toBe(true);
  });

  it("tanpa forceLocal pengaturan off tetap mengirim semua tool penuh (tidak ada regresi)", () => {
    const exposed = expose(plainProvider, "off");
    const names = exposed.tools.map((tool) => tool.name);
    expect(exposed.enabled).toBe(false);
    expect(names).toContain(MCP_TOOL);
    expect(names).not.toContain("LocalToolSearch");
  });

  it("A2: native pada model forceLocal tidak melempar galat dan hasilnya local", () => {
    expect(() => expose(claudeAgent, "native")).not.toThrow();
    expect(expose(claudeAgent, "native").context.mode).toBe("local");
  });

  it("DeferredToolCall tersedia dan hanya tool tertunda yang ada di katalog request", () => {
    const exposed = expose(claudeAgent, "off");
    // DeferredToolCall hanya menerima tool tertunda yang ada di katalog request ini.
    const catalogDeferred = exposed.context.catalog.filter((tool) => tool.deferred);
    expect(catalogDeferred.map((tool) => tool.name)).toEqual([MCP_TOOL]);
    expect(exposed.tools.map((tool) => tool.name)).toContain("DeferredToolCall");
  });
});
