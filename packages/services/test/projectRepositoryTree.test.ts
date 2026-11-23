// Map tree of node = project (K-97, T-266): parent_id column, per-parent unique names,
// one-folder-one-node ownership, subtree delete, restore-to-root, inherited effective folder,
// and moveTask into folder-less nodes. Repository level plus prepareSession inheritance.
import { DatabaseSync } from "node:sqlite";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { addProjectSchema, PROJECT_SCHEMA_SQL } from "../src/project-storage/schema.js";
import { ProjectRepository } from "../src/project-storage/project-repository.js";
import { createProjectService } from "../src/project/index.js";
import type { VirtualProject } from "../src/project-storage/repository-contract.js";

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length) await rm(tempDirs.pop()!, { recursive: true, force: true });
});

async function tempBase(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "fungu-t266-"));
  tempDirs.push(dir);
  return dir;
}

function createDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  // Core tasks table; addProjectSchema appends the project/host columns via ensureColumns.
  db.exec(`CREATE TABLE IF NOT EXISTS tasks (
    workspace_key TEXT NOT NULL, workspace_path TEXT NOT NULL, workspace_identity TEXT,
    task_id TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', mode TEXT NOT NULL DEFAULT 'build',
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    last_unread_at INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0,
    title_overridden INTEGER NOT NULL DEFAULT 0, meta_json TEXT NOT NULL DEFAULT '{}',
    execution_directories TEXT, worktree_root TEXT,
    PRIMARY KEY (workspace_key, task_id))`);
  addProjectSchema(db);
  for (const hostId of ["local", "remote"])
    db.prepare("INSERT INTO hosts(host_id,kind,position) VALUES(?,?,0)").run(
      hostId,
      hostId === "local" ? "local" : "server",
    );
  return db;
}

function insertTask(
  db: DatabaseSync,
  input: { workspacePath: string; taskId: string; hostId?: string },
): void {
  const hostId = input.hostId ?? "local";
  db.prepare(
    `INSERT INTO tasks(workspace_key,workspace_path,task_id,created_at,updated_at,host_id,root_path,project_id,handoff_pending)
    VALUES(?,?,?,?,0,?,?,NULL,0)`,
  ).run(input.workspacePath, input.workspacePath, input.taskId, 0, hostId, input.workspacePath);
}

function readProject(repo: ProjectRepository, id: string, includeDeleted = false): VirtualProject {
  const project = repo
    .readTree({ includeTasks: false, includeDeleted })
    .projects.find((entry) => entry.id === id);
  expect(project, `project ${id} should exist`).toBeDefined();
  return project!;
}

describe("ProjectRepository map tree (K-97)", () => {
  it("creates a child under a valid parent and reads parentId back", () => {
    const repo = new ProjectRepository(createDb());
    const parent = repo.saveProject({ name: "Bara" });
    const child = repo.saveProject({ name: "frontend", parentId: parent.id });
    expect(child.parentId).toBe(parent.id);
    expect(readProject(repo, child.id).parentId).toBe(parent.id);
    // explicit null moves the node back to the root
    const moved = repo.saveProject({ id: child.id, parentId: null });
    expect(moved.parentId).toBe(null);
    const reattached = repo.saveProject({ id: child.id, parentId: parent.id });
    expect(reattached.parentId).toBe(parent.id);
  });

  it("rejects a missing, deleted, or foreign-host parent", () => {
    const db = createDb();
    const repo = new ProjectRepository(db);
    expect(() => repo.saveProject({ name: "x", parentId: "missing" })).toThrow(
      "project.invalid-parent",
    );
    const deleted = repo.saveProject({ name: "deleted" });
    repo.deleteProject(deleted.id);
    expect(() => repo.saveProject({ name: "x", parentId: deleted.id })).toThrow(
      "project.invalid-parent",
    );
    const foreign = repo.saveProject({ name: "foreign" });
    const repoRemote = new ProjectRepository(db, "remote");
    // remote hosts require exactly one root; give it one so the parent check is what fires
    expect(() =>
      repoRemote.saveProject({ name: "x", roots: ["C:/remote/x"], parentId: foreign.id }),
    ).toThrow("project.invalid-parent");
  });

  it("rejects cycles: parent cannot be the node itself or its descendant", () => {
    const repo = new ProjectRepository(createDb());
    const a = repo.saveProject({ name: "a" });
    const b = repo.saveProject({ name: "b", parentId: a.id });
    const c = repo.saveProject({ name: "c", parentId: b.id });
    expect(() => repo.saveProject({ id: a.id, parentId: a.id })).toThrow("project.invalid-parent");
    expect(() => repo.saveProject({ id: a.id, parentId: c.id })).toThrow("project.invalid-parent");
    expect(() => repo.saveProject({ id: b.id, parentId: c.id })).toThrow("project.invalid-parent");
  });

  it("allows equal sibling names under different parents, suffixes within one parent", () => {
    const repo = new ProjectRepository(createDb());
    const p1 = repo.saveProject({ name: "p1" });
    const p2 = repo.saveProject({ name: "p2" });
    expect(repo.saveProject({ name: "frontend", parentId: p1.id }).name).toBe("frontend");
    expect(repo.saveProject({ name: "frontend", parentId: p2.id }).name).toBe("frontend");
    expect(repo.saveProject({ name: "frontend", parentId: p1.id }).name).toBe("frontend (2)");
    // root rows share one parent key (''), so root names still de-duplicate among themselves
    expect(repo.saveProject({ name: "solo" }).name).toBe("solo");
    expect(repo.saveProject({ name: "solo" }).name).toBe("solo (2)");
  });

  it("rejects a folder owned by another alive node; reuse returns the owner", async () => {
    const repo = new ProjectRepository(createDb());
    const folder = join(await tempBase(), "shared");
    const owner = repo.saveProject({ name: "owner", roots: [folder] });
    expect(() => repo.saveProject({ name: "other", roots: [folder] })).toThrow(
      "project.root-owned-by-other",
    );
    const reused = repo.saveProject({ reuseExistingRoot: true, roots: [folder] });
    expect(reused.id).toBe(owner.id);
    // the owner itself may still be saved with its own folder (self is excluded)
    expect(repo.saveProject({ id: owner.id, name: "owner-renamed" }).name).toBe("owner-renamed");
    // a deleted owner frees the folder for a new node
    repo.deleteProject(owner.id);
    expect(repo.saveProject({ name: "other", roots: [folder] }).name).toBe("other");
  });

  it("soft-deletes the whole subtree and leaves other branches untouched", () => {
    const repo = new ProjectRepository(createDb());
    const a = repo.saveProject({ name: "a" });
    const b = repo.saveProject({ name: "b", parentId: a.id });
    const c = repo.saveProject({ name: "c", parentId: b.id });
    const other = repo.saveProject({ name: "other" });
    repo.deleteProject(a.id);
    expect(readProject(repo, a.id, true).deleted).toBe(true);
    expect(readProject(repo, b.id, true).deleted).toBe(true);
    expect(readProject(repo, c.id, true).deleted).toBe(true);
    expect(readProject(repo, other.id).deleted).toBe(false);
    // deleting again is a no-op, not an error
    expect(() => repo.deleteProject(a.id)).not.toThrow();
  });

  it("restores a node to the root when its parent is still deleted", () => {
    const repo = new ProjectRepository(createDb());
    const parent = repo.saveProject({ name: "p" });
    const child = repo.saveProject({ name: "child", parentId: parent.id });
    repo.deleteProject(child.id);
    expect(repo.saveProject({ restoreProjectId: child.id, roots: [] }).parentId).toBe(parent.id);
    const orphan = repo.saveProject({ name: "orphan", parentId: parent.id });
    repo.deleteProject(parent.id);
    const restored = repo.saveProject({ restoreProjectId: orphan.id, roots: [] });
    expect(restored.parentId).toBe(null);
    expect(restored.deleted).toBe(false);
  });

  it("effectiveRootPath prefers the own primary root, then the nearest ancestor folder", async () => {
    const repo = new ProjectRepository(createDb());
    const ancestorFolder = join(await tempBase(), "ancestor");
    const grand = repo.saveProject({ name: "grand", roots: [ancestorFolder] });
    const parent = repo.saveProject({ name: "parent", parentId: grand.id });
    const child = repo.saveProject({ name: "child", parentId: parent.id });
    expect(repo.effectiveRootPath(grand.id)).toBe(ancestorFolder);
    expect(repo.effectiveRootPath(parent.id)).toBe(ancestorFolder);
    expect(repo.effectiveRootPath(child.id)).toBe(ancestorFolder);
    const ownFolder = join(await tempBase(), "own");
    const own = repo.saveProject({ name: "own", parentId: grand.id, roots: [ownFolder] });
    expect(repo.effectiveRootPath(own.id)).toBe(ownFolder);
    const orphan = repo.saveProject({ name: "orphan" });
    expect(repo.effectiveRootPath(orphan.id)).toBe(null);
  });

  it("moveTask into a folder-less node uses the inherited folder without adding a root", async () => {
    const db = createDb();
    const repo = new ProjectRepository(db);
    const base = await tempBase();
    const folder = join(base, "warisan");
    const nodeP = repo.saveProject({ name: "p", roots: [folder] });
    const nodeC = repo.saveProject({ name: "c", parentId: nodeP.id });
    insertTask(db, { workspacePath: folder, taskId: "sess_1" });
    repo.moveTask({ task: { workspacePath: folder, taskId: "sess_1" }, projectId: nodeC.id });
    const moved = db.prepare("SELECT project_id FROM tasks WHERE task_id='sess_1'").get();
    expect(String(moved!.project_id)).toBe(nodeC.id);
    const roots = db
      .prepare("SELECT count(*) AS n FROM project_roots WHERE project_id=?")
      .get(nodeC.id);
    expect(Number(roots!.n)).toBe(0);
    // a foreign cwd still needs confirmation (or addMissingRoot) like upstream
    const nodeO = repo.saveProject({ name: "o", roots: [join(base, "other")] });
    const nodeX = repo.saveProject({ name: "x", parentId: nodeO.id });
    const taskDir = join(base, "taskdir");
    insertTask(db, { workspacePath: taskDir, taskId: "sess_2" });
    expect(() =>
      repo.moveTask({ task: { workspacePath: taskDir, taskId: "sess_2" }, projectId: nodeX.id }),
    ).toThrow("project.root-confirmation-required");
    repo.moveTask({
      task: { workspacePath: taskDir, taskId: "sess_2" },
      projectId: nodeX.id,
      addMissingRoot: true,
    });
    const added = db
      .prepare("SELECT root_path FROM project_roots WHERE project_id=?")
      .all(nodeX.id)
      .map((row) => String(row.root_path));
    expect(added).toContain(taskDir);
  });

  it("reserves a created task in a node whose folder is inherited", async () => {
    const base = await tempBase();
    const folder = join(base, "warisan");
    const ownFolder = join(base, "sendiri");
    await mkdir(folder, { recursive: true });
    await mkdir(ownFolder, { recursive: true });
    const db = createDb();
    const repo = new ProjectRepository(db);
    const parent = repo.saveProject({ name: "Bara", roots: [folder] });
    const child = repo.saveProject({ name: "api", parentId: parent.id });
    // A chat created from the folder-less child starts in the ancestor folder.
    const directories = repo.reserveCreatedTask({
      task: { workspacePath: folder, taskId: "sess_inherited" },
      projectId: child.id,
    });
    expect(directories.projectId).toBe(child.id);
    expect(directories.workspacePath).toBe(folder);
    const row = db
      .prepare("SELECT project_id, root_path FROM tasks WHERE task_id=?")
      .get("sess_inherited");
    expect(String(row!.project_id)).toBe(child.id);
    expect(String(row!.root_path)).toBe(folder);
    // The inherited folder is not stored as the child's own root.
    expect(readProject(repo, child.id).roots).toEqual([]);
    // A node with its own different folder cannot claim the ancestor folder as its cwd.
    const sibling = repo.saveProject({ name: "lain", parentId: parent.id, roots: [ownFolder] });
    expect(() =>
      repo.reserveCreatedTask({
        task: { workspacePath: folder, taskId: "sess_foreign" },
        projectId: sibling.id,
      }),
    ).toThrow("project.cwd-not-in-roots");
  });
});

describe("createProjectService.prepareSession inherited folder (K-97)", () => {
  it("uses the ancestor folder as workspacePath without initializing a root", async () => {
    const base = await tempBase();
    const folder = join(base, "warisan");
    await mkdir(folder, { recursive: true });
    const repo = new ProjectRepository(createDb());
    const parent = repo.saveProject({ name: "p", roots: [folder] });
    const child = repo.saveProject({ name: "c", parentId: parent.id });
    const service = createProjectService({
      repository: async () => repo,
      workspaceDirectory: join(base, "workspace"),
    });
    const directories = await service.prepareSession({ projectId: child.id });
    expect(directories.workspacePath).toBe(folder);
    expect(directories.projectId).toBe(child.id);
    expect(directories.additionalDirectories).toEqual([]);
    // the inherited folder must NOT be stored as the child's own root
    expect(readProject(repo, child.id).roots).toEqual([]);
  });

  it("keeps upstream behavior for a node without any effective folder", async () => {
    const base = await tempBase();
    const repo = new ProjectRepository(createDb());
    const solo = repo.saveProject({ name: "solo" });
    const service = createProjectService({
      repository: async () => repo,
      workspaceDirectory: base,
    });
    const directories = await service.prepareSession({ projectId: solo.id });
    expect(directories.workspacePath).toBe(join(base, solo.id));
    const after = readProject(repo, solo.id);
    expect(after.roots).toHaveLength(1);
    expect(after.roots[0]!.rootPath).toBe(join(base, solo.id));
  });
});

describe("legacy database upgrade (K-97, T-266)", () => {
  it("keeps migration 0005's SQL frozen so an applied database keeps its checksum", () => {
    // Migration 0005 hashes PROJECT_SCHEMA_SQL. The legacy index must stay in that
    // string — changing it breaks every existing database with "Migration checksum
    // mismatch"; addProjectSchema swaps the index right after ensureColumns instead.
    expect(PROJECT_SCHEMA_SQL).toContain(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_projects_host_name ON projects(host_id,name) WHERE deleted=0;",
    );
  });

  it("upgrades a legacy projects table without losing rows", () => {
    const db = new DatabaseSync(":memory:");
    db.exec(`
      CREATE TABLE hosts (
        host_id TEXT PRIMARY KEY, kind TEXT NOT NULL, target_json TEXT, membership_id TEXT,
        position INTEGER NOT NULL DEFAULT 0, last_connection_status TEXT, last_connection_error TEXT,
        last_opened_at INTEGER);
      CREATE TABLE projects (
        project_id TEXT PRIMARY KEY, host_id TEXT NOT NULL REFERENCES hosts(host_id), name TEXT NOT NULL,
        name_overridden INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL, pinned INTEGER NOT NULL DEFAULT 0,
        pinned_at INTEGER, deleted INTEGER NOT NULL DEFAULT 0, deleted_at INTEGER,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
      CREATE UNIQUE INDEX idx_projects_host_name ON projects(host_id,name) WHERE deleted=0;
    `);
    db.prepare("INSERT INTO hosts(host_id,kind) VALUES('local','local')").run();
    db.prepare(
      "INSERT INTO projects(project_id,host_id,name,position,created_at,updated_at) VALUES('p1','local','Bara',0,1,2)",
    ).run();

    addProjectSchema(db);

    const columns = (db.prepare("PRAGMA table_info(projects)").all() as { name: string }[]).map(
      (row) => row.name,
    );
    expect(columns).toContain("parent_id");
    const indexes = (
      db
        .prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='projects'")
        .all() as { name: string }[]
    ).map((row) => row.name);
    expect(indexes).toContain("idx_projects_host_parent_name");
    expect(indexes).not.toContain("idx_projects_host_name");
    expect(db.prepare("SELECT name, parent_id FROM projects WHERE project_id='p1'").get()).toEqual({
      name: "Bara",
      parent_id: null,
    });
  });
});
