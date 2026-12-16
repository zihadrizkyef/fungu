/**
 * Pelacak task background Claude CLI dari stream-json (`system/background_tasks_changed`).
 *
 * Setiap pesan membawa daftar LENGKAP task yang sedang berjalan (kosong = tidak ada), jadi tracker
 * cukup mengganti himpunan lalu menghitung selisihnya. Tracker murni: tidak ada I/O, tidak ada timer.
 *
 * Pekerjaan background menahan penutupan (docs/fungu/claude-subscription.md, "Pekerjaan background
 * menahan penutupan"): idle reaper tidak boleh mematikan proses Claude selama masih ada task background
 * yang berjalan. Agar task yang macet tidak menahan proses selamanya, task yang sudah melewati
 * CLAUDE_BACKGROUND_TASK_HOLD_LIMIT_MS tetap ditampilkan tetapi tidak lagi menahan proses.
 */

export interface ClaudeBackgroundTask {
  taskId: string;
  taskType: string;
  description: string;
  startedAt: number;
}

export interface ClaudeBackgroundTaskChange {
  started: ClaudeBackgroundTask[];
  ended: ClaudeBackgroundTask[];
}

/**
 * Payload `BackgroundTaskStarted` / `BackgroundTaskCompleted` untuk satu task Claude; bentuknya sama
 * dengan yang dipancarkan core (`tool/executor/background-tasks.ts`), `taskId` = task_id CLI.
 *
 * 选择 local_agent 也用 taskKind "subagent" 的原因：投影里 subagent 类 work 只通过 `childSessionId`
 * 参与「受阻 child」判断（blockedSubagentChildIds），面板的子代理区读的是 running 子会话投影，
 * 已结束列表只收 bash。这里刻意不带 childSessionId（task_id 与 SubagentSpawned 的 agentId=tool_use id
 * 不同，子会话也不由这里创建），所以不会与 SubagentSpawned 产生的子代理行重复渲染，
 * 也不会改变受阻判断；它只贡献 hasBackgroundWork（画布/侧栏闪烁）。
 * `cancellable: false`：Fungu 无法单独取消 Claude 的后台任务，面板据此不显示 Stop。
 */
export function backgroundTaskPayload(
  task: ClaudeBackgroundTask,
  status: "running" | "completed" | "cancelled",
  completedAt?: Date,
): Record<string, unknown> {
  const isAgent = task.taskType === "local_agent";
  return {
    taskId: task.taskId,
    toolName: isAgent ? "Agent" : "Bash",
    taskKind: isAgent ? "subagent" : "bash",
    ...(task.description !== "" ? { description: task.description } : {}),
    cancellable: false,
    status,
    startedAt: new Date(task.startedAt),
    ...(completedAt ? { completedAt } : {}),
  };
}

export const CLAUDE_BACKGROUND_TASK_HOLD_LIMIT_MS = 3 * 60 * 60_000;

const BACKGROUND_TASKS_CHANGED_SUBTYPE = "background_tasks_changed";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export class ClaudeBackgroundTasks {
  private readonly now: () => number;
  private tasks = new Map<string, ClaudeBackgroundTask>();
  // Task yang sudah dilaporkan stale; dipakai agar takeNewlyStale() hanya mengembalikannya sekali.
  private reportedStale = new Set<string>();

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /**
   * Mengganti himpunan task dengan isi pesan dan mengembalikan selisihnya.
   * Null bila raw bukan pesan background_tasks_changed (atau `tasks` tidak berbentuk array).
   */
  apply(raw: unknown): ClaudeBackgroundTaskChange | null {
    if (!isRecord(raw) || raw.type !== "system" || raw.subtype !== BACKGROUND_TASKS_CHANGED_SUBTYPE) {
      return null;
    }
    if (!Array.isArray(raw.tasks)) return null;

    const now = this.now();
    const next = new Map<string, ClaudeBackgroundTask>();
    for (const entry of raw.tasks) {
      if (!isRecord(entry)) continue;
      const taskId = typeof entry.task_id === "string" && entry.task_id.trim() !== "" ? entry.task_id : undefined;
      if (taskId === undefined || next.has(taskId)) continue;
      // Task yang sudah dikenal mempertahankan startedAt aslinya; hanya metadata yang diperbarui.
      const startedAt = this.tasks.get(taskId)?.startedAt ?? now;
      next.set(taskId, {
        taskId,
        taskType: typeof entry.task_type === "string" ? entry.task_type : "",
        description: typeof entry.description === "string" ? entry.description : "",
        startedAt,
      });
    }

    const started: ClaudeBackgroundTask[] = [];
    const ended: ClaudeBackgroundTask[] = [];
    for (const [taskId, task] of next) {
      if (!this.tasks.has(taskId)) started.push(task);
    }
    for (const [taskId, task] of this.tasks) {
      if (!next.has(taskId)) {
        ended.push(task);
        this.reportedStale.delete(taskId);
      }
    }

    this.tasks = next;
    return { started, ended };
  }

  /** True bila minimal satu task masih di bawah batas tahan. Task stale tidak menahan proses. */
  holdsProcess(): boolean {
    const now = this.now();
    for (const task of this.tasks.values()) {
      if (now - task.startedAt < CLAUDE_BACKGROUND_TASK_HOLD_LIMIT_MS) return true;
    }
    return false;
  }

  /** Task yang sudah melewati batas tahan dan belum pernah dilaporkan. Setiap task hanya keluar sekali. */
  takeNewlyStale(): ClaudeBackgroundTask[] {
    const now = this.now();
    const stale: ClaudeBackgroundTask[] = [];
    for (const task of this.tasks.values()) {
      if (now - task.startedAt < CLAUDE_BACKGROUND_TASK_HOLD_LIMIT_MS) continue;
      if (this.reportedStale.has(task.taskId)) continue;
      this.reportedStale.add(task.taskId);
      stale.push(task);
    }
    return stale;
  }

  /** Mengosongkan semua task (proses sudah keluar/ditutup) dan mengembalikan yang masih tercatat. */
  clear(): ClaudeBackgroundTask[] {
    const remaining = [...this.tasks.values()];
    this.tasks = new Map();
    this.reportedStale = new Set();
    return remaining;
  }

  get size(): number {
    return this.tasks.size;
  }
}
