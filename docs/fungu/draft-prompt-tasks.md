# Papan task: Draf prompt

Spec: [draft-prompt.md](draft-prompt.md). Satu task = satu subagen.
Versi pertama: T1 → (T2 ∥ T3) → T4 → T5 (selesai). Versi flow A: T7 ∥ T8 → T9 → T10 → T11.

| Task | Isi | File utama | Status |
| --- | --- | --- | --- |
| T1 | Store `promptDraftStore` + teks i18n | `packages/ui/src/store/promptDraftStore.ts`, `packages/ui/src/i18n/locales/*` | selesai |
| T2 | Tombol **Simpan draf** + `Ctrl/Cmd+Shift+Enter` di composer chat baru | `packages/ui/src/v4/ConversationComposer.tsx` | selesai |
| T3 | Baris draf di sidebar Fokus + hook aksi Jalankan/Hapus (Urungkan) | `packages/ui/src/project-sidebar/usePromptDraftActions.ts`, `ProjectTaskRows.tsx`, `grouped/*`, `index.tsx` | selesai |
| T4 | Node draf di kanvas + menu klik kanan Jalankan/Hapus | `packages/ui/src/project-sidebar/canvas/*` | selesai |
| T5 | Verifikasi: typecheck, lint, uji jendela dua tema | - | selesai |
| T6 | Draf menyimpan lampiran sebagai rujukan path + restore ke composer saat Jalankan | `packages/ui/src/store/promptDraftStore.ts`, `packages/ui/src/lib/promptDraftAttachments.ts`, `packages/ui/src/v4/ConversationComposer.tsx`, `packages/ui/src/root/useRootWorkspaceActions.ts` | selesai (uji Fungu Dev: simpan → reload → Jalankan, chip `ready`) |
| T7 | `useCount`/`lastUsedAt` di store + validasi data lama; increment hanya di jalur Jalankan | `packages/ui/src/store/promptDraftStore.ts`, `packages/ui/src/project-sidebar/usePromptDraftActions.ts` | selesai (a658995f) |
| T8 | Komponen kartu baca draf (judul, teks utuh, meta, lampiran, Jalankan/Hapus/X) + gaya kanvas | `packages/ui/src/project-sidebar/canvas/canvas-draft-read-card.tsx`, `canvas.css` | selesai (a658995f) |
| T9 | Wiring kanvas: klik node = buka kartu, Enter/Space, Esc/klik latar/X, camera fit node+kartu dengan panel disisihkan, badge “dipakai”, menu klik kanan **Baca** | `packages/ui/src/project-sidebar/canvas/CanvasView.tsx`, `canvas-nodes.tsx`, `canvas-node-menu.tsx` | selesai (a658995f) |
| T10 | Teks i18n 5 bahasa: judul kartu, meta, tombol Baca/Jalankan/Hapus, tooltip dipakai | `packages/ui/src/i18n/locales/*` | selesai (a658995f) |
| T11 | Verifikasi: typecheck, lint, architecture check, uji Fungu Dev dua tema (baca → tutup → Jalankan → reload), `dev:desktop:stop` | - | selesai (uji Fungu Dev terang/gelap: buka kartu, Esc, X, klik latar, Jalankan, kirim, reload; badge “dipakai” tetap) |
| T12 | Integrasi dengan Catatan di kanvas (merge origin) + ekstraksi status kartu ke hook agar CanvasView < 800 baris | `packages/ui/src/project-sidebar/canvas/*` | selesai (109bd4c3; konflik CanvasView/node-menu/scene diselesaikan, typecheck/lint/architecture + smoke Fungu Dev lulus) |
| T13 | Jalankan draf dengan gambar: chip composer menampilkan thumbnail asli dan klik membuka galeri preview (baca ulang lewat `fileService.readMediaPreview`, video belum) | `packages/ui/src/v4/composer/useComposerAttachments.ts` | selesai (2026-12-13; uji Fungu Dev lewat CDP: draf berisi 2 gambar → Jalankan → kedua chip `<img>` data URL 128×128, klik membuka dialog preview, teks & lampiran utuh, draf terhapus; `file.readMediaPreview OK` tercatat di log Host) |
