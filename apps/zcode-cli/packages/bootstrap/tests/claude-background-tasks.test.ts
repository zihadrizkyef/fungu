// Fungu: tes tracker task background Claude CLI. Fixture direkam dari stream Claude asli (bash dan agent).
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CLAUDE_BACKGROUND_TASK_HOLD_LIMIT_MS,
  ClaudeBackgroundTasks,
} from "../src/claude-cli-runtime/claudeBackgroundTasks.js";

const FIXTURE_DIR = fileURLToPath(new URL("./fixtures", import.meta.url));

async function readLines(name: string): Promise<unknown[]> {
  const text = await readFile(join(FIXTURE_DIR, name), "utf8");
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as unknown);
}

function makeClock(start = 1_000) {
  let current = start;
  return {
    now: () => current,
    advance: (ms: number) => {
      current += ms;
    },
  };
}

describe("ClaudeBackgroundTasks", () => {
  it.each(["claude-background-bash-stream.jsonl", "claude-background-agent-stream.jsonl"])(
    "mereplay %s baris demi baris: himpunan 1 lalu 0 dengan diff yang benar",
    async (fixture) => {
      const tasks = new ClaudeBackgroundTasks(makeClock().now);
      const lines = await readLines(fixture);
      const changes = lines.map((line) => tasks.apply(line));

      const hits = changes.flatMap((change, index) => (change === null ? [] : [{ index, change }]));
      expect(hits).toHaveLength(2);

      const [start, end] = hits;
      expect(start?.change.started).toHaveLength(1);
      expect(start?.change.ended).toEqual([]);
      expect(start?.change.started[0]?.taskId).toBeTruthy();
      expect(start?.change.started[0]?.startedAt).toBe(1_000);
      expect(tasks.size).toBe(0);

      expect(end?.change.started).toEqual([]);
      expect(end?.change.ended).toHaveLength(1);
      expect(end?.change.ended[0]?.taskId).toBe(start?.change.started[0]?.taskId);
    },
  );

  it("mengembalikan null untuk pesan yang bukan background_tasks_changed", () => {
    const tasks = new ClaudeBackgroundTasks();
    expect(tasks.apply(null)).toBeNull();
    expect(tasks.apply("background_tasks_changed")).toBeNull();
    expect(tasks.apply({ type: "system", subtype: "init", tasks: [] })).toBeNull();
    expect(tasks.apply({ type: "assistant", subtype: "background_tasks_changed", tasks: [] })).toBeNull();
    expect(tasks.apply({ type: "system", subtype: "background_tasks_changed" })).toBeNull();
    expect(tasks.apply({ type: "system", subtype: "background_tasks_changed", tasks: "x" })).toBeNull();
    expect(tasks.size).toBe(0);
  });

  it("mengabaikan entri tanpa task_id yang tidak kosong", () => {
    const tasks = new ClaudeBackgroundTasks();
    const change = tasks.apply({
      type: "system",
      subtype: "background_tasks_changed",
      tasks: [{ task_id: "" }, { task_id: "   " }, { task_type: "local_bash" }, "bukan-objek", { task_id: "ok" }],
    });
    expect(change?.started.map((task) => task.taskId)).toEqual(["ok"]);
    expect(tasks.size).toBe(1);
  });

  it("mempertahankan startedAt untuk task yang sudah dikenal", () => {
    const clock = makeClock(5_000);
    const tasks = new ClaudeBackgroundTasks(clock.now);
    const message = {
      type: "system",
      subtype: "background_tasks_changed",
      tasks: [{ task_id: "t1", task_type: "local_bash", description: "sleep" }],
    };

    expect(tasks.apply(message)?.started[0]?.startedAt).toBe(5_000);

    clock.advance(60_000);
    const repeated = tasks.apply(message);
    expect(repeated?.started).toEqual([]);
    expect(repeated?.ended).toEqual([]);

    const tracked = tasks.clear();
    expect(tracked).toEqual([
      { taskId: "t1", taskType: "local_bash", description: "sleep", startedAt: 5_000 },
    ]);
  });

  it("holdsProcess false setelah batas tahan terlampaui", () => {
    const clock = makeClock();
    const tasks = new ClaudeBackgroundTasks(clock.now);
    tasks.apply({
      type: "system",
      subtype: "background_tasks_changed",
      tasks: [{ task_id: "t1", task_type: "local_agent", description: "lama" }],
    });

    expect(tasks.holdsProcess()).toBe(true);
    clock.advance(CLAUDE_BACKGROUND_TASK_HOLD_LIMIT_MS - 1);
    expect(tasks.holdsProcess()).toBe(true);
    clock.advance(1);
    expect(tasks.holdsProcess()).toBe(false);
    // Task stale tetap tercatat, hanya tidak lagi menahan proses.
    expect(tasks.size).toBe(1);
  });

  it("takeNewlyStale mengembalikan setiap task stale hanya sekali", () => {
    const clock = makeClock();
    const tasks = new ClaudeBackgroundTasks(clock.now);
    tasks.apply({
      type: "system",
      subtype: "background_tasks_changed",
      tasks: [{ task_id: "t1", task_type: "local_bash", description: "macet" }],
    });

    expect(tasks.takeNewlyStale()).toEqual([]);
    clock.advance(CLAUDE_BACKGROUND_TASK_HOLD_LIMIT_MS);

    const first = tasks.takeNewlyStale();
    expect(first.map((task) => task.taskId)).toEqual(["t1"]);
    expect(tasks.takeNewlyStale()).toEqual([]);
  });

  it("clear mengembalikan task yang tersisa dan mengosongkan tracker", () => {
    const tasks = new ClaudeBackgroundTasks();
    tasks.apply({
      type: "system",
      subtype: "background_tasks_changed",
      tasks: [
        { task_id: "a", task_type: "local_bash", description: "satu" },
        { task_id: "b", task_type: "local_agent", description: "dua", subagent_type: "general-purpose" },
      ],
    });

    const remaining = tasks.clear();
    expect(remaining.map((task) => task.taskId)).toEqual(["a", "b"]);
    expect(tasks.size).toBe(0);
    expect(tasks.holdsProcess()).toBe(false);
    expect(tasks.clear()).toEqual([]);
  });
});
