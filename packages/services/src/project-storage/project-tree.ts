import type { DatabaseSync } from "node:sqlite";
import type { VirtualProject } from "#src/project-storage/contract.js";

/** Split out of project-repository.ts to stay under the architecture 800-line cap. */

export function readProjects(db: DatabaseSync, includeDeleted = true): VirtualProject[] {
  const roots = db
    .prepare(
      "SELECT project_id,root_path,position,is_primary FROM project_roots ORDER BY position,root_path",
    )
    .all();
  return db
    .prepare(
      `SELECT * FROM projects ${includeDeleted ? "" : "WHERE deleted=0"} ORDER BY position,project_id`,
    )
    .all()
    .map((row) => ({
      id: String(row.project_id),
      hostId: String(row.host_id),
      name: String(row.name),
      nameOverridden: row.name_overridden === 1,
      parentId: row.parent_id == null ? null : String(row.parent_id),
      position: Number(row.position),
      pinned: row.pinned === 1,
      deleted: row.deleted === 1,
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
      roots: roots
        .filter((root) => root.project_id === row.project_id)
        .map((root) => ({
          rootPath: String(root.root_path),
          position: Number(root.position),
          isPrimary: root.is_primary === 1,
        })),
    }));
}

export function requireProject(db: DatabaseSync, id: string): VirtualProject {
  const project = readProjects(db).find((entry) => entry.id === id);
  if (!project) throw new Error("project.not-found");
  return project;
}

/**
 * Map tree parent resolution (K-97). Explicit input is validated: the parent must exist, be
 * alive, belong to the same host, and not be the node itself or one of its descendants
 * (`project.invalid-parent`). Without explicit input the stored parent is kept; when the stored
 * parent row is gone, deleted, or on another host, the node becomes a root again — this is also
 * the restore rule ("restoring a node whose parent is still deleted lifts it to the root").
 */
export function resolveParentId(
  projects: VirtualProject[],
  id: string,
  hostId: string,
  parentIdInput: string | null | undefined,
): string | null {
  if (parentIdInput !== undefined) {
    if (parentIdInput === null) return null;
    const parent = projects.find((project) => project.id === parentIdInput);
    if (!parent || parent.deleted || parent.hostId !== hostId)
      throw new Error("project.invalid-parent");
    const seen = new Set<string>();
    let cursor: string | null = parent.id;
    while (cursor !== null && !seen.has(cursor)) {
      if (cursor === id) throw new Error("project.invalid-parent");
      seen.add(cursor);
      cursor = projects.find((project) => project.id === cursor)?.parentId ?? null;
    }
    return parent.id;
  }
  const stored = projects.find((project) => project.id === id)?.parentId ?? null;
  if (stored === null) return null;
  const parent = projects.find((project) => project.id === stored);
  return parent && !parent.deleted && parent.hostId === hostId ? stored : null;
}

/**
 * K-97: one folder = one node. A folder that is already a root of another alive project is
 * rejected; the reuseExistingRoot path intentionally returns the owner instead, so callers run
 * this after that early return. The saved project itself is excluded (`selfId`).
 */
export function assertFolderNotOwned(
  db: DatabaseSync,
  hostId: string,
  selfId: string,
  roots: readonly string[],
): void {
  if (!roots.length) return;
  const ownedByOthers = new Set(
    db
      .prepare(`
      SELECT r.root_path FROM project_roots r JOIN projects p ON p.project_id=r.project_id
      WHERE p.host_id=? AND p.deleted=0 AND p.project_id<>?
    `)
      .all(hostId, selfId)
      .map((row) => String(row.root_path)),
  );
  if (roots.some((root) => ownedByOthers.has(root)))
    throw new Error("project.root-owned-by-other");
}

/**
 * Read-only: own primary root, or the primary root of the nearest ancestor that has one
 * (effective folder, K-97). Inherited folders are never stored in project_roots; they are
 * derived on use. Returns null when neither the node nor any ancestor has a root. The visited
 * set makes a corrupted cyclic chain safe.
 */
export function readEffectiveRootPath(
  projects: VirtualProject[],
  projectId: string,
): string | null {
  const seen = new Set<string>();
  let cursor = projects.find((project) => project.id === projectId);
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    const primary = cursor.roots.find((root) => root.isPrimary)?.rootPath;
    if (primary) return primary;
    const fallback = cursor.roots[0]?.rootPath;
    if (fallback) return fallback;
    const parentId = cursor.parentId ?? null;
    cursor = parentId ? projects.find((project) => project.id === parentId) : undefined;
  }
  return null;
}

/**
 * K-97: deleting a node soft-deletes its whole subtree in one statement; the recursive CTE
 * collects descendants by parent_id. The anchor requires the node itself to be alive, so
 * deleting an already-deleted node is a no-op, and the depth guard stops a corrupted cyclic
 * chain from looping forever.
 */
export function deleteProjectSubtree(db: DatabaseSync, id: string, hostId: string): void {
  db.prepare(`
  WITH RECURSIVE subtree(project_id,depth) AS (
    SELECT project_id,0 FROM projects WHERE project_id=? AND deleted=0 AND host_id=?
    UNION ALL
    SELECT c.project_id,s.depth+1 FROM projects c JOIN subtree s ON c.parent_id=s.project_id WHERE s.depth<1000
  )
  UPDATE projects SET deleted=1,deleted_at=?,updated_at=? WHERE project_id IN (SELECT project_id FROM subtree)
`).run(id, hostId, Date.now(), Date.now());
}
