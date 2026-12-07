/**
 * Public contract of the Fungu opencode UI (docs/fungu/opencode-subscription.md): the
 * Settings → Model "Opencode CLI" card and the composer model groups (one per provider).
 */
import type { OpencodeModelList, OpencodeStatus } from "@zcode/shared/opencode";

/** Base key of the opencode model groups in the composer model menu (suffix = provider). */
export const OPENCODE_MODEL_GROUP_KEY = "opencode-acp";

/** Fixed nav key of the "Opencode CLI" entry in Settings → Model (not a provider). */
export const OPENCODE_FREE_NODE_KEY = "opencode-free";

/** Status dot of the settings card. Mirrors the Claude subscription card. */
export type OpencodeFreeTone = "ready" | "attention" | "error" | "neutral";

export interface OpencodeFreeState {
  /** `opencode-service` exists only on the desktop local Host. */
  available: boolean;
  enabled: boolean;
  saving: boolean;
  checking: boolean;
  /** null = not checked yet (or the switch is off). */
  status: OpencodeStatus | null;
  /** null = not loaded yet or the binary cannot run. */
  models: OpencodeModelList | null;
  tone: OpencodeFreeTone;
  isModelVisible: (value: string) => boolean;
  setEnabled: (next: boolean) => Promise<void>;
  setModelVisible: (value: string, visible: boolean) => Promise<void>;
  recheck: () => Promise<void>;
}

/** Warna titik status Opencode (dipakai di kartu dan item nav Model). */
export const OPENCODE_FREE_TONE_CLASS: Record<OpencodeFreeTone, string> = {
  ready: "text-success",
  attention: "text-warning",
  error: "text-destructive",
  neutral: "text-foreground-subtlest",
};
