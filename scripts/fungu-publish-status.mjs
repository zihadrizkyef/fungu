// Fungu: aturan "apakah rilis latar masih berjalan" untuk scripts/fungu-publish.mjs.
export const HEARTBEAT_INTERVAL_MS = 5_000;
const HEARTBEAT_STALE_MS = 60_000;

// Heartbeat ikut dicek karena Windows memakai ulang PID: proses lain dengan PID yang sama
// tidak boleh membuat rilis yang sudah mati terlihat masih berjalan.
export function isPublishRunning(status, { now, isPidAlive }) {
  return (
    status?.state === "running" &&
    now - status.heartbeatAt < HEARTBEAT_STALE_MS &&
    isPidAlive(status.pid)
  );
}
