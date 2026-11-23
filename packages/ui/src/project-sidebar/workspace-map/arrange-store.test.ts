import { describe, expect, it } from "vitest";
import {
  ARRANGE_STORAGE_KEY,
  defaultArrange,
  parseArrange,
  positionOrder,
  serializeArrange,
  sortByPosition,
  type MapTidyShape,
} from "./arrange-store.js";
import type { MapBranch } from "./map-forest.js";
import type { MapTask } from "./model.js";

function task(id: string, projectKey: string): MapTask {
  return {
    id,
    title: id,
    status: "idle",
    projectKey,
    hostId: "local",
    workspacePath: "/w",
    lastActivityAt: 0,
    updatedAt: 0,
    pinned: false,
    unread: false,
  };
}

function branch(key: string, chats: string[], children: MapBranch[] = []): MapBranch {
  const tasks = chats.map((id) => task(id, key));
  return {
    card: {
      kind: "project",
      project: {
        key,
        id: key,
        hostId: "local",
        name: key,
        pinned: false,
        online: true,
        totalChats: tasks.length,
        doneCount: 0,
        tasks,
      },
    },
    children,
    chats: tasks,
  };
}

const box = (x: number, y: number, w = 300, h = 70) => ({ x, y, w, h });

describe("arrange store (T-262)", () => {
  it("starts with the sideways shape and no stored order", () => {
    const arrange = defaultArrange();
    expect(arrange.shape).toBe("rapi");
    expect(arrange.order.size).toBe(0);
    expect(parseArrange(null)).toEqual(arrange);
    expect(parseArrange("bukan json")).toEqual(arrange);
    expect(parseArrange(JSON.stringify({ shape: "aneh", order: 4 }))).toEqual(arrange);
  });

  it("round-trips the shape and the order", () => {
    const arrange = {
      shape: "bagan" as MapTidyShape,
      order: new Map([
        ["", ["b", "a"]],
        ["a", ["task:a2", "task:a1"]],
      ]),
    };
    const parsed = parseArrange(serializeArrange(arrange));
    expect(parsed.shape).toBe("bagan");
    expect(parsed.order.get("")).toEqual(["b", "a"]);
    expect(parsed.order.get("a")).toEqual(["task:a2", "task:a1"]);
    expect(ARRANGE_STORAGE_KEY).toBe("fungu:project-map:arrange");
  });

  it("drops unusable order entries instead of failing", () => {
    const parsed = parseArrange(
      JSON.stringify({
        shape: "akar",
        order: {
          "": ["a", "a", 3, ""],
          a: "bukan array",
          b: ["task:b1"],
        },
      }),
    );
    expect(parsed.shape).toBe("akar");
    expect(parsed.order.get("")).toEqual(["a"]);
    expect(parsed.order.has("a")).toBe(false);
    expect(parsed.order.get("b")).toEqual(["task:b1"]);
  });

  it("reads the order off the canvas: y for the sideways shapes, x for bagan", () => {
    const boxes = new Map([
      ["a", box(0, 200)],
      ["b", box(0, 0)],
      ["c", box(400, 100)],
    ]);
    expect(sortByPosition(["a", "b", "c"], boxes, "rapi")).toEqual(["b", "c", "a"]);
    expect(sortByPosition(["a", "b", "c"], boxes, "akar")).toEqual(["b", "c", "a"]);
    // Bagan reads left to right, then top to bottom for the tie (a and b share x).
    expect(sortByPosition(["c", "a", "b"], boxes, "bagan")).toEqual(["b", "a", "c"]);
    // Cards without a box (folded or filtered away) go last in their old order.
    expect(sortByPosition(["a", "ghost", "b"], boxes, "rapi")).toEqual(["b", "a", "ghost"]);
  });

  it("keeps the order the user left, not the data order (zenwel example)", () => {
    // Forest order: zenwel, seraapp, fungu, sipilone.
    const roots = [
      branch("zenwel", ["z1", "z2"]),
      branch("seraapp", ["s1"]),
      branch("fungu", ["f1"]),
      branch("sipilone", ["p1"]),
    ];
    // The user dragged them into: zenwel, fungu, sipilone, seraapp.
    const boxes = new Map([
      ["zenwel", box(0, 0)],
      ["fungu", box(0, 130)],
      ["sipilone", box(0, 260)],
      ["seraapp", box(0, 390)],
      ["task:z1", box(400, 40)],
      ["task:z2", box(400, 90)],
    ]);
    const order = positionOrder(roots, boxes, "rapi");
    expect(order.get("")).toEqual(["zenwel", "fungu", "sipilone", "seraapp"]);
    expect(order.get("zenwel")).toEqual(["task:z1", "task:z2"]);
    expect(order.get("fungu")).toEqual(["task:f1"]);
    // Children without boxes keep their forest order.
    expect(order.get("seraapp")).toEqual(["task:s1"]);
  });

  it("orders a node's child branches and chats together by position", () => {
    const inner = branch("inner", ["i1"]);
    const outer = branch("outer", ["o1"], [inner]);
    const boxes = new Map([
      ["outer", box(0, 0)],
      ["inner", box(400, 300)],
      ["task:o1", box(400, 100)],
    ]);
    const order = positionOrder([outer], boxes, "rapi");
    expect(order.get("outer")).toEqual(["task:o1", "inner"]);
  });
});
