import { describe, expect, it } from "vitest";
import {
  MAP_CHAT_PAGE,
  chatTabOf,
  chatsInTab,
  countChatTabs,
  decrementArchived,
  matchesChatQuery,
  mergeChatPage,
  pageChats,
  remainingChats,
  withoutChat,
} from "./chat-list.js";
import type { MapChatRow } from "./model.js";

function row(overrides: Partial<MapChatRow> = {}): MapChatRow {
  return {
    id: "t1",
    title: "Chat",
    status: "idle",
    archived: false,
    updatedAt: 1,
    workspacePath: "C:/kerja",
    ...overrides,
  };
}

describe("chatTabOf", () => {
  it("puts a finished chat under Beres", () => {
    expect(chatTabOf({ status: "done", archived: false })).toBe("done");
  });

  it("counts a finished but archived chat as Arsip, not Beres", () => {
    expect(chatTabOf({ status: "done", archived: true })).toBe("archived");
  });

  it("keeps every other status under Aktif", () => {
    for (const status of ["attention", "running", "failed", "waiting", "draft", "idle"] as const) {
      expect(chatTabOf({ status, archived: false })).toBe("active");
    }
  });
});

describe("countChatTabs", () => {
  it("adds up to the project total", () => {
    const rows = [
      row({ id: "a", status: "running" }),
      row({ id: "b", status: "done" }),
      row({ id: "c", status: "done" }),
      row({ id: "d", archived: true, status: "done" }),
    ];
    const counts = countChatTabs(rows);
    expect(counts).toEqual({ active: 1, done: 2, archived: 1 });
    expect(counts.active + counts.done + counts.archived).toBe(rows.length);
  });
});

describe("matchesChatQuery", () => {
  it("matches case-insensitively and ignores surrounding spaces", () => {
    expect(matchesChatQuery({ title: "Rapikan Peta" }, "  peta ")).toBe(true);
    expect(matchesChatQuery({ title: "Rapikan Peta" }, "kanvas")).toBe(false);
  });

  it("matches everything on an empty query", () => {
    expect(matchesChatQuery({ title: "Apa saja" }, "   ")).toBe(true);
  });
});

describe("chatsInTab", () => {
  const rows = [
    row({ id: "old", updatedAt: 10 }),
    row({ id: "new", title: "Rapikan peta", updatedAt: 30 }),
    row({ id: "done", status: "done", updatedAt: 20 }),
    row({ id: "gone", archived: true, updatedAt: 25 }),
  ];

  it("lists only the requested tab, newest first", () => {
    expect(chatsInTab(rows, "active").map((r) => r.id)).toEqual(["new", "old"]);
    expect(chatsInTab(rows, "done").map((r) => r.id)).toEqual(["done"]);
    expect(chatsInTab(rows, "archived").map((r) => r.id)).toEqual(["gone"]);
  });

  it("combines tab and search", () => {
    expect(chatsInTab(rows, "active", "peta").map((r) => r.id)).toEqual(["new"]);
  });
});

describe("paging", () => {
  const rows = Array.from({ length: MAP_CHAT_PAGE + 5 }, (_, index) => row({ id: `t${index}` }));

  it("shows one page and reports the rest", () => {
    expect(pageChats(rows, MAP_CHAT_PAGE)).toHaveLength(MAP_CHAT_PAGE);
    expect(remainingChats(rows.length, MAP_CHAT_PAGE)).toBe(5);
  });

  it("never reports a negative remainder", () => {
    expect(remainingChats(3, 10)).toBe(0);
  });

  it("appends a page without duplicating rows", () => {
    const merged = mergeChatPage(rows.slice(0, 2), rows.slice(1, 4));
    expect(merged.map((r) => r.id)).toEqual(["t0", "t1", "t2", "t3"]);
  });
});

describe("archive bookkeeping", () => {
  it("drops a row after a restore", () => {
    expect(withoutChat([row({ id: "a" }), row({ id: "b" })], "a").map((r) => r.id)).toEqual(["b"]);
  });

  it("decrements the archive tab without going negative", () => {
    const counts = { active: 2, done: 1, archived: 1 };
    expect(decrementArchived(counts, "archived").archived).toBe(0);
    expect(decrementArchived({ active: 0, done: 0, archived: 0 }, "archived").archived).toBe(0);
  });
});
