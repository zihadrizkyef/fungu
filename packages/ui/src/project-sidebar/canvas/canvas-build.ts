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
  collapsed: ReadonlySet<string>;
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
    childCount: 0,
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
  for (const draft of drafts) {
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

/** Cabang yang benar-benar tampil: yang diminta, atau leluhur tersimpannya yang masih ada. */
function resolveBranch(tree: CanvasTree, parents: CanvasParents, branch: string | null) {
  const seen = new Set<string>();
  let current = branch;
  while (current !== null && !tree.parentOf.has(current) && !seen.has(current)) {
    seen.add(current);
    current = parents[current] ?? null;
  }
  return current !== null && tree.parentOf.has(current) ? current : null;
}

function applyStoredSize(node: CanvasNode, sizes: CanvasSizes): void {
  const stored = node.kind === "note" ? undefined : sizes[node.key];
  if (!stored) return;
  // Ukuran dari storage divalidasi ulang: data lama/rusak tidak boleh membuat node tak terlihat
  // atau menutupi seluruh kanvas.
  Object.assign(node, clampCanvasNodeSize(stored.width, stored.height));
}

/**
 * Tata letak pohon mendatar. Node tanpa posisi tersimpan diletakkan relatif terhadap posisi akhir
 * induknya, jadi menyeret induk membawa isinya. Mengembalikan node yang digambar, induk lebih dulu.
 */
function layoutNodes(
  roots: readonly string[],
  visibleChildren: (key: string) => readonly string[],
  nodeByKey: ReadonlyMap<string, CanvasNode>,
  positions: CanvasPositions,
): CanvasNode[] {
  const inFlow = (node: CanvasNode) => node.kind !== "note" || node.note.auto === true;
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
    const children = visibleChildren(key).flatMap((childKey) => nodeByKey.get(childKey) ?? []);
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

  let y = 0;
  for (const root of roots) {
    const node = nodeByKey.get(root);
    if (!node) continue;
    const height = place(root, CANVAS_SIZES.projectX, y);
    if (inFlow(node)) y += height + CANVAS_SIZES.blockGap;
  }
  return placed;
}

export function buildCanvasModel(input: CanvasModelInput): CanvasModel {
  const { collapsed, positions, sizes, parents, knownProjectIds } = input;
  const { nodes, entries } = collectNodes(input);
  const tree = buildCanvasTree(entries, parents, (key) => {
    const projectId = projectIdOfKey(key);
    return projectId !== null && (!knownProjectIds || knownProjectIds.has(projectId));
  });
  const allNodes = new Map(nodes.map((node) => [node.key, node]));
  const branch = resolveBranch(tree, parents, input.branch);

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
    node.childCount = children.length;
    node.totalTaskCount = tasks.length;
    node.hasAttention = tasks.some((task) => task.status === "attention");
    // Ukuran harus final sebelum tata letak: kolom anak dimulai dari tepi kanan induknya.
    // Chip dihitung murni dari data; `childCount` sudah mencakup isi yang dilipat.
    const parent = tree.parentOf.get(node.key);
    if (
      node.kind === "project" &&
      parent &&
      allNodes.get(parent)?.kind === "group" &&
      node.childCount === 0 &&
      node.key !== branch &&
      !sizes[node.key]
    ) {
      node.compact = true;
      node.width = canvasChipWidth(node.name);
      node.height = CANVAS_CHIP.height;
    } else {
      node.width = canvasHolderWidth(node.kind, node.name, node.childCount);
      applyStoredSize(node, sizes);
    }
  }

  const placed = layoutNodes(
    branch === null ? (tree.childrenOf.get(null) ?? []) : [branch],
    // Cabang yang sedang dimasuki selalu terbuka walau dilipat di tampilan Semua.
    (key) => (collapsed.has(key) && key !== branch ? [] : (tree.childrenOf.get(key) ?? [])),
    allNodes,
    positions,
  );

  const inBranch = new Set(
    branch === null ? tree.parentOf.keys() : [branch, ...canvasDescendants(tree, branch)],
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
    outsideAttention: nodes.filter(
      (node): node is CanvasTaskNode =>
        node.kind === "task" &&
        node.status === "attention" &&
        tree.parentOf.has(node.key) &&
        !inBranch.has(node.key),
    ),
  };
}
