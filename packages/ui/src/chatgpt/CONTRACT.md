# chatgpt-ui

Fungu: UI Sign in with ChatGPT ([spec](../../../../docs/fungu/chatgpt-sebagai-model.md), task C).

- `useChatGpt()` → `ChatGptUiState`: status dan katalog dari `chatgpt-service` Host lokal (`available: false` di Web/remote/ponsel). Satu store (`useChatGptStore`) per renderer; Host tetap pemilik aslinya.
- `useChatGptProviderSync()` (dipasang sekali di Root): satu-satunya penulis Registry provider `chatgpt`. `ready` → model yang dicentang (`AppSettings.chatgptVisibleModels`, tidak ada = semua); `signed-out` / `plan-not-granted` → hapus; `error` / `reauth-required` → dibiarkan. Status dibaca ulang saat jendela fokus.
- `ChatGptCard`, `ChatGptWelcomeDialog` (`AppSettings.chatgptWelcomeSeen`), `ChatGptPlanNotice`, `ChatGptErrorAction`.
- `useChatGptSessionModelError(base, providerId, remote)`: sesi lama bermodel `chatgpt/*` yang modelnya hilang karena belum login menjadi `loginRequired` (atau `planNotGranted`).
- `getChatGptErrorCode` / `formatChatGptErrorMessage`, `applyChatGptModelCatalog` (nama dan urutan di composer), `isChatGptProvider`.

Invariant: tidak ada token di modul ini; URL authorize tidak di-log.
