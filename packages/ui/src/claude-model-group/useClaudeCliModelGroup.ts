import { useEffect, useMemo, useState } from "react";
import type { DaftarModelClaudeView } from "@zcode/shared/claude-cli";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { buildClaudeCliModelSelectGroup } from "@/lib/modelSelectionGroups.js";

/**
 * Grup "Claude (langganan)" untuk pemilih model composer (T-208).
 * Tampil hanya saat sakelar Langganan Claude nyala dan layanan `claude-cli-service` tersedia (desktop lokal).
 * `null` = grup tidak ditampilkan.
 */
export function useClaudeCliModelGroup(labels: {
  label: string;
  badge?: string;
}): ModelSelectGroup | null {
  const { label, badge } = labels;
  const baseServices = useBaseWorkspaceServices();
  const { settings } = useSettings({ services: baseServices });
  const claudeCliService = baseServices.claudeCliService;
  const nyala = settings?.claudeSubscriptionEnabled === true;
  // Pilihan centang di Pengaturan → Model (T-228); tanpa pilihan tersimpan = semua model tampil.
  const pilihanModel = settings?.claudeVisibleModels;
  const [view, setView] = useState<DaftarModelClaudeView | null>(null);

  useEffect(() => {
    if (!nyala || !claudeCliService) {
      setView(null);
      return;
    }
    let aktif = true;
    claudeCliService
      .getDaftarModel()
      .then((hasil) => {
        if (aktif) setView(hasil);
      })
      .catch(() => {
        if (aktif) setView(null);
      });
    return () => {
      aktif = false;
    };
  }, [nyala, claudeCliService]);

  return useMemo(() => {
    if (!nyala || !view) return null;
    const group = buildClaudeCliModelSelectGroup(view, { label, badge }, pilihanModel);
    // Semua model tidak dicentang: grup tidak perlu muncul di composer.
    return group.items.length > 0 ? group : null;
  }, [nyala, view, label, badge, pilihanModel]);
}
