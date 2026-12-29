// Fungu: bagian murni qwen-cli (docs/fungu/qwen-cli.md, Temuan Q0): parsing modelId berlangganan,
// daftar model dari `models.availableModels`, encode/decode nilai model composer, pemetaan mode
// Fungu -> approval mode Qwen, klasifikasi galat (-32000 auth, -32002 sesi hilang). Bagian node
// (Q5) dan runtime (Q7) punya tes masing-masing dan tidak diimpor di sini.
import { describe, expect, it } from "vitest";
import {
  QWEN_AUTH_ERROR_CODE,
  QWEN_CLI_PROVIDER_ID,
  QWEN_DEFAULT_ACP_MODE,
  QWEN_SESSION_LOST_CODE,
  classifyQwenError,
  decodeQwenModelValue,
  encodeQwenModelValue,
  filterVisibleQwenModels,
  isQwenErrorRetryable,
  isQwenSessionLostError,
  parseQwenModelId,
  parseQwenVersion,
  qwenAutoAllows,
  qwenPolicyFromSessionMode,
  qwenSubscriptionQuotaFromErrorData,
  selectQwenEffortLevels,
  selectQwenModels,
  toQwenModelList,
} from "@zcode/shared/qwen-cli";

/** Bentuk `session/new` nyata yang diringkas dari probe Q0 (binary 0.29.8, akun subscription). */
const SESSION_NEW_RESULT = {
  sessionId: "19f93791-0000",
  models: {
    currentModelId: "qwen4-max(qwen-subscription)",
    availableModels: [
      { modelId: "qwen4-max(qwen-subscription)", name: "Qwen4-Max" },
      { modelId: "qwen3.8-max(qwen-subscription)", name: "Qwen3.8-Max" },
      { modelId: "qwen3.8-flash(qwen-subscription)" },
      { broken: true },
    ],
  },
  modes: { currentModeId: "auto", availableModes: [{ id: "plan" }, { id: "default" }] },
};

describe("model id and model list", () => {
  it("splits the subscription format <base>(<authType>) and stays lenient", () => {
    expect(parseQwenModelId("qwen4-max(qwen-subscription)")).toEqual({
      baseModelId: "qwen4-max",
      authType: "qwen-subscription",
    });
    expect(parseQwenModelId("plain-model")).toEqual({ baseModelId: "plain-model", authType: null });
    expect(parseQwenModelId("qwen4-max()")).toEqual({
      baseModelId: "qwen4-max()",
      authType: null,
    });
    expect(parseQwenModelId("")).toBeNull();
  });

  it("reads availableModels in Qwen's order and skips malformed entries", () => {
    const models = selectQwenModels(SESSION_NEW_RESULT);
    expect(models).toEqual([
      {
        value: "qwen4-max(qwen-subscription)",
        label: "Qwen4-Max",
        baseModelId: "qwen4-max",
        authType: "qwen-subscription",
      },
      {
        value: "qwen3.8-max(qwen-subscription)",
        label: "Qwen3.8-Max",
        baseModelId: "qwen3.8-max",
        authType: "qwen-subscription",
      },
      {
        value: "qwen3.8-flash(qwen-subscription)",
        label: "qwen3.8-flash(qwen-subscription)",
        baseModelId: "qwen3.8-flash",
        authType: "qwen-subscription",
      },
    ]);
    expect(selectQwenModels(null)).toEqual([]);
    expect(selectQwenModels({ models: {} })).toEqual([]);
    expect(toQwenModelList([]).source).toBe("unavailable");
    expect(toQwenModelList(models).source).toBe("qwen");
  });

  it("round-trips the composer value through the shared custom-model-value format", () => {
    const encoded = encodeQwenModelValue("qwen4-max(qwen-subscription)");
    expect(encoded).toBe(`custom:${encodeURIComponent(QWEN_CLI_PROVIDER_ID)}:${encodeURIComponent("qwen4-max(qwen-subscription)")}`);
    expect(decodeQwenModelValue(encoded)).toBe("qwen4-max(qwen-subscription)");
    expect(decodeQwenModelValue("custom:opencode-acp:opencode/x")).toBeNull();
    expect(decodeQwenModelValue("builtin-model")).toBeNull();
  });

  it("filters visible models like the opencode composer setting", () => {
    const models = selectQwenModels(SESSION_NEW_RESULT);
    expect(filterVisibleQwenModels(models, undefined).length).toBe(3);
    expect(
      filterVisibleQwenModels(models, ["qwen3.8-flash(qwen-subscription)"]).map((m) => m.value),
    ).toEqual(["qwen3.8-flash(qwen-subscription)"]);
  });

  it("reads effort levels from the reasoning_effort config option (Q15)", () => {
    const result = {
      ...SESSION_NEW_RESULT,
      configOptions: [
        { id: "mode", category: "mode", currentValue: "auto", options: ["auto", "plan"] },
        {
          id: "reasoning_effort",
          category: "thought_level",
          currentValue: "medium",
          options: ["none", "low", "medium", "high", 42, ""],
        },
      ],
    };
    expect(selectQwenEffortLevels(result)).toEqual(["none", "low", "medium", "high"]);
    expect(selectQwenEffortLevels(SESSION_NEW_RESULT)).toEqual([]);
    expect(selectQwenEffortLevels({ configOptions: [{ id: "reasoning_effort" }] })).toEqual([]);
    expect(selectQwenEffortLevels(null)).toEqual([]);
  });

  it("reads effort levels from 0.30.6 object options ({value,name,description})", () => {
    // Bentuk nyata probe 2026-12-29 terhadap qwen 0.30.6: options bukan lagi string polos.
    const result = {
      configOptions: [
        { id: "mode", category: "mode", currentValue: "auto", options: [{ value: "auto" }] },
        {
          id: "reasoning_effort",
          category: "thought_level",
          currentValue: "medium",
          options: [
            { value: "none", name: "Thinking off", description: "Disable thinking for this session" },
            { value: "low", name: "Low", description: "4,096 tokens" },
            { value: "medium", name: "Medium", description: "16,384 tokens" },
            { value: "xhigh", name: "Extra high", description: "262,144 tokens" },
            { name: "tanpa value" },
            { value: "" },
            42,
          ],
        },
      ],
    };
    expect(selectQwenEffortLevels(result)).toEqual(["none", "low", "medium", "xhigh"]);
  });

  it("parses the reactive subscription quota from JSON-RPC error data (Q16)", () => {
    // Bentuk nyata: data.subscriptionQuota {type, memberType, resetAt(unix detik), requestId}.
    expect(
      qwenSubscriptionQuotaFromErrorData({
        details: "You've used up your weekly credits.",
        subscriptionQuota: {
          type: "subscription_quota",
          memberType: "plus",
          resetAt: 1_797_600_000,
          requestId: "req_1",
        },
      }),
    ).toEqual({ memberType: "plus", resetAt: new Date(1_797_600_000 * 1000).toISOString() });
    // Tanpa memberType/resetAt yang sah tetap menghasilkan sinyal bila salah satunya ada.
    expect(
      qwenSubscriptionQuotaFromErrorData({
        subscriptionQuota: { type: "subscription_quota", resetAt: 1_797_600_000 },
      }),
    ).toEqual({ memberType: null, resetAt: new Date(1_797_600_000 * 1000).toISOString() });
    // Bentuk tak dikenal / bukan kuota langganan → null, tidak pernah melempar.
    expect(qwenSubscriptionQuotaFromErrorData(undefined)).toBeNull();
    expect(qwenSubscriptionQuotaFromErrorData({})).toBeNull();
    expect(
      qwenSubscriptionQuotaFromErrorData({ subscriptionQuota: { type: "other" } }),
    ).toBeNull();
    expect(
      qwenSubscriptionQuotaFromErrorData({
        subscriptionQuota: { type: "subscription_quota", resetAt: 0 },
      }),
    ).toBeNull();
  });
});

describe("policy, modes and errors", () => {
  it("maps Fungu modes onto Qwen approval modes, defaulting to ask (`default`)", () => {
    // Mode default ACP binary adalah `auto` — policy Fungu tidak boleh mengandalkannya.
    expect(QWEN_DEFAULT_ACP_MODE).toBe("auto");
    expect(qwenPolicyFromSessionMode("build")).toEqual({ agentMode: "default", autoAllow: "none" });
    expect(qwenPolicyFromSessionMode(undefined)).toEqual({ agentMode: "default", autoAllow: "none" });
    expect(qwenPolicyFromSessionMode("plan")).toEqual({ agentMode: "plan", autoAllow: "none" });
    expect(qwenPolicyFromSessionMode("acceptEdits")).toEqual({
      agentMode: "auto-edit",
      autoAllow: "edits",
    });
    // guarded (Autonomous) = classifier `auto` Qwen: aksi aman lolos, aksi berisiko tetap tanya.
    expect(qwenPolicyFromSessionMode("guarded")).toEqual({ agentMode: "auto", autoAllow: "none" });
    expect(qwenPolicyFromSessionMode("yolo")).toEqual({ agentMode: "yolo", autoAllow: "all" });
    expect(qwenPolicyFromSessionMode("dontAsk")).toEqual({ agentMode: "yolo", autoAllow: "all" });
  });

  it("auto-allows by policy and tool kind like the generic ACP layer expects", () => {
    expect(qwenAutoAllows({ agentMode: "auto-edit", autoAllow: "edits" }, "edit")).toBe(true);
    expect(qwenAutoAllows({ agentMode: "auto-edit", autoAllow: "edits" }, "execute")).toBe(false);
    expect(qwenAutoAllows({ agentMode: "default", autoAllow: "none" }, "edit")).toBe(false);
    expect(qwenAutoAllows({ agentMode: "yolo", autoAllow: "all" }, "execute")).toBe(true);
  });

  it("classifies errors into stable codes (auth by -32000, unlike opencode's text match)", () => {
    expect(classifyQwenError("spawn qwen ENOENT").code).toBe("fungu.qwen.notInstalled");
    expect(
      classifyQwenError(
        "Authentication required: Use /auth to sign in or configure a model first.",
        QWEN_AUTH_ERROR_CODE,
      ).code,
    ).toBe("fungu.qwen.authRequired");
    expect(classifyQwenError("Authentication failed: refresh", QWEN_AUTH_ERROR_CODE).code).toBe(
      "fungu.qwen.authRequired",
    );
    expect(classifyQwenError("qwen exited with code 1").code).toBe("fungu.qwen.processExited");
    expect(classifyQwenError("").code).toBe("fungu.qwen.error");
    expect(isQwenErrorRetryable("fungu.qwen.authRequired")).toBe(false);
    expect(isQwenErrorRetryable("fungu.qwen.notInstalled")).toBe(false);
    expect(isQwenErrorRetryable("fungu.qwen.error")).toBe(true);
  });

  it("detects a lost session by -32002 (opencode uses -32602)", () => {
    expect(isQwenSessionLostError(QWEN_SESSION_LOST_CODE)).toBe(true);
    expect(isQwenSessionLostError(-32602)).toBe(false);
    expect(isQwenSessionLostError(undefined)).toBe(false);
    expect(parseQwenVersion("0.29.8\n")).toBe("0.29.8");
    expect(parseQwenVersion("qwen v1.2.3-beta.1")).toBe("1.2.3-beta.1");
    expect(parseQwenVersion("nope")).toBeNull();
  });
});
