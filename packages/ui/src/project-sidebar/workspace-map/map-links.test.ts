import { describe, expect, it } from "vitest";
import {
  DEFAULT_LINK_PORTS,
  EMPTY_LINK_PORTS,
  clearLinkPorts,
  isInSubtree,
  linkEdgeHover,
  linkPortsMap,
  linkWirePath,
  middlePort,
  nearestEdge,
  parseLinkPorts,
  planDetach,
  planLink,
  portAnchor,
  portsFor,
  serializeLinkPorts,
  setLinkPorts,
  type MapLinkNode,
} from "./map-links.js";

describe("link ports store", () => {
  it("falls back to the legacy right → left wire", () => {
    expect(portsFor(EMPTY_LINK_PORTS, "task:a")).toEqual(DEFAULT_LINK_PORTS);
  });

  it("round-trips stored ports and clamps the position", () => {
    const pair = {
      from: { side: "bottom" as const, t: 0 },
      to: { side: "top" as const, t: 2 },
    };
    const state = setLinkPorts(EMPTY_LINK_PORTS, "task:a", pair);
    expect(state.ports["task:a"]).toEqual({
      from: { side: "bottom", t: 0.08 },
      to: { side: "top", t: 0.92 },
    });
    expect(parseLinkPorts(serializeLinkPorts(state))).toEqual(state);
    expect(new Map(linkPortsMap(state))).toEqual(new Map(Object.entries(state.ports)));
  });

  it("clears one entry without touching the others", () => {
    let state = setLinkPorts(EMPTY_LINK_PORTS, "a", DEFAULT_LINK_PORTS);
    state = setLinkPorts(state, "b", DEFAULT_LINK_PORTS);
    const cleared = clearLinkPorts(state, "a");
    expect(Object.keys(cleared.ports)).toEqual(["b"]);
    expect(clearLinkPorts(cleared, "missing")).toBe(cleared);
  });

  it("drops corrupt entries instead of failing", () => {
    expect(parseLinkPorts(null)).toEqual(EMPTY_LINK_PORTS);
    expect(parseLinkPorts("not json")).toEqual(EMPTY_LINK_PORTS);
    expect(parseLinkPorts("[1,2]")).toEqual(EMPTY_LINK_PORTS);
    expect(parseLinkPorts(JSON.stringify({ ports: { a: { from: { side: "north" } } } }))).toEqual(
      EMPTY_LINK_PORTS,
    );
    expect(
      parseLinkPorts(
        JSON.stringify({
          ports: { a: { from: { side: "top", t: 0.2 }, to: { side: "left", t: 0.6 } } },
        }),
      ),
    ).toEqual({ ports: { a: { from: { side: "top", t: 0.2 }, to: { side: "left", t: 0.6 } } } });
  });
});

describe("link rules (K-97)", () => {
  const node = (key: string, parentKey: string | null = null, hostId = "local"): MapLinkNode => ({
    key,
    kind: "node",
    projectId: `id-${key}`,
    parentKey,
    hostId,
  });
  const chat = (key: string, parentKey: string | null, hostId = "local"): MapLinkNode => ({
    key,
    kind: "task",
    projectId: parentKey ? `id-${parentKey}` : undefined,
    parentKey,
    hostId,
  });
  const tree = (entries: MapLinkNode[]) => new Map(entries.map((entry) => [entry.key, entry]));

  it("re-parents a node under another node of the same host", () => {
    const nodes = tree([node("a"), node("b")]);
    expect(planLink(nodes, "a", "b")).toEqual({
      ok: true,
      kind: "node-under-node",
      parentKey: "a",
      parentId: "id-a",
      childKey: "b",
      childId: "id-b",
      hostId: "local",
    });
  });

  it("moves a chat into a node", () => {
    const nodes = tree([node("a"), chat("task:t1", "b")]);
    expect(planLink(nodes, "a", "task:t1")).toMatchObject({
      ok: true,
      kind: "chat-in-node",
      parentId: "id-a",
      taskId: "t1",
    });
  });

  it("refuses a chat as the parent", () => {
    const nodes = tree([chat("task:parent", "a"), node("a"), node("b")]);
    expect(planLink(nodes, "task:parent", "b")).toEqual({
      ok: false,
      reason: "source-not-parent",
    });
  });

  it("refuses a node under itself or under its own descendant", () => {
    const nodes = tree([node("a"), node("b", "a"), node("c", "b")]);
    expect(planLink(nodes, "a", "a")).toEqual({ ok: false, reason: "same" });
    expect(planLink(nodes, "c", "a")).toEqual({ ok: false, reason: "cycle" });
    expect(isInSubtree(nodes, "c", "a")).toBe(true);
    expect(isInSubtree(nodes, "a", "c")).toBe(false);
  });

  it("refuses a link across hosts", () => {
    const nodes = tree([node("a"), node("remote", null, "remote")]);
    expect(planLink(nodes, "a", "remote")).toEqual({ ok: false, reason: "cross-host" });
  });

  it("refuses unknown cards and the placeholder branch", () => {
    const nodes = tree([node("a"), { key: "unassigned", kind: "other", hostId: "local" }]);
    expect(planLink(nodes, "a", "missing")).toEqual({ ok: false, reason: "unknown" });
    expect(planLink(nodes, "a", "unassigned")).toEqual({
      ok: false,
      reason: "target-not-child",
    });
  });

  it("detaches a child node to the root and keeps a root or a chat alone", () => {
    const nodes = tree([node("a"), node("b", "a"), chat("task:t1", "b")]);
    expect(planDetach(nodes, "b")).toEqual({
      ok: true,
      kind: "node-to-root",
      childKey: "b",
      childId: "id-b",
      hostId: "local",
    });
    expect(planDetach(nodes, "a")).toEqual({ ok: false, reason: "already-root" });
    expect(planDetach(nodes, "task:t1")).toEqual({ ok: false, reason: "target-not-child" });
    expect(planDetach(nodes, "missing")).toEqual({ ok: false, reason: "unknown" });
  });
});

describe("wire geometry", () => {
  const box = { x: 100, y: 50, w: 200, h: 60 };

  it("anchors a port on every side", () => {
    expect(portAnchor(box, { side: "left", t: 0.5 })).toMatchObject({ x: 100, y: 80, nx: -1 });
    expect(portAnchor(box, { side: "right", t: 0.25 })).toMatchObject({ x: 300, y: 65, nx: 1 });
    expect(portAnchor(box, { side: "top", t: 0.5 })).toMatchObject({ x: 200, y: 50, ny: -1 });
    expect(portAnchor(box, { side: "bottom", t: 0.75 })).toMatchObject({ x: 250, y: 110, ny: 1 });
    expect(portAnchor(box, { side: "right", t: 0.5 }, 42)).toMatchObject({ x: 342, y: 80 });
  });

  it("shows the connect dot anywhere along the hovered edge", () => {
    const right = nearestEdge(box, 295, 80);
    expect(right).toMatchObject({ side: "right", distance: 5, length: 60, along: 30 });
    expect(middlePort("right")).toEqual({ side: "right", t: 0.5 });
    // Middle of the right edge, from just inside and from just outside the border.
    expect(linkEdgeHover(box, 295, 80)?.port).toEqual({ side: "right", t: 0.5 });
    expect(linkEdgeHover(box, 305, 80)?.port).toEqual({ side: "right", t: 0.5 });
    // The whole edge counts, not only its middle (revised 2026-11-20).
    expect(linkEdgeHover(box, 297, 55)?.port).toEqual({ side: "right", t: 0.5 });
    expect(linkEdgeHover(box, 297, 105)?.port).toEqual({ side: "right", t: 0.5 });
    // Deeper inside the card the title/content wins again.
    expect(linkEdgeHover(box, 290, 80)).toBeNull();
    // Too far outside the border is no longer the edge.
    expect(linkEdgeHover(box, 315, 80)).toBeNull();
    // Top edge: anywhere along it shows the top dot.
    expect(linkEdgeHover(box, 200, 55)?.port).toEqual({ side: "top", t: 0.5 });
    expect(linkEdgeHover(box, 120, 53)?.port).toEqual({ side: "top", t: 0.5 });
    expect(linkEdgeHover(box, 200, 30)).toBeNull();
  });

  it("draws any side pair and stops the arrow short of the card", () => {
    const rightToLeft = linkWirePath(
      { x: 0, y: 0, w: 200, h: 40 },
      { side: "right", t: 0.5 },
      { x: 300, y: 100, w: 200, h: 40 },
      { side: "left", t: 0.5 },
    );
    expect(rightToLeft.startsWith("M200,20 ")).toBe(true);
    expect(rightToLeft.endsWith("294,120")).toBe(true);

    const bottomToTop = linkWirePath(
      { x: 0, y: 0, w: 200, h: 40 },
      { side: "bottom", t: 0.25 },
      { x: 300, y: 100, w: 200, h: 40 },
      { side: "top", t: 0.75 },
    );
    expect(bottomToTop.startsWith("M50,40 ")).toBe(true);
    expect(bottomToTop.endsWith("450,94")).toBe(true);
  });
});
