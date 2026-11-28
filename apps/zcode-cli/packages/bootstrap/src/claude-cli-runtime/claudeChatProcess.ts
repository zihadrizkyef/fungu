/**
 * Proses `claude` milik satu sesi chat: satu listener exit global memastikan tidak ada child
 * yang hidup lebih lama dari zcode-cli (docs/fungu/claude-subscription.md §4).
 */
import { spawn, type ChildProcess } from "node:child_process";

const liveProcesses = new Set<ChildProcess>();
let exitHookRegistered = false;

export function killClaudeProcessTree(child: ChildProcess): void {
  const pid = child.pid;
  if (!pid || child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/T", "/F", "/PID", String(pid)], { windowsHide: true, stdio: "ignore" });
    return;
  }
  try {
    child.kill("SIGTERM");
  } catch {
    // already exited
  }
}

/** One `exit` listener for all sessions so `claude` children never outlive zcode-cli. */
export function trackClaudeProcess(child: ChildProcess): void {
  liveProcesses.add(child);
  child.once("close", () => liveProcesses.delete(child));
  if (exitHookRegistered) return;
  exitHookRegistered = true;
  process.once("exit", () => {
    for (const live of liveProcesses) killClaudeProcessTree(live);
  });
}
