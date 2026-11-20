import { describe, expect, it } from "vitest";
import {
  DEFAULT_LINK_PORTS,
  EMPTY_LINK_PORTS,
  clearLinkPorts,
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
import {
  EMPTY_GROUP_STATE,
  claimChat,
  createGroup,
  moveProjectToGroup,
  type MapGroupState,
} from "./group-store.js";

/**
 * Group tree used by the rules: g1 at the top, g2 inside it, g3 scoped to project
 * "p" with chat t1 claimed, and project "p2" living inside g1.
 */
function state(): MapGroupState {
  let next = EMPTY_GROUP_STATE;
  next = createGroup(next, { id: "g1", name: "G1", parent: { kind: "root" } });
  next = createGroup(next, { id: "g2", name: "G2", parent: { kind: "group", id: "g1" } });
  next = createGroup(next, { id: "g3", name: "G3", parent: { kind: "project", projectKey: "p" } });
  next = claimChat(next, "t1", "g3");
  next = moveProjectToGroup(next, "p2", "g1");
  return next;
}

const group = (id: string): MapLinkNode => ({ key: `group:${id}`, kind: "group", groupId: id });
const project = (key: string): MapLinkNode => ({ key, kind: "project", projectKey: key });
const chat = (id: string, projectKey: string): MapLinkNode => ({
  key: `task:${id}`,
  kind: "task",
  taskId: id,
  projectKey,
});

describe("planLink", () => {
  const groups = state();

  it("puts one group under another", () => {
    const plan = planLink(groups, group("g1"), group("g2"));
    expect(plan).toMatchObject({
      ok: true,
      kind: "group-under-group",
      childGroupId: "g2",
      parentGroupId: "g1",
      childKey: "group:g2",
      parentKey: "group:g1",
    });
  });

  it("refuses a group into its own subtree", () => {
    expect(planLink(groups, group("g2"), group("g1"))).toEqual({
      ok: false,
      reason: "cycle",
    });
  });

  it("puts a project only inside a map-level group", () => {
    expect(planLink(groups, group("g1"), project("p"))).toMatchObject({
      ok: true,
      kind: "project-under-group",
      projectKey: "p",
      groupId: "g1",
    });
    expect(planLink(groups, group("g3"), project("p"))).toEqual({
      ok: false,
      reason: "project-in-project",
    });
  });

  it("puts a group under a project unless the group still holds a project", () => {
    expect(planLink(groups, project("p"), group("g2"))).toMatchObject({
      ok: true,
      kind: "group-under-project",
      groupId: "g2",
      projectKey: "p",
    });
    expect(planLink(groups, project("p"), group("g1"))).toEqual({
      ok: false,
      reason: "group-holds-project",
    });
  });

  it("claims a chat only into a group of its own project", () => {
    expect(planLink(groups, group("g3"), chat("t2", "p"))).toMatchObject({
      ok: true,
      kind: "chat-in-group",
      taskId: "t2",
      groupId: "g3",
    });
    expect(planLink(groups, group("g3"), chat("t3", "q"))).toEqual({
      ok: false,
      reason: "chat-scope",
    });
    // A map-level group has no project scope, so it cannot hold any chat.
    expect(planLink(groups, group("g1"), chat("t2", "p"))).toEqual({
      ok: false,
      reason: "chat-scope",
    });
  });

  it("refuses chats with children, projects inside projects and self links", () => {
    expect(planLink(groups, chat("t1", "p"), group("g3"))).toEqual({
      ok: false,
      reason: "source-not-parent",
    });
    expect(planLink(groups, project("p"), project("q"))).toEqual({
      ok: false,
      reason: "project-in-project",
    });
    expect(planLink(groups, project("p"), chat("t2", "p"))).toEqual({
      ok: false,
      reason: "chat-under-project",
    });
    expect(planLink(groups, group("g1"), group("g1"))).toEqual({ ok: false, reason: "same" });
  });
});

describe("planDetach", () => {
  const groups = state();

  it("takes a group back to the top level", () => {
    expect(planDetach(groups, group("g2"))).toMatchObject({
      ok: true,
      kind: "group-to-root",
      groupId: "g2",
    });
    expect(planDetach(groups, group("g1"))).toEqual({ ok: false, reason: "already-root" });
  });

  it("takes a project out of its group", () => {
    expect(planDetach(groups, project("p2"))).toMatchObject({
      ok: true,
      kind: "project-to-root",
      projectKey: "p2",
    });
    expect(planDetach(groups, project("p"))).toEqual({ ok: false, reason: "already-root" });
  });

  it("releases a claimed chat, but not a chat that lives under its project", () => {
    expect(planDetach(groups, chat("t1", "p"))).toMatchObject({
      ok: true,
      kind: "chat-release",
      taskId: "t1",
    });
    expect(planDetach(groups, chat("t9", "p"))).toEqual({
      ok: false,
      reason: "already-root",
    });
  });
});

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
        JSON.stringify({ ports: { a: { from: { side: "top", t: 0.2 }, to: { side: "left", t: 0.6 } } } }),
      ),
    ).toEqual({ ports: { a: { from: { side: "top", t: 0.2 }, to: { side: "left", t: 0.6 } } } });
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
