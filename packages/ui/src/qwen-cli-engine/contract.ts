/**
 * Kontrak publik UI Qwen Code CLI Fungu (docs/fungu/qwen-cli.md): grup model composer dari
 * `qwen-cli-service` Host lokal dan kartu Settings → Model "Qwen CLI" (Q13).
 */
import type { QwenModelList, QwenStatus } from "@zcode/shared/qwen-cli";

/** Key grup model Qwen di menu model composer (satu grup; Qwen tidak punya konsep provider). */
export const QWEN_MODEL_GROUP_KEY = "qwen-cli";

/** Fixed nav key of the "Qwen CLI" entry in Settings → Model (not a provider). */
export const QWEN_CLI_NODE_KEY = "qwen-cli";

/** Status dot of the settings card. Mirrors the opencode card. */
export type QwenCliTone = "ready" | "attention" | "error" | "neutral";

export interface QwenCliSettingsState {
  /** `qwen-cli-service` hanya ada di Host lokal desktop. */
  available: boolean;
  enabled: boolean;
  saving: boolean;
  checking: boolean;
  /** null = belum dicek (atau sakelar mati). */
  status: QwenStatus | null;
  /** null = belum dimuat atau daftar tidak bisa dibaca; `source` membedakan needs-login. */
  models: QwenModelList | null;
  /** Pembacaan daftar model pertama sudah selesai (gagal = tetap true, `models` null). */
  modelsLoaded: boolean;
  tone: QwenCliTone;
  isModelVisible: (value: string) => boolean;
  setEnabled: (next: boolean) => Promise<void>;
  setModelVisible: (value: string, visible: boolean) => Promise<void>;
  recheck: () => Promise<void>;
}

/** Warna titik status Qwen (dipakai di kartu dan item nav Model). */
export const QWEN_CLI_TONE_CLASS: Record<QwenCliTone, string> = {
  ready: "text-success",
  attention: "text-warning",
  error: "text-destructive",
  neutral: "text-foreground-subtlest",
};
