import { describe, expect, it } from "vitest";
import {
  basenameOfPath,
  cardFolderChip,
  middleTruncate,
  folderChipOf,
  formatTokenCount,
  isPlaceholderTitle,
  taskDetailOf,
  titleRevealOn,
} from "./cards.js";
import type { MapTask } from "./model.js";

function task(overrides: Partial<MapTask> = {}): MapTask {
  return {
    id: "t",
    title: "Task",
    status: "idle",
    projectKey: "p",
    hostId: "local",
    workspacePath: "C:/kerja/proyek",
    lastActivityAt: 0,
    updatedAt: 0,
    pinned: false,
    unread: false,
    ...overrides,
  };
}

describe("taskDetailOf", () => {
  it("puts a persisted failure above everything else", () => {
    const failed = task({ lastError: "  CLI berhenti  ", goalTitle: "Rapikan peta" });
    expect(taskDetailOf(failed)).toEqual({ kind: "error", text: "CLI berhenti" });
  });

  it("falls back to the goal objective when there is no failure", () => {
    expect(taskDetailOf(task({ goalTitle: "Rapikan peta" }))).toEqual({
      kind: "goal",
      text: "Rapikan peta",
    });
  });

  it("has nothing to show for a plain chat", () => {
    expect(taskDetailOf(task())).toEqual({ kind: "none", text: "" });
  });
});

describe("basenameOfPath", () => {
  it("handles posix and windows separators", () => {
    expect(basenameOfPath("/home/zihad/Fungu")).toBe("Fungu");
    expect(basenameOfPath("C:\\Users\\zihad\\Documents\\Fungu")).toBe("Fungu");
  });

  it("ignores trailing separators", () => {
    expect(basenameOfPath("C:/kerja/fungu/")).toBe("fungu");
    expect(basenameOfPath("C:/")).toBe("C:");
  });

  it("returns an empty string for an empty path", () => {
    expect(basenameOfPath("")).toBe("");
    expect(basenameOfPath("   ")).toBe("");
  });
});

describe("folderChipOf (T-256, legacy ChipFolder)", () => {
  it("shows the folder name of every chat, inherited or not", () => {
    expect(folderChipOf(task({ workspacePath: "C:/kerja/proyek" }))).toBe("proyek");
    expect(folderChipOf(task({ workspacePath: "C:/kerja/lain\\" }))).toBe("lain");
  });

  it("cuts a long name in the middle at 18 letters", () => {
    expect(folderChipOf(task({ workspacePath: "D:/a/android-zenwel-dev-staging" }))).toBe(
      "android-z…-staging",
    );
  });

  it("shows nothing without a folder", () => {
    expect(folderChipOf(task({ workspacePath: "" }))).toBeNull();
  });
});

describe("formatTokenCount", () => {
  it("writes small counts as-is", () => {
    expect(formatTokenCount(850)).toBe("850");
    expect(formatTokenCount(0)).toBe("0");
  });

  it("uses the compact rb/jt suffixes the legacy card used", () => {
    expect(formatTokenCount(12_400)).toBe("12,4rb");
    expect(formatTokenCount(124_000)).toBe("124rb");
    expect(formatTokenCount(1_200_000)).toBe("1,2jt");
  });
});

describe("isPlaceholderTitle", () => {
  it("treats empty and placeholder titles as untitled", () => {
    for (const title of ["", "  ", "New chat", "new session", " New Session "]) {
      expect(isPlaceholderTitle(title)).toBe(true);
    }
  });

  it("keeps real titles", () => {
    expect(isPlaceholderTitle("Perbaiki login")).toBe(false);
    expect(isPlaceholderTitle("New chat flow")).toBe(false);
  });
});

describe("titleRevealOn", () => {
  it("reveals only when a placeholder becomes a real title", () => {
    expect(titleRevealOn("New chat", "Perbaiki login")).toBe(true);
    expect(titleRevealOn("New session", "Rapikan peta")).toBe(true);
  });

  it("ignores a title that was already real, or an unchanged placeholder", () => {
    expect(titleRevealOn("Perbaiki login", "Perbaiki logout")).toBe(false);
    expect(titleRevealOn("New chat", "New chat")).toBe(false);
    expect(titleRevealOn("Perbaiki login", "New chat")).toBe(false);
  });
});

describe("cardFolderChip (T-256, legacy ChipFolder)", () => {
  it("shows the folder even when it is named like the card", () => {
    expect(cardFolderChip("D:/Dev/Fungu")).toBe("Fungu");
  });

  it("cuts a long folder name in the middle at 12 letters", () => {
    expect(cardFolderChip("D:/Dev/android-zenwel-dev")).toBe("androi…l-dev");
    expect(middleTruncate("android-zenwel-dev", 12)).toHaveLength(12);
  });

  it("shows nothing without a folder", () => {
    expect(cardFolderChip(undefined)).toBeNull();
    expect(cardFolderChip("")).toBeNull();
  });
});
