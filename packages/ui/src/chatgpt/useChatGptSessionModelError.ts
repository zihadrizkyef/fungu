import { useEffect, useMemo, useState } from "react";
import type { ZCodeUiError } from "@/lib/zcodeUiError.js";
import { isChatGptProvider } from "./chatgptProvider.js";
import { useChatGptStore } from "./chatgptStore.js";

/**
 * Sesi lama bermodel `chatgpt/*` setelah logout: provider sudah tidak ada di Registry, sehingga
 * request tidak pernah sampai ke pemetaan `loginRequired` runtime. Galat generik "model tidak
 * tersedia" dari composer diganti ajakan login (docs/fungu/chatgpt-sebagai-model.md §5).
 * Provider lain, workspace remote, dan klien tanpa `chatgpt-service` menerima `base` apa adanya.
 */
export function useChatGptSessionModelError<T extends { key: string; error: ZCodeUiError }>(
  base: T | null,
  providerId: string | undefined,
  remote: boolean,
): T | { key: string; error: ZCodeUiError } | null {
  const state = useChatGptStore((store) => store.status?.state);
  const checking = useChatGptStore((store) => store.checking);
  // Banner yang ditutup (termasuk otomatis setelah login berhasil) harus muncul lagi pada
  // logout berikutnya, jadi kunci penutupan berganti setiap akun kembali siap.
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    if (state === "ready") setEpoch((value) => value + 1);
  }, [state]);

  return useMemo(() => {
    if (!base || remote || !isChatGptProvider(providerId)) return base;
    // Pemeriksaan status pertama belum selesai: jangan kedipkan galat generik.
    if (!state) return checking ? null : base;
    const code =
      state === "signed-out" || state === "reauth-required"
        ? "fungu.chatgpt.loginRequired"
        : state === "plan-not-granted"
          ? "fungu.chatgpt.planNotGranted"
          : null;
    if (!code) return base;
    return { key: `${code}:${epoch}:${base.key}`, error: { code, message: code } };
  }, [base, providerId, remote, state, checking, epoch]);
}
