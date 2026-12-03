// Fungu: bagian murni opencode (docs/fungu/opencode-subscription.md): klien ACP, filter model gratis,
// kebijakan mode, env, klasifikasi error. Bagian node/spawn (T4), pemetaan tool (T7), dan runtime (T6)
// punya tes masing-masing dan tidak diimpor di sini.
import { describe, expect, it } from "vitest";
import {
  AcpClient,
  AcpRpcError,
  OPENCODE_ASK_CONFIG,
  acpPromptBlocks,
  buildOpencodeEnv,
  classifyOpencodeError,
  isOpencodeFreeModel,
  opencodeAutoAllows,
  opencodePolicyFromSessionMode,
  parseAcpConfigOptions,
  parseOpencodeVersion,
  selectOpencodeFreeModels,
} from "@zcode/shared/opencode";

/**
 * `configOptions` seperti yang dilaporkan opencode v2.4.3 (Temuan T0): tiga opsi (`model`,
 * `effort`, `mode`), default model opencode sendiri adalah `opencode-go/beam-contributor`
 * (bukan model gratis). Hanya provider `opencode` (zen) yang boleh lolos; `kenari`/`opencode-go`
 * milik konfigurasi user lain tidak ditawarkan walau id-nya `:free`, dan `*-contributor` tanpa
 * penanda `-free`/`:free` juga tidak boleh lolos.
 */
const CONFIG_OPTIONS = [
  {
    id: "model",
    category: "model",
    currentValue: "opencode-go/beam-contributor",
    options: [
      { value: "opencode-go/beam-contributor", name: "opencode-go / Beam Contributor" },
      {
        value: "opencode-go/iceman-contributor-free",
        name: "opencode-go / Iceman Contributor Free",
      },
      { value: "kenari/glm-4-7-flash:free", name: "kenari / GLM 4.7 Flash" },
      { value: "kenari/muse-spark-1-2-contributor", name: "kenari / Muse Spark 1.2 Contributor" },
      { value: "opencode/big-pickle", name: "opencode / Big Pickle" },
      { value: "opencode/mimo-v2.6-flash-free", name: "opencode / MiMo V2.6 Flash Free" },
      { value: "opencode/gpt-5.5", name: "opencode / GPT-5.5" },
    ],
  },
  {
    id: "effort",
    category: "thought_level",
    currentValue: "default",
    options: [
      { value: "low", name: "Low" },
      { value: "default", name: "Default" },
    ],
  },
  {
    id: "mode",
    category: "mode",
    currentValue: "build",
    options: [
      { value: "build", name: "Build" },
      { value: "plan", name: "Plan" },
    ],
  },
];

describe("AcpClient", () => {
  it("matches responses by id, reassembles split lines and keeps notification order", async () => {
    const written: string[] = [];
    const notes: string[] = [];
    const client = new AcpClient({
      write: (line) => written.push(line),
      onNotification: (method) => notes.push(method),
      onRequest: async () => ({}),
    });
    const pending = client.request("initialize", { protocolVersion: 1 });
    const sent = JSON.parse(written[0]!) as { id: number };
    const reply = `${JSON.stringify({ jsonrpc: "2.0", id: sent.id, result: { ok: true } })}\n`;
    client.push(`${JSON.stringify({ jsonrpc: "2.0", method: "a" })}\n{"jsonrpc":"2.0","met`);
    client.push(`hod":"b"}\r\n${reply}`);
    await expect(pending).resolves.toEqual({ ok: true });
    expect(notes).toEqual(["a", "b"]);
  });

  it("rejects with AcpRpcError on a JSON-RPC error and fails pending requests on close", async () => {
    const written: string[] = [];
    const client = new AcpClient({
      write: (line) => written.push(line),
      onNotification: () => undefined,
      onRequest: async () => ({}),
    });
    const failing = client.request("session/prompt", {});
    const id = (JSON.parse(written[0]!) as { id: number }).id;
    client.push(`${JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32603, message: "boom" } })}\n`);
    await expect(failing).rejects.toMatchObject({ code: -32603, message: "boom" });

    const orphan = client.request("session/prompt", {});
    client.close(new Error("gone"));
    await expect(orphan).rejects.toThrow("gone");
    await expect(client.request("x", {})).rejects.toThrow("gone");
  });

  it("answers agent requests and answers unsupported ones with method-not-found", async () => {
    const written: string[] = [];
    const client = new AcpClient({
      write: (line) => written.push(line),
      onNotification: () => undefined,
      onRequest: async (method) => {
        if (method === "session/request_permission") return { outcome: { outcome: "cancelled" } };
        throw new AcpRpcError(-32601, "no");
      },
    });
    client.push(`${JSON.stringify({ jsonrpc: "2.0", id: 7, method: "session/request_permission", params: {} })}\n`);
    client.push(`${JSON.stringify({ jsonrpc: "2.0", id: 8, method: "fs/read_text_file", params: {} })}\n`);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const replies = written.map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(replies.find((r) => r.id === 7)?.result).toEqual({ outcome: { outcome: "cancelled" } });
    expect((replies.find((r) => r.id === 8)?.error as { code: number }).code).toBe(-32601);
  });
});

describe("free model filter", () => {
  it("keeps only free zen models, in opencode's order, never paid or foreign providers", () => {
    const models = selectOpencodeFreeModels(parseAcpConfigOptions(CONFIG_OPTIONS));
    expect(models.map((m) => m.value)).toEqual([
      "opencode/big-pickle",
      "opencode/mimo-v2.6-flash-free",
    ]);
  });

  it("ignores providers the user configured in opencode that are not zen", () => {
    // opencode v2.4.4 reports `kenari` (:free ids) and `deepseek` too; only `opencode/*` is the
    // zen free list shown by opencode.ai, so those must not leak into Fungu's group.
    const values = selectOpencodeFreeModels(parseAcpConfigOptions(CONFIG_OPTIONS)).map(
      (m) => m.value,
    );
    expect(values).not.toContain("kenari/glm-4-7-flash:free");
    expect(values).not.toContain("opencode-go/iceman-contributor-free");
  });

  it("does not offer *-contributor models without a free marker (v2.4.3 default included)", () => {
    const values = selectOpencodeFreeModels(parseAcpConfigOptions(CONFIG_OPTIONS)).map(
      (m) => m.value,
    );
    expect(values).not.toContain("opencode-go/beam-contributor");
    expect(values).not.toContain("kenari/muse-spark-1-2-contributor");
    expect(isOpencodeFreeModel({ value: "opencode-go/beam-contributor", label: "Beam Contributor" })).toBe(
      false,
    );
  });

  it("tolerates the extra effort option and unknown categories", () => {
    const options = parseAcpConfigOptions(CONFIG_OPTIONS);
    expect(options.map((option) => option.id)).toEqual(["model", "effort", "mode"]);
    expect(options.find((option) => option.id === "effort")?.category).toBe("thought_level");
    // `effort` must not shadow the model select, even though it also has options.
    expect(selectOpencodeFreeModels(options).length).toBeGreaterThan(0);
  });

  it("recognizes -free / :free ids and Free labels on zen, and rejects look-alikes", () => {
    expect(isOpencodeFreeModel({ value: "opencode/deepseek-v4.1-flash-free" })).toBe(true);
    expect(isOpencodeFreeModel({ value: "opencode/mimo-v2.6-flash-free:free" })).toBe(true);
    expect(isOpencodeFreeModel({ value: "opencode/big-pickle", label: "opencode/Big Pickle" })).toBe(
      true,
    );
    expect(isOpencodeFreeModel({ value: "opencode/x", label: "x/Y (Free)" })).toBe(true);
    expect(isOpencodeFreeModel({ value: "kenari/glm-4-7-flash:free" })).toBe(false);
    expect(isOpencodeFreeModel({ value: "opencode-go/iceman-contributor-free" })).toBe(false);
    expect(isOpencodeFreeModel({ value: "opencode/gpt-5.5", label: "opencode/GPT-5.5" })).toBe(false);
    expect(isOpencodeFreeModel({ value: "opencode/freedom-pro", label: "Freedom Pro" })).toBe(false);
  });

  it("flattens grouped selects and skips malformed entries", () => {
    const options = parseAcpConfigOptions([
      null,
      { id: "model", category: "model", currentValue: "a/b", options: [{ group: "g", options: [{ value: "opencode/c-free", name: "C Free" }] }] },
      { nope: true },
    ]);
    expect(selectOpencodeFreeModels(options)).toEqual([
      { value: "opencode/c-free", label: "C Free" },
    ]);
  });
});

describe("policy, env and errors", () => {
  it("maps Fungu modes onto opencode modes and auto-allow, defaulting to ask", () => {
    expect(opencodePolicyFromSessionMode("build")).toEqual({ agentMode: "build", autoAllow: "none" });
    expect(opencodePolicyFromSessionMode(undefined)).toEqual({ agentMode: "build", autoAllow: "none" });
    expect(opencodePolicyFromSessionMode("plan")).toEqual({ agentMode: "plan", autoAllow: "none" });
    expect(opencodePolicyFromSessionMode("guarded")).toEqual({ agentMode: "build", autoAllow: "edits" });
    expect(opencodePolicyFromSessionMode("yolo")).toEqual({ agentMode: "build", autoAllow: "all" });
    expect(opencodeAutoAllows({ agentMode: "build", autoAllow: "edits" }, "edit")).toBe(true);
    expect(opencodeAutoAllows({ agentMode: "build", autoAllow: "edits" }, "execute")).toBe(false);
    expect(opencodeAutoAllows({ agentMode: "build", autoAllow: "none" }, "edit")).toBe(false);
    expect(opencodeAutoAllows({ agentMode: "build", autoAllow: "all" }, "execute")).toBe(true);
  });

  it("injects the v2 ask config through OPENCODE_CONFIG_CONTENT and merges a user value", () => {
    const env = buildOpencodeEnv({ PATH: "p", OPENCODE_CONFIG_CONTENT: '{"theme":"x","permissions":[]}' });
    const config = JSON.parse(env.OPENCODE_CONFIG_CONTENT!) as Record<string, unknown>;
    expect(config.theme).toBe("x");
    expect(config.permissions).toEqual(OPENCODE_ASK_CONFIG.permissions);
    expect(env.PATH).toBe("p");
    expect(buildOpencodeEnv({}).OPENCODE_CONFIG_CONTENT).toContain('"effect":"ask"');
    expect(buildOpencodeEnv({ OPENCODE_CONFIG_CONTENT: "{broken" }).OPENCODE_CONFIG_CONTENT).toContain(
      '"permissions"',
    );
  });

  it("leaves the user's v1 permission key untouched (v1 is also honored in 2.4.3)", () => {
    const userV1 = { edit: "ask", bash: "ask" };
    const env = buildOpencodeEnv({
      OPENCODE_CONFIG_CONTENT: JSON.stringify({ theme: "x", permission: userV1 }),
    });
    const config = JSON.parse(env.OPENCODE_CONFIG_CONTENT!) as Record<string, unknown>;
    expect(config.permission).toEqual(userV1);
    expect(config.permissions).toEqual(OPENCODE_ASK_CONFIG.permissions);
  });

  it("classifies errors into stable codes", () => {
    expect(classifyOpencodeError("spawn opencode ENOENT").code).toBe("fungu.opencode.notInstalled");
    expect(classifyOpencodeError("Authentication required", -32000).code).toBe("fungu.opencode.authRequired");
    expect(classifyOpencodeError("Upstream request failed: Model is unavailable.", -32603).code).toBe(
      "fungu.opencode.modelUnavailable",
    );
    expect(classifyOpencodeError("model not found: x/y", -32602).code).toBe("fungu.opencode.modelNotFound");
    expect(classifyOpencodeError("opencode exited with code 1").code).toBe("fungu.opencode.processExited");
    expect(classifyOpencodeError("").code).toBe("fungu.opencode.error");
    expect(parseOpencodeVersion("opencode v2.4.3\n")).toBe("2.4.3");
  });

  it("builds prompt blocks: images inline, other attachments as text references", () => {
    const blocks = acpPromptBlocks("look", [
      { type: "image", content: "data:image/png;base64,AAAA", filename: "a.png" },
      { type: "file", path: "C:\\work\\notes.md", filename: "notes.md" },
    ]);
    expect(blocks[0]).toEqual({ type: "text", text: "look" });
    expect(blocks[1]).toEqual({ type: "image", data: "AAAA", mimeType: "image/png" });
    expect(blocks[2]).toEqual({ type: "text", text: "[Attachment: notes.md - C:\\work\\notes.md]" });
  });
});
