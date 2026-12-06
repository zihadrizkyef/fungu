# Papan task: Draf prompt

Spec: [draft-prompt.md](draft-prompt.md). Satu task = satu subagen. Urutan: T1 → (T2 ∥ T3) → T4 → T5.

| Task | Isi | File utama | Status |
| --- | --- | --- | --- |
| T1 | Store `promptDraftStore` + teks i18n | `packages/ui/src/store/promptDraftStore.ts`, `packages/ui/src/i18n/locales/*` | selesai |
| T2 | Tombol **Simpan draf** + `Ctrl/Cmd+Shift+Enter` di composer chat baru | `packages/ui/src/v4/ConversationComposer.tsx` | selesai |
| T3 | Baris draf di sidebar Fokus + hook aksi Jalankan/Hapus (Urungkan) | `packages/ui/src/project-sidebar/usePromptDraftActions.ts`, `ProjectTaskRows.tsx`, `grouped/*`, `index.tsx` | selesai |
| T4 | Node draf di kanvas + menu klik kanan Jalankan/Hapus | `packages/ui/src/project-sidebar/canvas/*` | selesai |
| T5 | Verifikasi: typecheck, lint, uji jendela dua tema | - | selesai |
| T6 | Draf menyimpan lampiran sebagai rujukan path + restore ke composer saat Jalankan | `packages/ui/src/store/promptDraftStore.ts`, `packages/ui/src/lib/promptDraftAttachments.ts`, `packages/ui/src/v4/ConversationComposer.tsx`, `packages/ui/src/root/useRootWorkspaceActions.ts` | selesai (uji Fungu Dev: simpan → reload → Jalankan, chip `ready`) |
