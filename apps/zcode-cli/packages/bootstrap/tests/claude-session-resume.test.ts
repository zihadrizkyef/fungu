import { describe, expect, it } from "vitest";
import { createSessionId, type SessionEntryInfo, type SessionStorePort } from "@zcode/contracts";
import { KUNCI_ENTRY_SESI_CLAUDE } from "../src/app/claudeChatSession.js";
import { bacaSesiClaude, simpanSesiClaude } from "../src/app/claudeSessionResume.js";

const sessionId = createSessionId("uji-resume");

describe("bacaSesiClaude / simpanSesiClaude (T-212)", () => {
  it("menyimpan session_id sebagai entri generik tanpa mengubah skema", async () => {
    const tersimpan: SessionEntryInfo[] = [];
    const store = {
      saveSessionEntry: async (entri: SessionEntryInfo) => {
        tersimpan.push(entri);
      },
    } as unknown as SessionStorePort;
    await simpanSesiClaude(store, sessionId, {
      sessionId: "sesi-claude-abc",
      model: "claude-haiku-5-5",
      effort: "low",
    });
    expect(tersimpan).toHaveLength(1);
    expect(tersimpan[0]).toMatchObject({
      id: `${KUNCI_ENTRY_SESI_CLAUDE}:${sessionId}`,
      sessionID: sessionId,
      type: KUNCI_ENTRY_SESI_CLAUDE,
    });
    expect(tersimpan[0]?.data).toEqual({
      sessionId: "sesi-claude-abc",
      model: "claude-haiku-5-5",
      effort: "low",
    });
  });

  it("membaca entri terakhir sebagai nilai resume", async () => {
    const store = {
      sessionEntries: async () => [
        { data: { sessionId: "lama" } },
        { data: { sessionId: "terbaru", model: "opus" } },
      ],
    } as unknown as SessionStorePort;
    expect(await bacaSesiClaude(store, sessionId)).toEqual({
      sessionId: "terbaru",
      model: "opus",
    });
  });

  it("mengembalikan null bila store tidak menyediakan entri", async () => {
    expect(await bacaSesiClaude(undefined, sessionId)).toBeNull();
    expect(await bacaSesiClaude({} as unknown as SessionStorePort, sessionId)).toBeNull();
  });

  it("tidak melempar saat store gagal dibaca", async () => {
    const store = {
      sessionEntries: async () => {
        throw new Error("store rusak");
      },
    } as unknown as SessionStorePort;
    expect(await bacaSesiClaude(store, sessionId)).toBeNull();
  });
});
