// Fungu: opt-in dan parser kanal anak opencode (docs/fungu/subagent-panel-claude.md, bagian opencode).
// Contoh params disalin dari fixture ACP asli (tests/fixtures/opencode-subagent-acp.jsonl).
import { describe, expect, it } from "vitest";
import {
  ACP_INITIALIZE_PARAMS,
  OPENCODE_CHILD_SESSION_UPDATES,
  OPENCODE_CHILD_UPDATE_METHOD,
  parseOpencodeChildUpdate,
} from "@zcode/shared/opencode";

const CHILD_ID = "ses_db154b8d5ffenWxAYZRzYcXSky";
const PARENT_ID = "ses_db154cc97ffe6U3kSfiwnC7Phs";

describe("opencode child session opt-in", () => {
  it("asks for live child session updates in initialize capabilities", () => {
    expect(OPENCODE_CHILD_SESSION_UPDATES).toBe("opencode/child-session-updates");
    expect(OPENCODE_CHILD_UPDATE_METHOD).toBe("opencode/session/child_update");
    expect(ACP_INITIALIZE_PARAMS.clientCapabilities._meta).toEqual({
      [OPENCODE_CHILD_SESSION_UPDATES]: true,
    });
  });
});

describe("parseOpencodeChildUpdate", () => {
  it("parses a status notification, keeping depth and title", () => {
    const parsed = parseOpencodeChildUpdate({
      rootSessionId: PARENT_ID,
      childSessionId: CHILD_ID,
      parentSessionId: PARENT_ID,
      depth: 1,
      title: "Read CATATAN.md and ls",
      type: "status",
      status: "created",
    });
    expect(parsed).toEqual({
      childSessionId: CHILD_ID,
      parentSessionId: PARENT_ID,
      depth: 1,
      title: "Read CATATAN.md and ls",
      kind: "status",
      status: "created",
    });
  });

  it("parses an update notification, keeping the ACP SessionUpdate verbatim", () => {
    const update = {
      sessionUpdate: "agent_message_chunk",
      messageId: "msg_24eab4765001NAAfKqIO2bxaWG",
      content: { type: "text", text: "I'll do both tasks." },
    };
    const parsed = parseOpencodeChildUpdate({
      rootSessionId: PARENT_ID,
      childSessionId: CHILD_ID,
      parentSessionId: PARENT_ID,
      depth: 1,
      title: "Read CATATAN.md and ls",
      type: "update",
      update,
    });
    expect(parsed?.kind).toBe("update");
    expect(parsed?.update).toEqual(update);
    expect(parsed?.status).toBeUndefined();
  });

  it("defaults depth to 1 and title to empty when absent", () => {
    const parsed = parseOpencodeChildUpdate({
      childSessionId: CHILD_ID,
      parentSessionId: PARENT_ID,
      type: "status",
      status: "running",
    });
    expect(parsed?.depth).toBe(1);
    expect(parsed?.title).toBe("");
  });

  it("returns null for malformed params", () => {
    expect(parseOpencodeChildUpdate(null)).toBeNull();
    expect(parseOpencodeChildUpdate(undefined)).toBeNull();
    expect(parseOpencodeChildUpdate("nope")).toBeNull();
    expect(parseOpencodeChildUpdate({})).toBeNull();
    expect(parseOpencodeChildUpdate({ childSessionId: "", parentSessionId: PARENT_ID, type: "status" })).toBeNull();
    expect(parseOpencodeChildUpdate({ childSessionId: CHILD_ID, parentSessionId: "", type: "status" })).toBeNull();
    expect(parseOpencodeChildUpdate({ childSessionId: CHILD_ID, parentSessionId: PARENT_ID })).toBeNull();
    expect(
      parseOpencodeChildUpdate({ childSessionId: CHILD_ID, parentSessionId: PARENT_ID, type: "created" }),
    ).toBeNull();
  });
});
