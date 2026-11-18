# Papan tugas

Papan ini **hanya berisi task yang masih terbuka** (`todo`, `doing`, `blocked`). Task `done` dan `batal` ada di [TASKS-ARSIP.md](TASKS-ARSIP.md). Kalau ID di kolom "Butuh" tidak ada di sini, berarti sudah selesai atau batal.

**Cara pakai:**

1. Baca ulang file ini tepat sebelum mengklaim.
2. Ambil task `todo` yang semua task di kolom "Butuh"-nya sudah tidak ada di papan ini (sudah `done`).
3. Klaim: ubah status jadi `doing`, isi "Dikerjakan" dengan `S-<tanggal>-<agent>-<topik> · <tanggal>`, salin barisnya ke "Sedang dikerjakan".
4. Jangan menyentuh "Area" milik task `doing` sesi lain.
5. Selesai: isi "Hasil", ubah jadi `done`, lalu **pindahkan barisnya ke TASKS-ARSIP.md** (milestone yang sama) dan hapus dari "Sedang dikerjakan". Pekerjaan lanjutan ditulis sebagai task baru.

**Status:** `todo` · `doing` · `done` · `blocked` (tulis alasannya di kolom Hasil) · `batal`

**ID baru:** satu angka setelah ID terbesar di kedua file. Cari dengan:
`grep -oh "T-[0-9]*" docs/TASKS.md docs/TASKS-ARSIP.md | sort -t- -k2 -n | tail -1`

---

## Sedang dikerjakan

| ID    | Task                                                                                          | Status | Area                                                                                            | Dikerjakan                                 | Catatan                               |
| ----- | --------------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------- |

---

## MF · Fork ZCode (sejak K-68, 2026-11-10)

Milestone baru: Fungu dibangun sebagai fork [`zai-org/ZCode`](https://github.com/zai-org/ZCode). Yang dikerjakan Fungu hanya lapisan navigasi kanvas; harness dari upstream. Kode Fungu lama ada di branch `legacy-fungu`.

| ID    | Task                                                                                                                                                                | Status | Butuh        | Area                                                      | Dikerjakan                           | Hasil |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------ | --------------------------------------------------------- | ------------------------------------ | ----- |

## MC · Langganan Claude lewat Claude CLI (sejak K-81, 2026-11-16)

> **Baca [CLAUDE-CLI.md](CLAUDE-CLI.md) dulu**: tujuan, aturan K-03/K-59, opsi arsitektur, peta titik sambung fork, tabel pemetaan stream-json → v4, katalog fitur, dan acuan port legacy. Area pasti tiap task baru ditetapkan setelah T-204; isi kolom Area saat mengklaim. Perubahan UI wajib mockup di `design/acuan/` dulu.

| ID    | Task | Status | Butuh | Area | Dikerjakan | Hasil |
| ----- | ---- | ------ | ----- | ---- | ---------- | ----- |

## MU · Paritas Peta + Redesign 10 halaman (sejak K-90, 2026-11-18)

> **Baca [PRD-PETA-REDESIGN.md](PRD-PETA-REDESIGN.md) dulu** (§1, §2, §5, lalu bagian task-mu). Diorkestrasi oleh `S-2026-11-18-claude-orkestrasi`; mockup wajib tapi tidak menunggu review user (K-90). Task T-24x/T-25x dibuat oleh T-240/T-241.

| ID    | Task | Status | Butuh | Area | Dikerjakan | Hasil |
| ----- | ---- | ------ | ----- | ---- | ---------- | ----- |
| T-242 | **Peta: keyboard & penghapusan aman** (PETA.md §12 R3, R4, R5): Del/F2/Esc diam saat dialog/palet terbuka; Del proyek/grup/multi-select tanpa chat = arsip + Urungkan seperti legacy (grup: arsip isi, bukan bubarkan); F2 proyek = rename inline bila didukung upstream, selain itu tetap dialog dan catat; Esc pada node baru yang belum diberi nama menghapus node itu | todo | T-240 | `workspace-map/useMapKeyboard.ts`, `useMapNodeActions.tsx`, `useMapGroups.tsx`, `group-store.ts`, tes `*.test.ts` | – | – |
| T-243 | **Peta: lapisan overlay** (§12 R1, R2, B5, B6): panel "Semua chat" mulai di bawah title bar; palet Ctrl+K lebar maks 580 px di 12vh atas; kamera kembali saat panel ditutup (T-100); chip saringan aktif menyatu dengan bar, bukan melayang di kanvas | todo | T-242 | `workspace-map/MapChatsColumn.tsx`, `MapChatsPanel.tsx`, `MapPalette.tsx`, `useMapPanelWidth.ts`, `WorkspaceToolbar.tsx`, `map-theme.css` (bagian panel/palet/chip) | – | – |
| T-244 | **Peta: kartu grup & lipatan** (§12 R6, R7, R8, B7–B10): chip ✓ N grup jadi tombol tab Beres dan sembunyi saat beres tampil; Lipat multi-select untuk grup; pratinjau untuk proyek terlipat berisi chat beres dan batang konsisten dengan keterangan; klik 2× grup = chat baru; menu grup + Bintangi/Arsipkan; ikon hover Bikin node/Folder + ikon chat; pratinjau grup bertingkat + "· N punya draf". Arsip grup tanpa ubah skema (arsip chat di dalamnya); bila butuh model data baru → `blocked` | todo | T-243 | `workspace-map/GroupNode.tsx`, `ProjectNode.tsx`, `preview.ts`, `node-actions.ts`, `map-interactions.ts`, `MapSelectionBar.tsx`, `WorkspaceMap.tsx` (bilah seleksi), tes | – | – |
| T-245 | **Peta: navigasi & gestur** (§12 B1–B4, B12, P6): crumb akar "🍄 Semua" di bar + hapus tombol ganda "← Peta proyek"; tombol zoom kanvas dihapus/dipindah ke Tampilan seperti legacy; klik 2× latar menaruh node di bawah kursor tanpa fit ulang; klik kanan kartu akar membuka menu dan tidak mereset multi-select; bilah multi-select tetap saat menyeret; legenda disembunyikan di keadaan kosong | todo | T-244 | `workspace-map/WorkspaceToolbar.tsx`, `WorkspaceMap.tsx`, `useMapPointer.ts`, `useCanvasCamera.ts`, `useMapDoubleClick.ts`, `MapViewPanel.tsx`, `map-theme.css` (crumb/kontrol), locale `map.*`, tes | – | – |
| T-246 | **Peta: poles kartu & toast** (§12 B11, P1–P5, P7–P10): toast arsip bergaya legacy (nama/"N chat ikut", pil tinta, kartu hilang seketika); ⋯/ikon hover opacity 0 sampai hover/pilih; tanpa cincin saat rename; `cursor:text` judul; "Esc kembali" untuk node lama; animasi menu `kan-muncul` + reduced motion; nama kartu 14/19 px (ukur ulang `card-size.ts`); placeholder panel grup; tanpa baris info kosong; chip folder hanya bila beda dari nama proyek | todo | T-245 | `workspace-map/map-theme.css`, `TaskNode.tsx`, `ProjectNode.tsx`, `card-parts.tsx`, `card-size.ts`, `MapChatsPanel.tsx`, toast di `useMapNodeActions.tsx`, `i18n/locales/*.ts` (`map.*`), tes | – | – |
| T-250 | **Redesign Layar chat + Chat baru** (REDESIGN-10 §3.1, §3.2): mockup `design/acuan/Fungu Redesign - Layar Chat.html` + `Fungu Redesign - Chat Baru.html` (skill `claude-design`, cek terang+gelap di browser pane) → komponen (hanya lapisan tampilan, PRD §4.3) → `tsc -b packages/ui --force` + tes terdampak → cek jendela dev terang+gelap → status di REDESIGN-10.md §2 + `design/README.md` + FORK.md. Jalankan setelah task Track A (T-24x) terakhir selesai; berkas bersama di REDESIGN-10 §1.7 | todo | T-241, T-246 | `packages/ui/src/v4/{SessionPane,ConversationRowView,ConversationHeader,conversationLayout}.ts(x)`, `v4/ConversationDraft*.tsx`, `v4/draftSuggestedPrompt*.ts`, `WorkspaceHeader.tsx`, `components/ai-elements/tool.tsx`, `ToolCallBlocks/**` | – | – |
| T-251 | **Redesign Komposer + Kartu izin & pertanyaan** (REDESIGN-10 §3.3, §3.4): mockup `design/acuan/Fungu Redesign - Komposer.html` + `Fungu Redesign - Kartu Izin.html` (skill `claude-design`, cek terang+gelap di browser pane) → komponen (hanya lapisan tampilan, PRD §4.3) → `tsc -b packages/ui --force` + tes terdampak → cek jendela dev terang+gelap → status di REDESIGN-10.md §2 + `design/README.md` + FORK.md. Jalankan setelah task Track A (T-24x) terakhir selesai; berkas bersama di REDESIGN-10 §1.7 | todo | T-241 | `packages/ui/src/v4/{ConversationComposer,ConversationQueuePanel,V4InteractionDialogs,V4UserInputDialog}.tsx`, `v4/composer/**`, `chat-input-toolbar/**`, `composer-toolbar-layout/**`, `LexicalChatInput.tsx`, `PermissionDialog.tsx`, `ElicitationDialog.tsx`, `cua-permission/**`, `WorkflowPermissionBlock.tsx` | – | – |
| T-252 | **Redesign Panel tinjau hasil + Automations** (REDESIGN-10 §3.5, §3.6): mockup `design/acuan/Fungu Redesign - Panel Tinjau.html` + `Fungu Redesign - Automations.html` (skill `claude-design`, cek terang+gelap di browser pane) → komponen (hanya lapisan tampilan, PRD §4.3) → `tsc -b packages/ui --force` + tes terdampak → cek jendela dev terang+gelap → status di REDESIGN-10.md §2 + `design/README.md` + FORK.md. Jalankan setelah task Track A (T-24x) terakhir selesai; berkas bersama di REDESIGN-10 §1.7 | todo | T-241 | `packages/ui/src/{MessageChangeSummaryPanel,GitPane,GitPaneChangeCard,PreviewPane}.tsx`, `previewPane*.tsx`, `GitPane/**`, `v4/ConversationFileSummaryPanel.tsx`, `app-shell/{SidePaneTab*,sidePaneTabPresentation,AnimatedSidePanePanel}.ts(x)`, `settings/Automation*.tsx`, `settings/automation*.ts` | – | – |
| T-253 | **Redesign kerangka Pengaturan (Umum/Tampilan) + Proyek & Arsip** (REDESIGN-10 §3.7, §3.8): mockup `design/acuan/Fungu Redesign - Pengaturan.html` + `Fungu Redesign - Proyek dan Arsip.html` (skill `claude-design`, cek terang+gelap di browser pane) → komponen (hanya lapisan tampilan, PRD §4.3) → `tsc -b packages/ui --force` + tes terdampak → cek jendela dev terang+gelap → status di REDESIGN-10.md §2 + `design/README.md` + FORK.md. Jalankan setelah task Track A (T-24x) terakhir selesai; berkas bersama di REDESIGN-10 §1.7 | todo | T-241 | `packages/ui/src/{SettingsPage,settingsPageHelpers,settingsCodePreview,DeleteAllArchivedTasksButton}.tsx`, `settings/{SettingsPageParts,SettingsHeaderBreadcrumb,SettingsBackButton,SettingsSearchInput,SettingsSegmentedTabs,SettingsFormActions,SettingsFormTextarea}.tsx`, `settings/settingsPageConfig.ts`, `project-sidebar/{ProjectManagement,ProjectManagementRow,ArchiveManagement}.tsx` | – | – |
| T-254 | **Redesign Pengaturan Model & provider + Server MCP** (REDESIGN-10 §3.9, §3.10): mockup `design/acuan/Fungu Redesign - Model dan Provider.html` + `Fungu Redesign - Server MCP.html` (skill `claude-design`, cek terang+gelap di browser pane) → komponen (hanya lapisan tampilan, PRD §4.3) → `tsc -b packages/ui --force` + tes terdampak → cek jendela dev terang+gelap → status di REDESIGN-10.md §2 + `design/README.md` + FORK.md. Jalankan setelah task Track A (T-24x) terakhir selesai; berkas bersama di REDESIGN-10 §1.7 | todo | T-241 | `packages/ui/src/settings/ModelProviderSection.tsx`, `settings/model-provider-section/**`, `settings/claude-subscription/**`, `settings/Mcp*.tsx`, `settings/mcpSettingsShared.ts`, `settings/{SettingsResourceGroup,SettingsResourceGroupHeader,SettingsResourceHeaderActions,SettingsScopeBadge,StatusDot}.tsx` | – | – |

## Lain-lain

| ID    | Task | Status | Butuh | Area | Dikerjakan | Hasil |
| ----- | ---- | ------ | ----- | ---- | ---------- | ----- |
