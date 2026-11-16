/**
 * ZCode Agent Slash Commands 便捷 hook
 *
 * 返回当前 workspace 下 Agent 广播的可用 slash commands 列表。
 */
import { useMemo, useSyncExternalStore } from "react";
import { useZCodeSessionStore, selectWorkspaceZCodeState } from "../store/zcodeSessionStore.js";
import {
  bacaPerintahClaude,
  langgananPerintahClaude,
} from "../claude-model-group/claudeCliSlashRegistry.js";

export function useSlashCommands(workspacePath: string, workspaceIdentity?: string) {
  const bawaan = useZCodeSessionStore(
    (state) => selectWorkspaceZCodeState(state, workspacePath, workspaceIdentity).slashCommands,
  );
  // T-215: perintah Claude CLI digabung, bukan menimpa daftar ZCode di store workspace.
  const dariClaude = useSyncExternalStore(langgananPerintahClaude, bacaPerintahClaude);
  return useMemo(() => [...bawaan, ...dariClaude], [bawaan, dariClaude]);
}
