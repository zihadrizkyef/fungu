/**
 * Fungu: menyusun model kanvas dari data sidebar (docs/fungu/pohon-kanvas.md).
 *
 * Urutannya: node yang ada → pohon (`canvas-tree.ts`) → potong ke cabang aktif → tata letak. Fungsi
 * murni; posisi yang diseret, kelompok, dan cabang datang dari pemiliknya lewat parameter.
 */
import type { ProjectTask, ProjectTree, VirtualProject } from "@/project-sidebar/contract.js";
import { taskFocusKey } from "@/project-sidebar/focus.js";
import { compareProjectTaskRows, projectKey } from "@/project-sidebar/view.js";
import type { PromptDraft } from "@/store/promptDraftStore.js";
import {
  CANVAS_SIZES,
  CANVAS_UNASSIGNED_KEY,
  canvasDraftGroupKey,
  canvasProjectHue,
  canvasHolderWidth,
  canvasTaskStatus,
  clampCanvasNodeSize,
  type CanvasModel,
  type CanvasNode,
  type CanvasNoteNode,
  type CanvasPoint,
  type CanvasPositions,
  type CanvasProjectNode,
  type CanvasSizes,
  type CanvasTaskNode,
} from "@/project-sidebar/canvas/canvas-model.js";
import {
  CANVAS_CHIP,
  canvasChipFlow,
  canvasChipWidth,
} from "@/project-sidebar/canvas/canvas-compact.js";
import {
  canvasBranchKeys,
  combinedPositionKey,
  isCombinedCanvasBranch,
} from "@/project-sidebar/canvas/canvas-combined.js";
import {
  inheritCanvasBranch,
  inheritCanvasKeys,
  type CanvasDraftHeir,
} from "@/project-sidebar/canvas/canvas-draft-link.js";
import type { CanvasNote } from "@/project-sidebar/canvas/canvas-note-store.js";
import {
  buildCanvasTree,
  canvasDescendants,
  canvasPath,
  type CanvasTree,
  type CanvasTreeEntry,
} from "@/project-sidebar/canvas/canvas-tree.js";
import {
  canvasGroupKey,
  type CanvasGroup,
  type CanvasParents,
} from "@/project-sidebar/canvas/canvas-tree-store.js";

export interface CanvasModelInput {
  tree: ProjectTree;
  projects: readonly VirtualProject[];
  positions: CanvasPositions;
  sizes: CanvasSizes;
  drafts: readonly PromptDraft[];
  notes: readonly CanvasNote[];
  groups: readonly CanvasGroup[];
  parents: CanvasParents;
  /** Cabang yang diminta; bila tidak tampil, model naik ke leluhur terdekat yang ada. */
  branch: string | null;
  /**
   * Semua project milik Host (bukan hanya yang difokuskan). Membedakan project yang hanya lepas
   * fokus (turunannya ikut tersembunyi) dari project yang sudah dihapus (turunannya naik ke akar).
   */
  knownProjectIds?: ReadonlySet<string>;
}

/** Kebalikan `projectKey`; null untuk kunci node lain. */
function projectIdOfKey(key: string): string | null {
  if (!key.startsWith("[")) return null;
  try {
    const parsed: unknown = JSON.parse(key);
    return Array.isArray(parsed) && parsed.length === 2 && typeof parsed[1] === "string"
      ? parsed[1]
      : null;
  } catch {
    return null;
  }
}

function holderBase() {
  return {
    totalTaskCount: 0,
    hasAttention: false,
    x: 0,
    y: 0,
    width: CANVAS_SIZES.projectWidth as number,
    height: CANVAS_SIZES.projectHeight as number,
  };
}

function rowBase() {
  return {
    x: 0,
    y: 0,
    width: CANVAS_SIZES.taskWidth as number,
    height: CANVAS_SIZES.taskHeight as number,
  };
}

function collectNodes(input: CanvasModelInput): {
  nodes: CanvasNode[];
  entries: CanvasTreeEntry[];
} {
  const { tree, projects, drafts, notes, groups, parents } = input;
  const nodes: CanvasNode[] = [];
  const entries: CanvasTreeEntry[] = [];
  const add = (node: CanvasNode, holdsChildren: boolean, defaultParent: string | null) => {
    nodes.push(node);
    entries.push({ key: node.key, holdsChildren, defaultParent });
  };

  for (const group of groups) {
    const key = canvasGroupKey(group.id);
    add(
      {
        kind: "group",
        key,
        group,
        name: group.name,
        ...holderBase(),
        height: CANVAS_SIZES.groupHeight,
      },
      true,
      null,
    );
  }

  const projectKeys = new Set(projects.map(projectKey));
  const projectKeyById = new Map(projects.map((project) => [project.id, projectKey(project)]));
  const projectNames = new Map(tree.projects.map((project) => [projectKey(project), project.name]));
  for (const project of projects) {
    const key = projectKey(project);
    add(
      {
        kind: "project",
        key,
        name: project.name,
        project,
        hue: canvasProjectHue(key),
        ...holderBase(),
      },
      true,
      null,
    );
  }

  const rows: Array<{ node: CanvasNode; defaultParent: string }> = [];
  const tasks = tree.tasks
    .filter((task) => !task.archived)
    .sort((left, right) => compareProjectTaskRows(left, right, "project"));
  for (const task of tasks) {
    const owner = taskOwnerKey(task);
    rows.push({
      node: {
        kind: "task",
        key: taskFocusKey(task),
        task,
        status: canvasTaskStatus(task),
        unread: Boolean(task.unreadAt),
        ownerName: owner ? (projectNames.get(owner) ?? null) : null,
        hue: owner ? canvasProjectHue(owner) : undefined,
        ...rowBase(),
      },
      // Chat fokus yang baris project-nya sudah hilang tetap terjangkau di Tanpa proyek.
      defaultParent: owner && projectKeys.has(owner) ? owner : CANVAS_UNASSIGNED_KEY,
    });
  }
  const taskIds = new Set(tree.tasks.map((task) => task.taskId));
  for (const draft of drafts) {
    // Chat-nya sudah ada: jangan tampil ganda sambil menunggu settle.
    if (draft.sessionId && taskIds.has(draft.sessionId)) continue;
    const owner = canvasDraftGroupKey(draft);
    // Draf untuk project yang tidak ada di kanvas (tidak difokuskan) tidak ditampilkan.
    if (owner !== CANVAS_UNASSIGNED_KEY && !projectKeys.has(owner)) continue;
    rows.push({
      node: {
        kind: "draft",
        key: `draft:${draft.id}`,
        draft,
        hue: owner === CANVAS_UNASSIGNED_KEY ? undefined : canvasProjectHue(owner),
        ...rowBase(),
      },
      defaultParent: owner,
    });
  }
  // Tanpa proyek hanya digambar bila masih ada isinya yang belum dipindahkan user.
  const usesUnassigned = rows.some(
    ({ node, defaultParent }) => (parents[node.key] ?? defaultParent) === CANVAS_UNASSIGNED_KEY,
  );
  if (usesUnassigned) {
    add(
      { kind: "unassigned", key: CANVAS_UNASSIGNED_KEY, name: "", project: null, ...holderBase() },
      true,
      null,
    );
  }
  for (const row of rows) add(row.node, false, row.defaultParent);

  for (const note of notes) {
    const size = clampCanvasNodeSize(note.width, note.height);
    add(
      { kind: "note", key: `note:${note.id}`, note, x: note.x, y: note.y, ...size },
      false,
      note.projectId === null
        ? null
        : (projectKeyById.get(note.projectId) ?? projectKey({ id: note.projectId, hostId: "" })),
    );
  }
  return { nodes, entries };
}

function taskOwnerKey(task: ProjectTask): string | null {
  return task.projectId === null ? null : projectKey({ id: task.projectId, hostId: task.hostId });
}

/** Cabang yang benar-benar tampil: yang diminta, atau leluhur terdekat yang bisa menjadi cabang. */
function resolveBranch(
  tree: CanvasTree,
  parents: CanvasParents,
  nodes: ReadonlyMap<string, CanvasNode>,
  branch: string | null,
): Pick<CanvasModel, "branch" | "roots"> {
  if (isCombinedCanvasBranch(branch)) {
    const keys = canvasBranchKeys(branch).filter((key) => tree.parentOf.has(key));
    // Node yang induknya juga dipilih sudah digambar di dalam induknya.
    const roots = keys.filter(
      (key) =>
        !canvasPath(tree, key)
          .slice(0, -1)
          .some((ancestor) => keys.includes(ancestor)),
    );
    return { branch: roots.length > 0 ? branch : null, roots };
  }
  const canEnter = (key: string) => {
    const kind = nodes.get(key)?.kind;
    return (
      tree.parentOf.has(key) && (kind === "group" || kind === "project" || kind === "unassigned")
    );
  };
  const seen = new Set<string>();
  let current = branch;
  while (current !== null && !canEnter(current) && !seen.has(current)) {
    seen.add(current);
    current = tree.parentOf.get(current) ?? parents[current] ?? null;
  }
  return current !== null && canEnter(current)
    ? { branch: current, roots: [current] }
    : { branch: null, roots: [] };
}

function applyStoredSize(node: CanvasNode, sizes: CanvasSizes): void {
  const stored = node.kind === "note" ? undefined : sizes[node.key];
  if (!stored) return;
  // Ukuran dari storage divalidasi ulang: data lama/rusak tidak boleh membuat node tak terlihat
  // atau menutupi seluruh kanvas.
  Object.assign(node, clampCanvasNodeSize(stored.width, stored.height));
}

/** Node bebas (catatan yang ditaruh user) tidak ikut alur tata letak. */
function inFlow(node: CanvasNode): boolean {
  return node.kind !== "note" || node.note.auto === true;
}

/**
 * Tata letak pohon mendatar. Node tanpa posisi tersimpan diletakkan relatif terhadap posisi akhir
 * induknya, jadi menyeret induk membawa isinya. `placed` berisi node yang digambar, induk lebih dulu.
 */
function createPlacer(
  childrenOf: (key: string) => readonly string[],
  nodeByKey: ReadonlyMap<string, CanvasNode>,
  positions: CanvasPositions,
) {
  const isChip = (node: CanvasNode): node is CanvasProjectNode =>
    node.kind === "project" && node.compact === true;
  const isRow = (node: CanvasNode) => node.kind === "task" || node.kind === "draft";
  const placed: CanvasNode[] = [];

  /** Menaruh node di slotnya lalu mengembalikan tinggi yang dipakai subtree. */
  const place = (key: string, x: number, y: number): number => {
    const node = nodeByKey.get(key);
    if (!node) return 0;
    if (inFlow(node)) {
      const stored = node.kind === "note" ? undefined : positions[key];
      node.x = stored?.x ?? x;
      node.y = stored?.y ?? y;
    }
    placed.push(node);
    const children = childrenOf(key).flatMap((childKey) => nodeByKey.get(childKey) ?? []);
    // Chip berjejer di bawah nama kelompok; bloknya ikut dihitung ke lebar dan tinggi subtree.
    // Chip yang pernah diseret tetap memesan slotnya.
    const chips = children.filter(isChip);
    let blockWidth = node.width;
    let blockHeight = node.height;
    if (chips.length > 0) {
      const flow = canvasChipFlow(chips.map((chip) => chip.width));
      const top = node.height + CANVAS_CHIP.offset;
      chips.forEach((chip, index) => {
        const slot = flow.points[index]!;
        chip.x = positions[chip.key]?.x ?? node.x + slot.x;
        chip.y = positions[chip.key]?.y ?? node.y + top + slot.y;
        placed.push(chip);
      });
      blockWidth = Math.max(blockWidth, flow.width);
      blockHeight = top + flow.height;
      if (node.kind === "group") node.reach = blockWidth;
    }
    const levelGap =
      node.kind === "group" ? CANVAS_SIZES.groupLevelGap : CANVAS_SIZES.projectLevelGap;
    let offset = 0;
    let previous: CanvasNode | null = null;
    for (const child of children) {
      if (isChip(child)) continue;
      const childKey = child.key;
      if (!inFlow(child)) {
        place(childKey, 0, 0);
        continue;
      }
      if (previous) {
        offset += isRow(previous) && isRow(child) ? CANVAS_SIZES.taskGap : CANVAS_SIZES.branchGap;
      }
      offset += place(childKey, node.x + blockWidth + levelGap, node.y + offset);
      previous = child;
    }
    return Math.max(blockHeight, offset);
  };
  return { place, placed };
}

function layoutNodes(
  roots: readonly string[],
  childrenOf: (key: string) => readonly string[],
  nodeByKey: ReadonlyMap<string, CanvasNode>,
  positions: CanvasPositions,
): CanvasNode[] {
  const { place, placed } = createPlacer(childrenOf, nodeByKey, positions);
  let y = 0;
  for (const root of roots) {
    const node = nodeByKey.get(root);
    if (!node) continue;
    const height = place(root, CANVAS_SIZES.projectX, y);
    if (inFlow(node)) y += height + CANVAS_SIZES.blockGap;
  }
  return placed;
}

/**
 * Tampilan gabungan (docs/fungu/pohon-kanvas.md §Tampilan gabungan): tiap node pilihan disusun
 * seperti di Semua, lalu seluruh bloknya digeser supaya rapat. Tinggi blok dihitung dari alur, bukan
 * dari node yang diseret, supaya blok di bawahnya tidak ikut bergerak selama menyeret.
 */
function layoutCombined(
  { roots, tree }: Pick<CanvasModel, "roots" | "tree">,
  childrenOf: (key: string) => readonly string[],
  nodeByKey: ReadonlyMap<string, CanvasNode>,
  positions: CanvasPositions,
): { placed: CanvasNode[]; shifts: Map<string, CanvasPoint> } {
  // Letak di Semua menjadi acuan geseran, jadi node yang diseret di sini tersimpan dengan benar.
  layoutNodes(tree.childrenOf.get(null) ?? [], childrenOf, nodeByKey, positions);
  const placed: CanvasNode[] = [];
  const shifts = new Map<string, CanvasPoint>();
  let y = 0;
  for (const root of roots) {
    const node = nodeByKey.get(root);
    if (!node) continue;
    const placer = createPlacer(childrenOf, nodeByKey, positions);
    const height = placer.place(root, node.x, node.y);
    const target = positions[combinedPositionKey(root)] ?? { x: CANVAS_SIZES.projectX, y };
    const shift = { x: target.x - node.x, y: target.y - node.y };
    for (const item of placer.placed) {
      item.x += shift.x;
      item.y += shift.y;
      shifts.set(item.key, shift);
      placed.push(item);
    }
    y += height + CANVAS_SIZES.blockGap;
  }
  return { placed, shifts };
}

/** Draf terkirim yang chat-nya sudah ada meminjamkan tempatnya sampai settle menuliskannya. */
function inheritDraftPlaces(input: CanvasModelInput) {
  const heirs: CanvasDraftHeir[] = input.drafts.flatMap((draft) => {
    const task = draft.sessionId
      ? input.tree.tasks.find((item) => item.taskId === draft.sessionId)
      : undefined;
    return task ? [[`draft:${draft.id}`, taskFocusKey(task)] as const] : [];
  });
  return {
    heirs,
    branch: inheritCanvasBranch(input.branch, heirs),
    positions: inheritCanvasKeys(input.positions, heirs),
    sizes: inheritCanvasKeys(input.sizes, heirs),
    parents: inheritCanvasKeys(input.parents, heirs),
  };
}

export function buildCanvasModel(input: CanvasModelInput): CanvasModel {
  const { knownProjectIds } = input;
  const inherited = inheritDraftPlaces(input);
  const { positions, sizes, parents, heirs } = inherited;
  const { nodes, entries } = collectNodes({ ...input, parents });
  const tree = buildCanvasTree(entries, parents, (key) => {
    const projectId = projectIdOfKey(key);
    return projectId !== null && (!knownProjectIds || knownProjectIds.has(projectId));
  });
  const allNodes = new Map(nodes.map((node) => [node.key, node]));
  const { branch, roots } = resolveBranch(tree, parents, allNodes, inherited.branch);

  for (const node of nodes) {
    if (node.kind === "task") {
      // Nama project asli hanya ditampilkan bila letaknya tidak sudah menjelaskannya.
      const holder = canvasPath(tree, node.key)
        .map((key) => allNodes.get(key))
        .findLast((item) => item?.kind === "project");
      if (holder?.key === taskOwnerKey(node.task)) node.ownerName = null;
    }
    if (node.kind === "task" || node.kind === "draft" || node.kind === "note") {
      applyStoredSize(node, sizes);
      continue;
    }
    const children = tree.childrenOf.get(node.key) ?? [];
    const tasks = canvasDescendants(tree, node.key)
      .map((key) => allNodes.get(key))
      .filter((item): item is CanvasTaskNode => item?.kind === "task");
    node.totalTaskCount = tasks.length;
    node.hasAttention = tasks.some((task) => task.status === "attention");
    // Ukuran harus final sebelum tata letak: kolom anak dimulai dari tepi kanan induknya.
    const parent = tree.parentOf.get(node.key);
    if (
      node.kind === "project" &&
      parent &&
      allNodes.get(parent)?.kind === "group" &&
      children.length === 0 &&
      !roots.includes(node.key) &&
      !sizes[node.key]
    ) {
      node.compact = true;
      node.width = canvasChipWidth(node.name);
      node.height = CANVAS_CHIP.height;
    } else {
      node.width = canvasHolderWidth(node.kind, node.name, node.totalTaskCount);
      applyStoredSize(node, sizes);
    }
  }

  const childrenOf = (key: string) => tree.childrenOf.get(key) ?? [];
  const { placed, shifts } = isCombinedCanvasBranch(branch)
    ? layoutCombined({ roots, tree }, childrenOf, allNodes, positions)
    : {
        placed: layoutNodes(
          branch === null ? (tree.childrenOf.get(null) ?? []) : roots,
          childrenOf,
          allNodes,
          positions,
        ),
        shifts: new Map<string, CanvasPoint>(),
      };

  const inBranch = new Set(
    branch === null
      ? tree.parentOf.keys()
      : roots.flatMap((key) => [key, ...canvasDescendants(tree, key)]),
  );
  return {
    nodes: placed,
    projects: placed.filter(
      (node): node is CanvasProjectNode => node.kind === "project" || node.kind === "unassigned",
    ),
    notes: placed.filter((node): node is CanvasNoteNode => node.kind === "note"),
    nodeByKey: new Map(placed.map((node) => [node.key, node])),
    tree,
    allNodes,
    branch,
    roots,
    shifts,
    heirs,
    outsideAttention: nodes.filter(
      (node): node is CanvasTaskNode =>
        node.kind === "task" &&
        node.status === "attention" &&
        tree.parentOf.has(node.key) &&
        !inBranch.has(node.key),
    ),
  };
}
