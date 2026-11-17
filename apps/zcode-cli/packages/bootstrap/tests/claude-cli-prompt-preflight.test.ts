import { describe, expect, it, vi } from "vitest";
import { preflightPromptTurn } from "../src/zcode-protocol-v4/commands/prompt-turn.js";
import type {
  V4CommandCoreHost,
  V4SessionRecordView,
} from "../src/zcode-protocol-v4/commands/types.js";

// T-235: Claude subscription models are not in the ZCode Provider Registry.
function makeRecord(): V4SessionRecordView {
  return {
    app: { sessionId: "s1", listModels: () => [] },
    workspace: { workspacePath: "/test/claude" },
    persistence: "deferred",
  } as unknown as V4SessionRecordView;
}

function makeHost() {
  const ensureModelReady = vi.fn(async () => {
    throw new Error("registry not ready");
  });
  return { host: { ensureModelReady } as unknown as V4CommandCoreHost, ensureModelReady };
}

describe("preflightPromptTurn for claude-cli selection", () => {
  it("skips registry checks for claude-cli models", async () => {
    const { host, ensureModelReady } = makeHost();
    await expect(
      preflightPromptTurn(host, makeRecord(), {
        content: "halo",
        inputId: "i1",
        intent: { modelSelection: { providerId: "claude-cli", modelId: "haiku" } },
      } as Parameters<typeof preflightPromptTurn>[2]),
    ).resolves.toBeUndefined();
    expect(ensureModelReady).not.toHaveBeenCalled();
  });

  it("still rejects regular models missing from the registry", async () => {
    const host = { ensureModelReady: vi.fn(async () => {}) } as unknown as V4CommandCoreHost;
    await expect(
      preflightPromptTurn(host, makeRecord(), {
        content: "halo",
        inputId: "i2",
        intent: { modelSelection: { providerId: "opencode-go", modelId: "missing" } },
      } as Parameters<typeof preflightPromptTurn>[2]),
    ).rejects.toMatchObject({ reasonCode: "modelUnavailable" });
  });
});
