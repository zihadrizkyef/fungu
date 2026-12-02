// Fungu: bagian murni opencode (docs/fungu/opencode-subscription.md): klien ACP, filter model gratis,
// kebijakan mode, env, klasifikasi error, normalisasi tool, resolusi binary Windows.
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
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
import { resolveOpencodeCommand } from "@zcode/shared/opencode/node";
import { opencodeExternalEngine } from "../src/opencode-acp-runtime/index.js";
import { normalizeOpencodeTool } from "../src/opencode-acp-runtime/opencodeTools.js";
import { CONFIG_OPTIONS } from "./opencode-acp-fake-peer.js";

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
  it("keeps only free models, opencode/* first, never paid ones", () => {
    const models = selectOpencodeFreeModels(parseAcpConfigOptions(CONFIG_OPTIONS));
    expect(models.map((m) => m.value)).toEqual(["opencode/big-pickle", "opencode/mimo-v2.6-flash-free"]);
  });

  it("recognizes -free / :free ids and Free labels, and rejects look-alikes", () => {
    expect(isOpencodeFreeModel({ value: "opencode/deepseek-v4.1-flash-free" })).toBe(true);
    expect(isOpencodeFreeModel({ value: "kenari/glm-4-7-flash:free" })).toBe(true);
    expect(isOpencodeFreeModel({ value: "opencode-go/iceman-contributor-free" })).toBe(true);
    expect(isOpencodeFreeModel({ value: "x/y", label: "x/Y (Free)" })).toBe(true);
    expect(isOpencodeFreeModel({ value: "opencode/gpt-5.5", label: "opencode/GPT-5.5" })).toBe(false);
    expect(isOpencodeFreeModel({ value: "opencode/freedom-pro", label: "Freedom Pro" })).toBe(false);
  });

  it("flattens grouped selects and skips malformed entries", () => {
    const options = parseAcpConfigOptions([
      null,
      { id: "model", category: "model", currentValue: "a/b", options: [{ group: "g", options: [{ value: "a/c-free", name: "C Free" }] }] },
      { nope: true },
    ]);
    expect(selectOpencodeFreeModels(options)).toEqual([{ value: "a/c-free", label: "C Free" }]);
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

  it("classifies errors into stable codes", () => {
    expect(classifyOpencodeError("spawn opencode ENOENT").code).toBe("fungu.opencode.notInstalled");
    expect(classifyOpencodeError("Authentication required", -32000).code).toBe("fungu.opencode.authRequired");
    expect(classifyOpencodeError("Upstream request failed: Model is unavailable.", -32603).code).toBe(
      "fungu.opencode.modelUnavailable",
    );
    expect(classifyOpencodeError("model not found: x/y", -32602).code).toBe("fungu.opencode.modelNotFound");
    expect(classifyOpencodeError("opencode exited with code 1").code).toBe("fungu.opencode.processExited");
    expect(classifyOpencodeError("").code).toBe("fungu.opencode.error");
    expect(parseOpencodeVersion("opencode v2.0.18\n")).toBe("2.0.18");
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

describe("tool normalization", () => {
  const cwd = process.cwd();
  it("maps ACP kinds onto the Fungu tool names with absolute file_path", () => {
    const read = normalizeOpencodeTool({ kind: "read", title: "read", rawInput: { path: "a.txt" } }, cwd);
    expect(read.tool).toBe("Read");
    expect(String(read.input.file_path)).toMatch(/a\.txt$/);
    const bash = normalizeOpencodeTool({ kind: "execute", title: "echo hi", rawInput: { command: "echo hi" } }, cwd);
    expect(bash).toEqual({ tool: "Bash", input: { command: "echo hi" } });
    const write = normalizeOpencodeTool({ kind: "edit", title: "write", rawInput: { path: "o.txt", content: "x" } }, cwd);
    expect(write.tool).toBe("Write");
    expect(write.input.content).toBe("x");
    const edit = normalizeOpencodeTool(
      { kind: "edit", title: "edit", rawInput: { filePath: "o.txt", oldString: "a", newString: "b" } },
      cwd,
    );
    expect(edit.tool).toBe("Edit");
    expect(edit.input).toMatchObject({ old_string: "a", new_string: "b" });
    const viaDiff = normalizeOpencodeTool(
      { kind: "edit", title: "out.txt", diff: { path: "out.txt", oldText: "", newText: "x" } },
      cwd,
    );
    expect(viaDiff.tool).toBe("Write");
    expect(normalizeOpencodeTool({ kind: "other", title: "todowrite" }, cwd).tool).toBe("todowrite");
  });
});

describe("resolveOpencodeCommand (Windows npm shim)", () => {
  const dirs: string[] = [];
  afterEach(async () => {
    await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  async function npmDir(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), "fungu-oc-"));
    dirs.push(dir);
    const bin = join(dir, "node_modules", "@opencode", "cli", "bin");
    await mkdir(bin, { recursive: true });
    await writeFile(join(bin, "opencode.exe"), "");
    await writeFile(
      join(dir, "opencode.cmd"),
      '@ECHO off\r\nSETLOCAL\r\n"%dp0%\\node_modules\\@opencode\\cli\\bin\\opencode.exe"   %*\r\n',
    );
    return dir;
  }

  it("parses the .cmd shim and returns the real .exe instead of the unspawnable .cmd", async () => {
    const dir = await npmDir();
    const found = await resolveOpencodeCommand({ PATH: dir }, "win32");
    expect(found).toBe(join(dir, "node_modules", "@opencode", "cli", "bin", "opencode.exe"));
  });

  it("falls back to the conventional location when the shim cannot be parsed", async () => {
    const dir = await npmDir();
    await writeFile(join(dir, "opencode.cmd"), "@echo off\r\nopencode-wrapper\r\n");
    const found = await resolveOpencodeCommand({ Path: dir }, "win32");
    expect(found).toBe(join(dir, "node_modules", "@opencode", "cli", "bin", "opencode.exe"));
  });

  it("honors FUNGU_OPENCODE_BIN, picks `opencode` on other platforms, and reports not installed", async () => {
    const dir = await npmDir();
    const exe = join(dir, "node_modules", "@opencode", "cli", "bin", "opencode.exe");
    expect(await resolveOpencodeCommand({ FUNGU_OPENCODE_BIN: exe, PATH: "" }, "win32")).toBe(exe);
    expect(await resolveOpencodeCommand({ FUNGU_OPENCODE_BIN: join(dir, "missing.exe") }, "win32")).toBeNull();
    await writeFile(join(dir, "opencode"), "");
    expect(await resolveOpencodeCommand({ PATH: dir }, "linux")).toBe(join(dir, "opencode"));
    expect(await resolveOpencodeCommand({ PATH: join(dir, "empty") }, "win32")).toBeNull();
  });
});

describe("opencode external engine", () => {
  it("is keyed by its provider id, needs inline images, and ignores foreign interactions", () => {
    expect(opencodeExternalEngine.providerId).toBe("opencode-acp");
    expect(opencodeExternalEngine.inlineArtifactAttachments).toBe(true);
    expect(opencodeExternalEngine.resolveInteraction("claude:abc", { optionId: "allow" })).toBe(false);
    expect(opencodeExternalEngine.resolveInteraction("opencode:unknown", { optionId: "allow" })).toBe(false);
    expect(opencodeExternalEngine.stopTurn("ses_none" as never)).toBe(false);
  });
});
