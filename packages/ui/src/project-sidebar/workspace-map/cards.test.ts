import { describe, expect, it } from "vitest";
import {
  basenameOfPath,
  cardFolderChip,
  folderChipOf,
  formatTokenCount,
  isPlaceholderTitle,
  projectHasInfoRow,
  taskDetailOf,
  titleRevealOn,
} from "./cards.js";
import type { MapProject, MapTask } from "./model.js";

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

function project(overrides: Partial<MapProject> = {}): MapProject {
  return {
    key: "p",
    id: "p",
    hostId: "local",
    name: "Proyek",
    pinned: false,
    online: true,
    totalChats: 1,
    doneCount: 0,
    primaryPath: "C:/kerja/proyek",
    tasks: [],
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

describe("folderChipOf", () => {
  it("stays quiet when the chat runs in the project's own folder", () => {
    expect(folderChipOf(task(), project())).toBeNull();
  });

  it("treats separators and case as the same folder", () => {
    expect(folderChipOf(task({ workspacePath: "c:\\kerja\\proyek\\" }), project())).toBeNull();
  });

  it("shows the folder name when the chat runs elsewhere", () => {
    expect(folderChipOf(task({ workspacePath: "C:/kerja/lain" }), project())).toBe("lain");
  });

  it("shows nothing for unassigned chats or a project without a root", () => {
    expect(
      folderChipOf(task({ workspacePath: "C:/lain" }), project({ unassigned: true })),
    ).toBeNull();
    expect(
      folderChipOf(task({ workspacePath: "C:/lain" }), project({ primaryPath: undefined })),
    ).toBeNull();
    expect(folderChipOf(task(), null)).toBeNull();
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

describe("cardFolderChip (T-246 P10)", () => {
  it("hides a folder named like the card", () => {
    expect(cardFolderChip("Fungu", "D:/Dev/Fungu")).toBeNull();
    expect(cardFolderChip("fungu ", "D:\\Dev\\Fungu\\")).toBeNull();
  });

  it("shows a folder that says something else", () => {
    expect(cardFolderChip("Zenwel", "D:/Dev/android-zenwel-dev")).toBe("android-zenwel-dev");
  });

  it("shows nothing without a folder", () => {
    expect(cardFolderChip("Printer", undefined)).toBeNull();
    expect(cardFolderChip("Printer", "")).toBeNull();
  });
});

describe("projectHasInfoRow (T-246 P9)", () => {
  it("is compact when the folder repeats the name", () => {
    expect(projectHasInfoRow(project({ name: "proyek" }))).toBe(false);
  });

  it("keeps the row for a distinct folder", () => {
    expect(projectHasInfoRow(project({ name: "Olsera" }))).toBe(true);
  });

  it("keeps the row for a missing folder or an offline project", () => {
    expect(projectHasInfoRow(project({ name: "proyek", rootMissing: true }))).toBe(true);
    expect(projectHasInfoRow(project({ name: "proyek", online: false }))).toBe(true);
  });

  it("is compact for the branch without a project", () => {
    expect(projectHasInfoRow(project({ name: "", unassigned: true, primaryPath: undefined }))).toBe(
      false,
    );
  });
});
