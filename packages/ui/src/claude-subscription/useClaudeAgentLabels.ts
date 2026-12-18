import { useEffect, useMemo, useState } from "react";
import type { ClaudeCliModelList } from "@zcode/shared/claude-cli";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { buildClaudeAgentLabelMap } from "./claudeAgentLabels.js";

const NO_LABELS: ReadonlyMap<string, string> = new Map();

type ClaudeAgentServiceRef = object;

/**
 * 原因：切换会话时 Composer 重新挂载，没有缓存则名字先显示 Registry 裸 id、RPC 回来才变，
 * 菜单闪烁。按 service 实例缓存最近一次列表，挂载时先同步显示，再后台刷新
 * （stale-while-revalidate， pola sama `useClaudeComposerModels`）。
 */
const lastLists = new WeakMap<ClaudeAgentServiceRef, ClaudeCliModelList>();

/**
 * Peta `value → label` untuk nama model Claude Agent di composer, dibaca dari
 * `claudeAgentService.getModels()` — sumber yang sama dengan panel Pengaturan → Model.
 * Map kosong saat sakelar mati atau tanpa service lokal (Web, remote); composer tetap
 * memakai modelId.
 */
export function useClaudeAgentLabels(): ReadonlyMap<string, string> {
  const services = useBaseWorkspaceServices();
  const { settings } = useSettings({ services });
  const service = services.claudeAgentService;
  const enabled = settings?.claudeAgentEnabled === true;
  const [list, setList] = useState<ClaudeCliModelList | null>(() =>
    service ? (lastLists.get(service) ?? null) : null,
  );

  useEffect(() => {
    if (!enabled || !service) {
      setList(null);
      return;
    }
    let active = true;
    const cached = lastLists.get(service);
    if (cached) setList(cached);
    service
      .getModels()
      .then((next) => {
        lastLists.set(service, next);
        if (active) setList(next);
      })
      .catch(() => {
        if (active && !lastLists.has(service)) setList(null);
      });
    return () => {
      active = false;
    };
  }, [enabled, service]);

  return useMemo(() => (list ? buildClaudeAgentLabelMap(list) : NO_LABELS), [list]);
}
