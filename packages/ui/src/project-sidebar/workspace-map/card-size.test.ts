import { describe, expect, it } from "vitest";
import {
  FOLDED_PROJECT_MIN_HEIGHT,
  MIN_CARD_HEIGHT,
  MORE_CARD_HEIGHT,
  cardContentHeight,
  cardMinHeight,
  countLines,
  nameLines,
} from "./card-size.js";
import type { MapProject, MapTask } from "./model.js";

const task = (title: string, overrides: Partial<MapTask> = {}): MapTask => ({
  id: "t1",
  title,
  status: "idle",
  projectKey: "p",
  hostId: "local",
  workspacePath: "/w",
  lastActivityAt: 0,
  updatedAt: 0,
  pinned: false,
  unread: false,
  ...overrides,
});

const project = (name: string, overrides: Partial<MapProject> = {}): MapProject => ({
  key: "p",
  id: "p",
  hostId: "local",
  name,
  pinned: false,
  online: true,
  totalChats: 0,
  doneCount: 0,
  tasks: [],
  ...overrides,
});

describe("countLines", () => {
  const measure = (text: string): number => text.length * 10;

  it("keeps short text on one line", () => {
    expect(countLines("halo dunia", 200, measure)).toBe(1);
  });

  it("wraps at spaces", () => {
    expect(countLines("aaaa bbbb cccc", 90, measure)).toBe(2);
  });

  it("breaks a word wider than a line anywhere", () => {
    expect(countLines("x".repeat(25), 100, measure)).toBe(3);
  });
});

describe("cardContentHeight", () => {
  it("is never lower than the legacy one-line card (20 + 19 + 33 = 72 > 70 floor)", () => {
    expect(cardContentHeight({ kind: "task", task: task("Hi") }, 300)).toBe(72);
    expect(cardContentHeight({ kind: "root" }, 300)).toBeGreaterThan(MIN_CARD_HEIGHT);
  });

  it("keeps the thin +N card low", () => {
    expect(cardContentHeight({ kind: "more" }, 300)).toBe(MORE_CARD_HEIGHT);
  });

  it("grows with a long chat name and with a narrower card", () => {
    const title = "Perbaiki halaman login yang error ketika sesi habis dan pengguna kembali";
    const wide = cardContentHeight({ kind: "task", task: task(title) }, 300);
    const narrow = cardContentHeight({ kind: "task", task: task(title) }, 190);
    expect(wide).toBeGreaterThan(MIN_CARD_HEIGHT);
    expect(narrow).toBeGreaterThan(wide);
  });

  it("leaves less room for the name when a pill and a star share the row", () => {
    const title = "Satu dua tiga empat lima enam tujuh delapan";
    const plain = nameLines(title, 300 - 28 - 16 - 28);
    const busy = cardContentHeight(
      { kind: "task", task: task(title, { status: "attention", pinned: true }) },
      300,
    );
    const calm = cardContentHeight({ kind: "task", task: task(title) }, 300);
    expect(plain).toBeGreaterThanOrEqual(1);
    expect(busy).toBeGreaterThanOrEqual(calm);
  });

  it("adds the mini preview to a folded project that has chats", () => {
    const open = cardContentHeight({ kind: "project", project: project("Olsera POS") }, 300);
    const folded = cardContentHeight(
      { kind: "project", project: project("Olsera POS", { tasks: [task("a")] }), folded: true },
      300,
    );
    expect(folded).toBeGreaterThan(open);
  });

  it("adds a row for the draft marker and one for the detail line (T-193)", () => {
    const base = cardContentHeight({ kind: "task", task: task("Hi") }, 300);
    const both = cardContentHeight(
      { kind: "task", task: task("Hi"), hasDraft: true, hasDetail: true },
      300,
    );
    const one = cardContentHeight({ kind: "task", task: task("Hi"), hasDraft: true }, 300);
    expect(one).toBeGreaterThan(base);
    expect(both).toBeGreaterThan(one);
  });

  it("keeps room for a pill on every status, so an idle chat wraps earlier than before", () => {
    const title = "Memperbaiki laporan penjualan bulanan toko cabang utara";
    const idle = cardContentHeight({ kind: "task", task: task(title, { status: "idle" }) }, 220);
    const failed = cardContentHeight(
      { kind: "task", task: task(title, { status: "failed" }) },
      220,
    );
    expect(failed).toBeGreaterThanOrEqual(idle);
    // A card with a pill reserves more title space than the same card without one.
    const narrow = cardContentHeight({ kind: "task", task: task(title) }, 190);
    expect(narrow).toBeGreaterThan(MIN_CARD_HEIGHT);
  });

  it("gives a folded project at least the legacy 160 px", () => {
    const folded = cardContentHeight(
      { kind: "project", project: project("A", { tasks: [task("a")] }), folded: true },
      300,
    );
    expect(folded).toBe(FOLDED_PROJECT_MIN_HEIGHT);
  });

  it("uses the legacy 14/19 px name line (T-246 P7)", () => {
    // 20 frame + 1 × 19 + 34 two-line summary + 33 bottom row = 106 (legacy `tinggiIsi`).
    const height = cardContentHeight({ kind: "task", task: task("Hi"), hasDetail: true }, 300);
    expect(height).toBe(106);
  });

  it("keeps the legacy bottom row on every project and group card (T-256)", () => {
    // 20 frame + 19 name + 33 bottom row = 72, like the legacy `tinggiIsi`.
    expect(cardContentHeight({ kind: "project", project: project("Fungu") }, 300)).toBe(72);
    expect(cardContentHeight({ kind: "group", group: project("Printer") }, 300)).toBe(72);
    expect(cardContentHeight({ kind: "root" }, 300)).toBe(72);
  });
});

describe("cardMinHeight", () => {
  it("lets only the thin +N card go below 70 px", () => {
    expect(cardMinHeight("project")).toBe(MIN_CARD_HEIGHT);
    expect(cardMinHeight("group")).toBe(MIN_CARD_HEIGHT);
    expect(cardMinHeight("task")).toBe(MIN_CARD_HEIGHT);
    expect(cardMinHeight("more")).toBe(MORE_CARD_HEIGHT);
  });
});
