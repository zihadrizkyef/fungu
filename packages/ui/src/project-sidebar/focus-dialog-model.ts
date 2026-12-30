import type { ProjectTask, ProjectTree, VirtualProject } from "@/project-sidebar/contract.js";
import { projectKey, selectSortedProjects } from "@/project-sidebar/view.js";

/**
 * Fungu: perhitungan murni dialog Fokus (docs/project-focus.md). `now` selalu parameter supaya
 * dialog bisa membekukannya dan hasilnya tidak bergeser selama terbuka.
 */
export const UNASSIGNED_KEY = "unassigned";

const DAY = 86_400_000;
const HALF_LIFE = 7 * DAY;
const SCORE_WINDOW = 30 * DAY;

export type FocusSection = "frequent" | "idle" | "empty" | "other";
export const FOCUS_SECTIONS: readonly FocusSection[] = ["frequent", "idle", "empty", "other"];

export type TimeBucket = "today" | "week" | "older";
const TIME_BUCKETS: readonly TimeBucket[] = ["today", "week", "older"];

export interface FocusEntry {
  key: string;
  /** null = "Tanpa project". */
  project: VirtualProject | null;
  section: FocusSection;
  tasks: ProjectTask[];
}

export function taskTime(task: Pick<ProjectTask, "updatedAt" | "createdAt">): number {
  return task.updatedAt ?? task.createdAt ?? 0;
}

export function ownerKeyOf(task: Pick<ProjectTask, "hostId" | "projectId">): string {
  return task.projectId === null
    ? UNASSIGNED_KEY
    : projectKey({ id: task.projectId, hostId: task.hostId });
}

export function usageScore(tasks: readonly ProjectTask[], now: number): number {
  return tasks.reduce((sum, task) => {
    const age = Math.max(0, now - taskTime(task));
    return age <= SCORE_WINDOW ? sum + 0.5 ** (age / HALF_LIFE) : sum;
  }, 0);
}

/** Urutan bagian lalu pemakaian; chat terbaru dulu. Chat arsip selalu dilewati. */
export function buildFocusEntries(tree: ProjectTree, now: number): FocusEntry[] {
  const byOwner = new Map<string, ProjectTask[]>();
  for (const task of tree.tasks) {
    if (task.archived) continue;
    const key = ownerKeyOf(task);
    const list = byOwner.get(key);
    if (list) list.push(task);
    else byOwner.set(key, [task]);
  }
  for (const list of byOwner.values()) list.sort((a, b) => taskTime(b) - taskTime(a));

  const entries: FocusEntry[] = selectSortedProjects(tree)
    .map((project) => {
      const tasks = byOwner.get(projectKey(project)) ?? [];
      const score = usageScore(tasks, now);
      const section: FocusSection = score > 0 ? "frequent" : tasks.length ? "idle" : "empty";
      return { key: projectKey(project), project, section, tasks, score };
    })
    // Sort stabil: seri terakhir tetap mengikuti `position` dari selectSortedProjects.
    .sort(
      (a, b) =>
        FOCUS_SECTIONS.indexOf(a.section) - FOCUS_SECTIONS.indexOf(b.section) ||
        b.score - a.score ||
        b.tasks.length - a.tasks.length,
    )
    .map(({ key, project, section, tasks }) => ({ key, project, section, tasks }));

  const unassigned = byOwner.get(UNASSIGNED_KEY);
  if (unassigned?.length) {
    entries.push({ key: UNASSIGNED_KEY, project: null, section: "other", tasks: unassigned });
  }
  return entries;
}

/** Item yang dikenal mengikuti urutan terkunci; item baru di belakang; yang hilang otomatis gugur. */
function applyOrder<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  order: readonly string[],
): T[] {
  const rank = new Map(order.map((key, index) => [key, index]));
  return [...items].sort(
    (a, b) => (rank.get(keyOf(a)) ?? order.length) - (rank.get(keyOf(b)) ?? order.length),
  );
}

export interface FocusOrder {
  projects: readonly FocusEntry[];
  /** Kunci chat lintas project, terbaru dulu. */
  tasks: readonly string[];
  /** Waktu chat saat dibuka, supaya baris tidak pindah kelompok selama dialog terbuka. */
  times: ReadonlyMap<string, number>;
}

export function snapshotFocusOrder(
  entries: readonly FocusEntry[],
  taskKey: (task: ProjectTask) => string,
): FocusOrder {
  const tasks = entries.flatMap((entry) => entry.tasks).sort((a, b) => taskTime(b) - taskTime(a));
  return {
    projects: entries,
    tasks: tasks.map(taskKey),
    times: new Map(tasks.map((task) => [taskKey(task), taskTime(task)])),
  };
}

export function lockTaskOrder(
  tasks: readonly ProjectTask[],
  order: FocusOrder,
  taskKey: (task: ProjectTask) => string,
): ProjectTask[] {
  return applyOrder(tasks, taskKey, order.tasks);
}

/** Pasang urutan dan bagian yang dikunci saat dialog dibuka pada data terkini. */
export function lockFocusOrder(
  entries: readonly FocusEntry[],
  order: FocusOrder,
  taskKey: (task: ProjectTask) => string,
): FocusEntry[] {
  const sections = new Map(order.projects.map((entry) => [entry.key, entry.section]));
  const locked = applyOrder(
    entries,
    (entry) => entry.key,
    order.projects.map((entry) => entry.key),
  ).map((entry) => ({
    ...entry,
    section: sections.get(entry.key) ?? entry.section,
    tasks: lockTaskOrder(entry.tasks, order, taskKey),
  }));
  // Project baru masuk di akhir bagiannya (sort stabil).
  return locked.sort(
    (a, b) => FOCUS_SECTIONS.indexOf(a.section) - FOCUS_SECTIONS.indexOf(b.section),
  );
}

/** Kelompok waktu: hari kalender ini, 7 hari terakhir, lebih lama. Kelompok kosong dibuang. */
export function groupByTime<T>(
  items: readonly T[],
  timeOf: (item: T) => number,
  now: number,
): { bucket: TimeBucket; items: T[] }[] {
  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  const bucketOf = (time: number): TimeBucket =>
    time >= startOfToday ? "today" : now - time < 7 * DAY ? "week" : "older";
  return TIME_BUCKETS.map((bucket) => ({
    bucket,
    items: items.filter((item) => bucketOf(timeOf(item)) === bucket),
  })).filter((group) => group.items.length > 0);
}

export function searchWords(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/** Semua kata harus ada, urutan bebas. */
export function matchesWords(text: string, words: readonly string[]): boolean {
  const haystack = text.toLowerCase();
  return words.every((word) => haystack.includes(word));
}

/** Pecahan teks untuk sorotan; potongan berindeks ganjil adalah kata yang cocok. */
export function splitHighlight(text: string, words: readonly string[]): string[] {
  if (!words.length) return [text];
  // Input user di-escape supaya tidak dibaca sebagai pola; kata terpanjang dicoba dulu.
  const pattern = [...words]
    .sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  return text.split(new RegExp(`(${pattern})`, "gi"));
}

/** Umur ringkas; satuan mengikuti mockup (menit, jam, hari, minggu, bulan). */
export function ageParts(
  time: number,
  now: number,
): { value: number; unit: "minute" | "hour" | "day" | "week" | "month" } {
  const age = Math.max(0, now - time);
  const hour = 3_600_000;
  if (age < hour) return { value: -Math.round(age / 60_000), unit: "minute" };
  if (age < DAY) return { value: -Math.round(age / hour), unit: "hour" };
  if (age < 14 * DAY) return { value: -Math.round(age / DAY), unit: "day" };
  if (age < 60 * DAY) return { value: -Math.round(age / (7 * DAY)), unit: "week" };
  return { value: -Math.round(age / (30 * DAY)), unit: "month" };
}
