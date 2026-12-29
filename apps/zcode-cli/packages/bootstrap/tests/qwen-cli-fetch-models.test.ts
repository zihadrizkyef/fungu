// Fungu: fetch daftar model qwen (Q6, docs/fungu/qwen-cli.md) diuji terhadap ACP PALSU —
// skrip node yang berbicara JSON-RPC stdio dengan bentuk pesan nyata dari probe Q0
// (docs/fungu/qwen-cli-tasks.md#temuan-q0). Binary qwen asli hanya dipakai probe ber-gate
// FUNGU_REAL_QWEN_PROBE=1 (pola qwen-cli-node.test.ts), bukan bagian suite reguler.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { fetchQwenModels } from "@zcode/shared/qwen-cli/node";

/**
 * Fake `qwen --acp`. Perilaku dipilih lewat env FUNGU_FAKE_QWEN:
 * - "models" (default): jawab `initialize` + `session/new` dengan fixture Q0 (2 model berlangganan,
 *   effort options string polos ala 0.29.8).
 * - "models-0306": sama, tetapi effort options objek `{value,name,description}` ala 0.30.6
 *   (probe 2026-12-29; level none/low/medium/xhigh).
 * - "needs-login": `session/new` ditolak `-32000` "Authentication required: …" (jebakan Q0:
 *   kredensial tanpa settings.json `security.auth.selectedType` pun ditolak seperti ini).
 * - "exit": proses langsung mati non-zero (mewakili qwen rusak/crash saat fetch).
 */
const FAKE_QWEN_SCRIPT = `
const mode = process.env.FUNGU_FAKE_QWEN ?? "models";
if (mode === "exit") process.exit(1);
const send = (obj) => process.stdout.write(JSON.stringify(obj) + "\\n");
let held = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  held += chunk;
  const parts = held.split("\\n");
  held = parts.pop() ?? "";
  for (const line of parts) {
    if (!line.trim()) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { continue; }
    if (msg.method === "initialize") {
      send({ jsonrpc: "2.0", id: msg.id, result: {
        protocolVersion: 1,
        agentInfo: { name: "qwen-code", title: "Qwen Code", version: "0.0.0-fake" },
        agentCapabilities: { loadSession: true },
      } });
    } else if (msg.method === "session/new") {
      if (mode === "needs-login") {
        send({ jsonrpc: "2.0", id: msg.id, error: {
          code: -32000,
          message: "Authentication required: Use /auth to sign in or configure a model first.",
          data: { authMethods: [{ id: "openai", name: "Use OpenAI API key" }] },
        } });
      } else {
        send({ jsonrpc: "2.0", id: msg.id, result: {
          sessionId: "ses_fake_q6",
          models: {
            currentModelId: "qwen4-max(qwen-subscription)",
            availableModels: [
              { modelId: "qwen4-max(qwen-subscription)", name: "Qwen4-Max" },
              { modelId: "qwen3.8-flash(qwen-subscription)", name: "Qwen3.8-Flash" },
            ],
          },
          modes: { currentModeId: "auto", availableModes: [] },
          configOptions: [
            { id: "model", category: "model", currentValue: "qwen4-max(qwen-subscription)", options: [] },
            { id: "workflow_mode", category: "workflow_mode", currentValue: "sequential", options: ["sequential", "loop"] },
            { id: "reasoning_effort", category: "thought_level", currentValue: "medium", options: mode === "models-0306"
              ? [
                  { value: "none", name: "Thinking off", description: "Disable thinking for this session" },
                  { value: "low", name: "Low", description: "4,096 tokens" },
                  { value: "medium", name: "Medium", description: "16,384 tokens" },
                  { value: "xhigh", name: "Extra high", description: "262,144 tokens" },
                ]
              : ["none", "low", "medium", "high"] },
          ],
        } });
      }
    }
  }
});
process.stdin.on("end", () => process.exit(0));
`;

describe("fetchQwenModels (fake ACP peer)", () => {
  const dirs: string[] = [];
  afterEach(async () => {
    await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  /** Menulis skrip fake dan mengembalikan pasangan spawn node + env yang mengaktifkannya. */
  async function fakeQwen(mode: string): Promise<{
    env: NodeJS.ProcessEnv;
    command: { command: string; args: string[] };
  }> {
    const dir = await mkdtemp(join(tmpdir(), "fungu-qwen-fake-"));
    dirs.push(dir);
    const script = join(dir, "fake-qwen.js");
    await writeFile(script, FAKE_QWEN_SCRIPT);
    return {
      // Env anak = env yang diteruskan fetchQwenModels; skrip membaca FUNGU_FAKE_QWEN darinya.
      env: { ...process.env, FUNGU_FAKE_QWEN: mode },
      // process.execPath di vitest adalah node sungguhan (bukan Electron) — hanya untuk tes.
      command: { command: process.execPath, args: [script] },
    };
  }

  it("reads models.availableModels from one short-lived session/new and kills the process", async () => {
    const { env, command } = await fakeQwen("models");
    const list = await fetchQwenModels(env, command);
    expect(list.source).toBe("qwen");
    expect(list.models).toEqual([
      {
        value: "qwen4-max(qwen-subscription)",
        label: "Qwen4-Max",
        baseModelId: "qwen4-max",
        authType: "qwen-subscription",
      },
      {
        value: "qwen3.8-flash(qwen-subscription)",
        label: "Qwen3.8-Flash",
        baseModelId: "qwen3.8-flash",
        authType: "qwen-subscription",
      },
    ]);
  });

  it("reads effort levels from the reasoning_effort config option (Q15)", async () => {
    const { env, command } = await fakeQwen("models");
    const list = await fetchQwenModels(env, command);
    expect(list.effortLevels).toEqual(["none", "low", "medium", "high"]);
  });

  it("reads effort levels from 0.30.6 object options ({value,name,description})", async () => {
    const { env, command } = await fakeQwen("models-0306");
    const list = await fetchQwenModels(env, command);
    expect(list.source).toBe("qwen");
    expect(list.effortLevels).toEqual(["none", "low", "medium", "xhigh"]);
  });

  it("maps session/new rejection -32000 to needs-login (a status, not an error)", async () => {
    const { env, command } = await fakeQwen("needs-login");
    const list = await fetchQwenModels(env, command);
    expect(list).toEqual({ source: "needs-login", models: [], effortLevels: [] });
  });

  it("maps a crashing process to unavailable without throwing", async () => {
    const { env, command } = await fakeQwen("exit");
    const list = await fetchQwenModels(env, command);
    expect(list).toEqual({ source: "unavailable", models: [], effortLevels: [] });
  });

  it("maps a missing binary to unavailable without spawning anything", async () => {
    const env = { FUNGU_QWEN_BIN: join(tmpdir(), "fungu-qwen-missing", "cli-entry.js") };
    const list = await fetchQwenModels(env);
    expect(list).toEqual({ source: "unavailable", models: [], effortLevels: [] });
  });
});

describe("qwen real binary (manual probe)", () => {
  // Hanya dengan FUNGU_REAL_QWEN_PROBE=1 + FUNGU_REAL_QWEN_PROFILE=<profil terisolasi>:
  // binary asli, profil uji (bukan akun/profil asli user). Tanpa prompt model — hanya
  // initialize + session/new.
  it.skipIf(!process.env.FUNGU_REAL_QWEN_PROBE || !process.env.FUNGU_REAL_QWEN_PROFILE)(
    "lists models with the isolated profile and reports needs-login with an empty HOME",
    { timeout: 180_000 },
    async () => {
      const profile = process.env.FUNGU_REAL_QWEN_PROFILE as string;
      const list = await fetchQwenModels({
        ...process.env,
        HOME: profile,
        USERPROFILE: profile,
      });
      expect(list.source).toBe("qwen");
      expect(list.models.length).toBeGreaterThan(0);
      for (const model of list.models) expect(model.value).not.toBe("");

      const emptyHome = await mkdtemp(join(tmpdir(), "fungu-qwen-empty-home-"));
      try {
        const loggedOut = await fetchQwenModels({
          ...process.env,
          HOME: emptyHome,
          USERPROFILE: emptyHome,
        });
        expect(loggedOut).toEqual({ source: "needs-login", models: [], effortLevels: [] });
      } finally {
        await rm(emptyHome, { recursive: true, force: true });
      }
    },
  );
});
