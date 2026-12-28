// Fungu: composer mode → Claude CLI permission mode (docs/fungu/claude-subscription.md §4).
// Regression: previously only `plan` was forwarded, so Ask before changes / Full access /
// Autonomous chips had no effect on the long-lived `claude -p` process.
import { describe, expect, it } from "vitest";
import {
  buildClaudeChatArgs,
  claudePermissionModeFromSessionMode,
  sameClaudePermissionMode,
  shouldRespawnForClaudePermissionMode,
} from "@zcode/shared/claude-cli";

describe("claudePermissionModeFromSessionMode", () => {
  it("maps the composer catalog (build/plan/guarded/yolo)", () => {
    expect(claudePermissionModeFromSessionMode("build")).toBe("default");
    expect(claudePermissionModeFromSessionMode("plan")).toBe("plan");
    expect(claudePermissionModeFromSessionMode("guarded")).toBe("auto");
    expect(claudePermissionModeFromSessionMode("yolo")).toBe("bypassPermissions");
  });

  it("maps persisted legacy aliases to the same semantics", () => {
    expect(claudePermissionModeFromSessionMode("full-access")).toBe("bypassPermissions");
    expect(claudePermissionModeFromSessionMode("full_access")).toBe("bypassPermissions");
    expect(claudePermissionModeFromSessionMode("agent-full-access")).toBe("bypassPermissions");
    expect(claudePermissionModeFromSessionMode("agent_full_access")).toBe("bypassPermissions");
    expect(claudePermissionModeFromSessionMode("bypassPermissions")).toBe("bypassPermissions");
    expect(claudePermissionModeFromSessionMode("acceptEdits")).toBe("acceptEdits");
    expect(claudePermissionModeFromSessionMode("accept_edits")).toBe("acceptEdits");
    expect(claudePermissionModeFromSessionMode("accept-edits")).toBe("acceptEdits");
    expect(claudePermissionModeFromSessionMode("autoEdit")).toBe("acceptEdits");
    expect(claudePermissionModeFromSessionMode("auto_edit")).toBe("acceptEdits");
    expect(claudePermissionModeFromSessionMode("auto-edit")).toBe("acceptEdits");
    expect(claudePermissionModeFromSessionMode("edit")).toBe("acceptEdits");
    expect(claudePermissionModeFromSessionMode("read-only")).toBe("plan");
    expect(claudePermissionModeFromSessionMode("read_only")).toBe("plan");
    expect(claudePermissionModeFromSessionMode("dontAsk")).toBe("dontAsk");
    expect(claudePermissionModeFromSessionMode("auto")).toBe("auto");
    expect(claudePermissionModeFromSessionMode("default")).toBe("default");
  });

  it("returns null (no flag) for absent or unknown modes", () => {
    expect(claudePermissionModeFromSessionMode(undefined)).toBeNull();
    expect(claudePermissionModeFromSessionMode(null)).toBeNull();
    expect(claudePermissionModeFromSessionMode("")).toBeNull();
    expect(claudePermissionModeFromSessionMode("   ")).toBeNull();
    expect(claudePermissionModeFromSessionMode("agent")).toBeNull();
    expect(claudePermissionModeFromSessionMode("some-future-mode")).toBeNull();
  });

  it("ignores surrounding whitespace", () => {
    expect(claudePermissionModeFromSessionMode(" yolo ")).toBe("bypassPermissions");
    expect(claudePermissionModeFromSessionMode(" build")).toBe("default");
  });
});

describe("buildClaudeChatArgs permission mode", () => {
  it("memberi tahu Claude CLI bahwa chat merender gambar", () => {
    const args = buildClaudeChatArgs();
    expect(args[args.indexOf("--append-system-prompt") + 1]).toContain("![description](");
  });

  it("forwards the mapped mode as --permission-mode", () => {
    expect(buildClaudeChatArgs({ permissionMode: "bypassPermissions" })).toContain(
      "--permission-mode",
    );
    expect(buildClaudeChatArgs({ permissionMode: "acceptEdits" }).at(-1)).toBe("acceptEdits");
    expect(buildClaudeChatArgs({ permissionMode: "default" })).toEqual(
      expect.arrayContaining(["--permission-mode", "default"]),
    );
  });

  it("omits the flag when no mode is requested", () => {
    expect(buildClaudeChatArgs()).not.toContain("--permission-mode");
    expect(buildClaudeChatArgs({ permissionMode: null })).not.toContain("--permission-mode");
  });
});

describe("sameClaudePermissionMode", () => {
  it("treats null as the CLI default (Manual)", () => {
    expect(sameClaudePermissionMode(null, "default")).toBe(true);
    expect(sameClaudePermissionMode("default", null)).toBe(true);
    expect(sameClaudePermissionMode(undefined, "default")).toBe(true);
    expect(sameClaudePermissionMode(null, "bypassPermissions")).toBe(false);
    expect(sameClaudePermissionMode("plan", "plan")).toBe(true);
    expect(sameClaudePermissionMode("plan", "acceptEdits")).toBe(false);
  });
});

describe("shouldRespawnForClaudePermissionMode", () => {
  it("requires a respawn to ENTER bypassPermissions", () => {
    // 原因：CLI 拒绝 mid-session 进入 bypass（bypass_not_launched），只能从 spawn 旗标进入。
    expect(shouldRespawnForClaudePermissionMode(null, "bypassPermissions")).toBe(true);
    expect(shouldRespawnForClaudePermissionMode("default", "bypassPermissions")).toBe(true);
    expect(shouldRespawnForClaudePermissionMode("acceptEdits", "bypassPermissions")).toBe(true);
    expect(shouldRespawnForClaudePermissionMode("bypassPermissions", "bypassPermissions")).toBe(
      false,
    );
  });

  it("lets every other transition use set_permission_mode", () => {
    expect(shouldRespawnForClaudePermissionMode("bypassPermissions", "default")).toBe(false);
    expect(shouldRespawnForClaudePermissionMode("bypassPermissions", "acceptEdits")).toBe(false);
    expect(shouldRespawnForClaudePermissionMode("default", "acceptEdits")).toBe(false);
    expect(shouldRespawnForClaudePermissionMode(null, null)).toBe(false);
    expect(shouldRespawnForClaudePermissionMode(null, "default")).toBe(false);
    expect(shouldRespawnForClaudePermissionMode("default", null)).toBe(false);
  });
});
