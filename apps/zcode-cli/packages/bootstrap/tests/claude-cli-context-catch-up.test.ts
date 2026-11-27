// Fungu: cross-engine catch-up rules (docs/claude-subscription.md §6).
import { describe, expect, it } from "vitest";
import type { MessageWithParts } from "@zcode/contracts";
import {
  formatCatchUp,
  selectUnseenMessages,
} from "../src/claude-cli-runtime/contextCatchUp.js";

let seq = 0;
function message(
  engine: "claude" | "runtime",
  role: "user" | "assistant",
  text: string,
  created: number,
): MessageWithParts {
  seq += 1;
  const id = `msg_${seq}`;
  return {
    info: {
      id,
      sessionID: "ses_1",
      role,
      time: { created },
      agent: engine === "claude" ? "claude-cli" : "build",
      ...(role === "assistant" && engine === "runtime"
        ? { providerId: "opencode-go", modelId: "deepseek-v4.1-flash" }
        : {}),
      semantics: {
        origin: role === "user" ? "real_user" : "agent_runtime",
        kind: role === "user" ? "user_prompt" : "assistant_response",
        uiVisibility: "visible",
        providerVisibility: "visible",
        transcriptVisibility: "visible",
      },
    },
    parts: [{ id: `prt_${seq}`, sessionID: "ses_1", messageID: id, type: "text", text }],
  } as unknown as MessageWithParts;
}

const texts = (messages: MessageWithParts[]): string[] =>
  messages.map((m) => (m.parts[0] as { text: string }).text);

describe("claude-cli context catch-up", () => {
  const history = [
    message("claude", "user", "ingat KODE", 10),
    message("claude", "assistant", "KODE dicatat", 11),
    message("runtime", "user", "ingat WARNA", 20),
    message("runtime", "assistant", "WARNA dicatat", 21),
  ];

  it("gives Claude the turns run on another engine after its last message", () => {
    expect(texts(selectUnseenMessages(history, "claude"))).toEqual([
      "ingat WARNA",
      "WARNA dicatat",
    ]);
  });

  it("gives Claude the whole history when it has no message yet", () => {
    expect(selectUnseenMessages(history.slice(2), "claude")).toHaveLength(2);
  });

  it("gives the runtime only Claude turns after its last message and after process start", () => {
    const withClaude = [
      ...history,
      message("claude", "user", "sebelum restart", 30),
      message("claude", "assistant", "jawaban lama", 31),
      message("claude", "user", "setelah restart", 50),
      message("claude", "assistant", "jawaban baru", 51),
    ];
    expect(texts(selectUnseenMessages(withClaude, "runtime", 40))).toEqual([
      "setelah restart",
      "jawaban baru",
    ]);
    expect(selectUnseenMessages(history, "runtime", 0)).toEqual([]);
  });

  it("skips hidden and synthetic messages", () => {
    const hidden = message("runtime", "user", "reminder", 22);
    (hidden.info as { semantics: { origin: string } }).semantics.origin = "system_reminder";
    expect(texts(selectUnseenMessages([...history, hidden], "claude"))).not.toContain("reminder");
  });

  it("formats a labelled block and returns undefined when empty", () => {
    const block = formatCatchUp(selectUnseenMessages(history, "claude"));
    expect(block).toContain("<conversation_catch_up>");
    expect(block).toContain("[User]\ningat WARNA");
    expect(block).toContain("[Assistant (opencode-go/deepseek-v4.1-flash)]\nWARNA dicatat");
    expect(formatCatchUp([])).toBeUndefined();
  });

  it("keeps the newest turns when the block is too long", () => {
    const many = Array.from({ length: 60 }, (_, i) => message("runtime", "user", `pesan ${i}`, i));
    const block = formatCatchUp(many) ?? "";
    expect(block).toContain("(older history truncated)");
    expect(block).toContain("pesan 59");
    expect(block).not.toContain("pesan 5\n");
  });
});
