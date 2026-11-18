# Redesign 10 halaman (milestone MU, Track B)

> Dibuat 2026-11-18 oleh `S-2026-11-18-claude-brief-redesign` (T-241). Payung: **K-90**, aturan kerja di [PRD-PETA-REDESIGN.md](PRD-PETA-REDESIGN.md) §2 dan §4.
> Acuan nilai: [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) dan `design/acuan/Fungu Design System.html`. **Peta tidak ikut** (Track A).
> Inventaris ini dibuat dari kode dan mockup, **tanpa** menjalankan aplikasi dev (sesi T-240 memakainya). Sesi T-25x wajib mengecek ulang di jendela dev sebelum menulis komponen.

## Cara baca

- Sesi T-25x cukup membaca **§1 (aturan bersama)** dan **bagian dua halaman miliknya** di §3.
- Kolom **Status** di §2 diperbarui oleh sesi T-25x saat selesai: `brief` → `mockup` → `selesai`.

## 1. Aturan bersama untuk semua halaman

1. **Hanya lapisan tampilan** (PRD §4.3). Fungsi, alur data, dan fitur upstream tidak dihapus atau diubah perilakunya. Kalau sebuah perbaikan tampilan butuh ubah perilaku, catat sebagai task baru.
2. **Token dulu.** Sejak T-180 warna sudah mengalir lewat `fungu-theme.css` (`html.theme-zai-*`). Masalah yang tersisa adalah **bentuk**: radius, kepadatan, garis, hierarki, gerak, dan sisa merek ZCode. Jangan menambah hex mentah; token baru ditulis di `fungu-theme.css` dan DESIGN-SYSTEM.md.
3. **Minimalis** (memori user): sedikit teks, ikon, dan garis; kartu tidak berubah saat hover; opsi yang setara diletakkan berdampingan, bukan di menu bertingkat.
4. **Wajah Fungu = kanvas legacy** (K-74): latar krem `--fungu-bg`, panel putih `--fungu-panel`, garis `--fungu-line`, radius 8–12, bayangan tipis hangat. Ungu `--fungu-primary` hanya untuk aksi utama/terpilih; amber `--fungu-secondary` hanya untuk "butuh kamu" (lihat catatan amber DESIGN-SYSTEM §3).
5. **Teks.** Teks baru Fungu Bahasa Indonesia santai (K-69) lewat kunci locale baru; teks upstream yang sudah ada **tidak diterjemahkan**.
6. **Gerak.** Mikro-interaksi < 300 ms, panel/kartu `--fungu-dur` + `--fungu-ease`, aksi yang sering dipakai tanpa animasi, `prefers-reduced-motion` dihormati.
7. **Berkas bersama** yang boleh disentuh semua task T-25x (task berjalan berurutan, jadi tidak bentrok): `packages/ui/src/fungu-theme.css`, `packages/ui/src/i18n/locales/{en-US,zh-CN}.ts`, `docs/{DESIGN-SYSTEM,FORK,REDESIGN-10}.md`, `design/README.md`. Selain itu, sentuh hanya Area task-mu.

## 2. Ringkasan 10 halaman

Urutan mengikuti alur harian Fungu: buka peta → **buka chat → kirim pesan → jawab izin → tinjau hasil** → atur model/izin → kelola proyek → pengaturan.

| # | Halaman | Kenapa sering dibuka | Task | Status |
|---|---|---|---|---|
| 1 | Layar chat (transcript + header) | Tempat user menghabiskan waktu paling lama: tiap chat dari peta mendarat di sini | T-250 | selesai |
| 2 | Chat baru (draf kosong) | Setiap "Chat baru" di title bar dan tiap chat baru dari peta membuka layar ini | T-250 | selesai |
| 3 | Komposer + toolbar (model, effort, mode izin, lampiran, antrean) | Dipakai di setiap pesan; model/effort/mode izin diatur dari sini | T-251 | selesai |
| 4 | Kartu izin & pertanyaan | Inti status "butuh kamu": muncul berkali-kali per chat saat agent minta izin atau bertanya | T-251 | selesai |
| 5 | Panel tinjau hasil (perubahan berkas, Git, pratinjau) | Langkah "tinjau hasil" setelah agent selesai, sebelum commit | T-252 | selesai |
| 6 | Automations | Salah satu dari tiga nav tetap di menu judul (T-229); tempat tugas terjadwal/berulang | T-252 | selesai |
| 7 | Pengaturan: kerangka + Umum/Tampilan | Pintu masuk semua pengaturan; tiap sub-halaman mewarisi kerangkanya | T-253 | selesai |
| 8 | Pengaturan: Proyek & Arsip | "Kelola proyek" dan memulihkan chat yang diarsipkan dari peta | T-253 | selesai |
| 9 | Pengaturan: Model & provider (+ Langganan Claude) | Ganti sumber AI, kunci API, sakelar langganan Claude (MC) | T-254 | selesai |
| 10 | Pengaturan: Server MCP | Kemampuan agent paling sering diatur selain model; Fungu punya acuan sendiri (T-140) | T-254 | selesai |

**Tidak masuk 10 (cadangan, urut prioritas):** Plugin store (`PluginStorePage`, nav menu judul tapi jarang dipakai harian), Pengaturan Skill/Perintah/Hook, Command center (`CommandCenterDialog`; Ctrl+K di peta milik Track A), terminal samping, Pemakaian/kuota (`UsageStatsSection`), onboarding & login (`OnboardingDialog`, `WelcomeScreen`, `LoginApiKeyForm`: sekali pakai).

## 3. Brief per halaman

### 3.1 Layar chat (transcript + header) · T-250

- **Cara membuka:** klik kartu chat di peta, atau nav Chat baru lalu kirim pesan. `WorkspaceMainView = "chat"`.
- **Berkas utama:** `packages/ui/src/v4/SessionPane.tsx` (kerangka panel), `v4/ConversationRowView.tsx` (balon & baris), `v4/ConversationHeader.tsx`, `WorkspaceHeader.tsx` (tombol ← Peta, judul), `v4/conversationLayout.ts`, kartu tool `components/ai-elements/tool.tsx` + `ToolCallBlocks/`.
- **Masalah sekarang:** warna sudah Fungu (T-180) tapi bentuk masih upstream (DESIGN-SYSTEM §8 "lapis 2"): balon dan baris tool rapat ala IDE, badge workspace di header memakai `font-mono` + `shadow-md` (nuansa "tech CLI"), tidak ada penanda status chat 5 warna seperti di kartu peta, dan transisi dari peta ke chat tidak terasa satu ruang.
- **Arah redesign:** header tipis satu baris berisi ← Peta, judul, pill status chat (sama dengan pill kartu peta) dan chip folder; balon user berlatar `--fungu-panel2` radius 12, jawaban agent tanpa balon dengan tipografi body 14 px; baris tool memakai anatomi `Fungu Kartu Tool.html`. Lebar baca dibatasi, ruang napas antarblok 12–16 px.
- **Mockup relevan:** `Fungu Design System.html` (panel chat), `Fungu Node Tree.html` (panel chat), `Fungu Kartu Tool.html`, `Fungu Subagent.html`, `Fungu Todo Rencana.html`, `Fungu Aksi Pesan.html`, `Fungu Format Jawaban.html`, `Fungu Navigasi Chat.html`, `Fungu ID Chat.html`, `Fungu Banner Galat.html`, `Fungu Galat Login Claude.html`.
- **Mockup baru:** `design/acuan/Fungu Redesign - Layar Chat.html`.

### 3.2 Chat baru (draf kosong) · T-250

- **Cara membuka:** nav **Chat baru** di title bar, atau ikon 💬 di kartu proyek peta. Fase `draft`.
- **Berkas utama:** `v4/ConversationDraftEmptyState.tsx`, `v4/ConversationDraftSuggestedPrompts*.tsx`, `v4/ConversationDraftSuggestedPluginFlow.tsx`, `v4/draftSuggestedPrompt*.ts`.
- **Masalah sekarang:** latar draf masih menampilkan **watermark logo ZCode** (SVG garis "Z" besar + `darkEmptyStateLogoUrl`) — sisa merek upstream; sapaan besar di tengah dan kartu prompt saran mengikuti komposisi "hero" yang DESIGN-SYSTEM §2.2 minta dihindari untuk permukaan Operate.
- **Arah redesign:** ganti watermark dengan jamur Fungu kecil (atau tanpa ikon), sapaan Bahasa Indonesia satu baris, dan konteks yang berguna: proyek/folder tujuan + model terpilih. Prompt saran jadi chip berdampingan yang tenang, bukan kartu. Alur nama mengikuti K-47 opsi A (langsung ke kotak pesan).
- **Mockup relevan:** `Fungu Nama Chat Baru 3 Opsi.html` (opsi A), `Fungu Peta Utama.html` (`?view=chat`), `Fungu Design System.html`.
- **Mockup baru:** `design/acuan/Fungu Redesign - Chat Baru.html`.

### 3.3 Komposer + toolbar · T-251

- **Cara membuka:** bagian bawah setiap layar chat dan draf.
- **Berkas utama:** `v4/ConversationComposer.tsx`, `v4/composer/V4ComposerToolbar.tsx`, `v4/composer/V4ComposerModeControls.tsx`, chip lampiran di `v4/composer/*Chip.tsx` + `ContextAttachmentPill.tsx`, `chat-input-toolbar/*` (menu model, effort, mode), `composer-toolbar-layout/*`, `v4/ConversationQueuePanel.tsx`, `LexicalChatInput.tsx`.
- **Masalah sekarang:** toolbar memuat banyak kontrol sejajar dengan bobot sama (model, effort, mode, kuota coding plan, CUA, lampiran), sehingga yang penting (model + mode izin + kirim) tidak menonjol; ukuran piksel arbitrer di toolbar; panel antrean dan banner kuota menumpuk di atas komposer tanpa ritme yang sama.
- **Arah redesign:** satu kotak tulis radius 12 di atas `--fungu-panel`, baris bawah berisi tiga kelompok: kiri lampiran/pemicu, tengah chip model+effort dan chip mode izin (opsi berdampingan, bukan dropdown bertingkat), kanan tombol kirim/berhenti `--fungu-primary`. Antrean dan banner memakai satu gaya "dock" di atas kotak tulis.
- **Mockup relevan:** `Fungu Komposer Pemicu.html`, `Fungu Komposer Antrean.html`, `Fungu Komposer Gap.html`, `Fungu Lampiran dan Mode Izin.html`, `Fungu Lampiran Terkirim.html`, `Fungu Model Claude Langganan.html`, `Fungu Gambar Aksi dan Scratchpad.html`.
- **Mockup baru:** `design/acuan/Fungu Redesign - Komposer.html`.

### 3.4 Kartu izin & pertanyaan · T-251

- **Cara membuka:** muncul otomatis di chat saat agent minta izin tool atau memanggil AskUserQuestion; chat berstatus `butuh kamu` di peta.
- **Berkas utama:** `PermissionDialog.tsx`, `ElicitationDialog.tsx`, `v4/V4InteractionDialogs.tsx`, `v4/V4UserInputDialog.tsx`, `cua-permission/*`, `WorkflowPermissionBlock.tsx`.
- **Masalah sekarang:** kartu izin upstream padat teks dan tombol setara bobotnya; belum memakai pola K-49 (tombol bertingkat opsi A) yang sudah disetujui, dan warna "butuh kamu" (amber) tidak dipakai sebagai penanda sehingga tidak nyambung dengan pill di peta.
- **Arah redesign:** kartu dengan garis kiri amber `--fungu-ask`, judul satu baris ("Boleh jalankan …?"), ringkasan perintah/berkas dalam blok kode `--fungu-panel2`, lalu tombol bertingkat: Izinkan (primer) · Izinkan selalu · Tolak. Kartu pertanyaan memakai pilihan berdampingan + isian bebas sesuai acuan.
- **Mockup relevan:** `Fungu Pilihan Izin.html`, `Fungu Pilihan Izin 3 Opsi.html` (opsi A), `Fungu Izin Lanjutan.html`, `Fungu Kartu Pertanyaan.html`.
- **Mockup baru:** `design/acuan/Fungu Redesign - Kartu Izin.html`.

### 3.5 Panel tinjau hasil (perubahan berkas, Git, pratinjau) · T-252

- **Cara membuka:** tombol panel samping di header chat (`WorkspaceSidePaneToggleButton`), ringkasan perubahan di akhir giliran, atau klik berkas di kartu tool.
- **Berkas utama:** `MessageChangeSummaryPanel.tsx`, `v4/ConversationFileSummaryPanel.tsx`, `GitPane.tsx` + `GitPane/` + `GitPaneChangeCard.tsx`, `PreviewPane.tsx` + `previewPane*.tsx`, tab panel di `app-shell/{SidePaneTabTrigger,SidePaneTabOverview,sidePaneTabPresentation}.ts(x)` dan `app-shell/AnimatedSidePanePanel.tsx`.
- **Masalah sekarang:** tab panel dan kartu perubahan memakai gaya IDE upstream (tab rapat, ikon kecil banyak, garis di mana-mana); ringkasan perubahan tidak memakai warna status Fungu (tambah/hapus memakai warna upstream), dan tidak ada hierarki jelas antara "apa yang berubah" dan "aksi" (commit, buka, urungkan).
- **Arah redesign:** panel kanan berlatar `--fungu-panel` dengan tab berbentuk pil (aktif = tint ungu 12 %), daftar berkas satu baris per berkas dengan hitungan +/− tabular, aksi utama satu tombol di kaki panel. Geser panel `--fungu-dur`.
- **Mockup relevan:** `Fungu Checkpoint Berkas.html`, `Fungu Kartu Tool.html` (aturan diff setelah izin, T-101), `Fungu Design System.html`.
- **Mockup baru:** `design/acuan/Fungu Redesign - Panel Tinjau.html`.

### 3.6 Automations · T-252

- **Cara membuka:** menu judul (logo Fungu) → Automations. `WorkspaceMainView = "automations"`.
- **Berkas utama:** `settings/AutomationsSection.tsx`, `settings/AutomationEditView.tsx`, `settings/AutomationDesignPrimitives.tsx`, `settings/AutomationsMainBreadcrumbFrame.tsx`, `settings/AutomationTemplateSkeletonGrid.tsx`, `settings/Automation*.tsx`, `settings/automation*.ts`.
- **Masalah sekarang:** paling banyak ukuran piksel arbitrer di antara halaman yang dipilih; galeri template berupa grid kartu berikon (pola "kartu tiga kolom" yang dihindari DESIGN-SYSTEM §2.1); amber di menu judul sudah berarti Automations (T-229) tapi halaman ini sendiri tidak memakai identitas itu.
- **Arah redesign:** daftar otomasi padat satu baris (nama, jadwal tabular, sakelar), status jalan/galat memakai titik `--fungu-run`/`--fungu-err`; template jadi daftar ringkas atau chip di bawah tombol "Otomasi baru". Halaman edit memakai kerangka panel yang sama dengan Pengaturan (T-253).
- **Mockup relevan:** `Fungu Bar Melayang.html` (menu judul), `Fungu Menu Judul Kartu.html`, `Fungu Design System.html`.
- **Mockup baru:** `design/acuan/Fungu Redesign - Automations.html`.

### 3.7 Pengaturan: kerangka + Umum/Tampilan · T-253

- **Cara membuka:** menu judul → Pengaturan (atau ikon roda di title bar). Bagian awal = `general`.
- **Berkas utama:** `SettingsPage.tsx` (sidebar grup basics/agentCapabilities/dataAndStats + area isi), `settingsPageHelpers.tsx` (`GeneralSectionContent`, `TaskAutoArchiveSettings`), `settingsCodePreview.tsx` (`AppearanceSectionContent`), `settings/{SettingsPageParts,SettingsHeaderBreadcrumb,SettingsBackButton,SettingsSearchInput,SettingsSegmentedTabs,SettingsFormActions,SettingsFormTextarea}.tsx`, `settings/settingsPageConfig.ts` (urutan/ikon, bukan perilaku).
- **Masalah sekarang:** sidebar 20+ bagian bergaya upstream (ikon per baris, judul grup kecil abu); baris pengaturan berupa label + kontrol dengan garis pemisah tiap baris; bagian Tampilan masih menawarkan pilihan tema padahal K-45 menetapkan tema ikut sistem tanpa tombol.
- **Arah redesign:** sidebar tanpa ikon atau ikon redup saja, item aktif tint ungu 12 % radius 8; isi berupa kelompok kartu `--fungu-panel` radius 12 dengan baris tanpa garis pemisah. Tampilan: pilihan tema disembunyikan/dikunci "ikut sistem" (tampilan saja, nilai tetap `system`), sisakan pengaturan font/kode.
- **Mockup relevan:** `Fungu Menu Kanvas.html` (tema pindah ke Pengaturan), `Fungu Bar Melayang.html`, `Fungu Design System.html`.
- **Mockup baru:** `design/acuan/Fungu Redesign - Pengaturan.html`.

### 3.8 Pengaturan: Proyek & Arsip · T-253

- **Cara membuka:** Pengaturan → Proyek (`projects`) dan Pengaturan → Arsip (`archives`). Juga dari menu kartu proyek di peta bila ada tautan.
- **Berkas utama:** `project-sidebar/ProjectManagement.tsx`, `project-sidebar/ProjectManagementRow.tsx`, `project-sidebar/ArchiveManagement.tsx`, `DeleteAllArchivedTasksButton.tsx`.
- **Masalah sekarang:** daftar proyek/arsip masih bahasa visual sidebar ZCode lama (baris ikon folder + path panjang terpotong di ujung); arsip tidak memperlihatkan status/tanggal dengan cara yang sama dengan kartu peta, dan tombol hapus semua sejajar dengan aksi biasa.
- **Arah redesign:** baris proyek = nama tebal + path dipotong di tengah dengan tooltip (K-43/T-192) + hitungan chat; arsip dikelompokkan per proyek dengan tombol Pulihkan di kanan; "Hapus semua" dipindah ke kaki daftar dengan warna `--fungu-err` dan konfirmasi.
- **Mockup relevan:** `Fungu Kanvas Lanjutan.html` (tab Arsip + Pulihkan), `Fungu Kelola Node.html` (arsip + urungkan, hapus selamanya), `Fungu Chat Menumpuk.html`, `Fungu Teks Panjang.html`, `Fungu Biaya dan Folder.html` (chip folder).
- **Mockup baru:** `design/acuan/Fungu Redesign - Proyek dan Arsip.html`.

### 3.9 Pengaturan: Model & provider (+ Langganan Claude) · T-254

- **Cara membuka:** Pengaturan → Model & provider (`modelProvider`), atau tautan dari pemilih model di komposer.
- **Berkas utama:** `settings/ModelProviderSection.tsx`, `settings/model-provider-section/*` (SectionLayout, ApiKeyInput, kartu coding plan), `settings/claude-subscription/*` (slot atas, milik Fungu T-207).
- **Masalah sekarang:** halaman upstream sarat promosi coding plan (kartu harga, badge diskon) di atas daftar provider, sehingga tugas utama (pilih provider, isi kunci, sakelar Claude) terdorong ke bawah; sakelar Langganan Claude (Fungu) dan daftar provider upstream berbeda gaya.
- **Arah redesign:** urutan: Langganan Claude → provider tersambung → tambah provider; kartu provider seragam (nama, status titik, jumlah model, aksi). Kartu promosi coding plan tetap ada (tidak dihapus) tapi diringkas jadi satu baris yang bisa dibuka.
- **Mockup relevan:** `Fungu Langganan Claude.html`, `Fungu Provider Claude.html`, `Fungu Sumber AI 3 Opsi.html` (belum dipilih user; ambil opsi A daftar–detail sebagai keputusan sesi bila perlu), `Fungu Model Claude Langganan.html`.
- **Mockup baru:** `design/acuan/Fungu Redesign - Model dan Provider.html`.

### 3.10 Pengaturan: Server MCP · T-254

- **Cara membuka:** Pengaturan → MCP (`mcp`).
- **Berkas utama:** `settings/McpSettingsSection.tsx`, `settings/McpServerList.tsx`, `settings/McpServerForm.tsx`, `settings/McpFailurePresentation.tsx`, `settings/mcpSettingsShared.ts`, `settings/{SettingsResourceGroup,SettingsResourceGroupHeader,SettingsResourceHeaderActions,SettingsScopeBadge,StatusDot}.tsx`.
- **Masalah sekarang:** daftar server bergaya resource-list upstream (badge cakupan, ikon, garis); status koneksi memakai titik warna upstream; form stdio/HTTP panjang tanpa pengelompokan. Acuan Fungu T-140/T-168 (Tempel JSON, grup "Dari CLI", Impor) belum tercermin di tampilan.
- **Arah redesign:** satu daftar dengan grup "Punya Fungu" dan "Dari CLI", tiap baris = nama, titik status (`--fungu-run`/`--fungu-err`/`--fungu-idle`), cakupan sebagai teks redup; form dikelompokkan (jenis → perintah/URL → cakupan) dengan tombol Tes koneksi di kaki. Komponen `SettingsResourceGroup*` yang dirapikan di sini otomatis memperbaiki Skill/Plugin/Hook.
- **Mockup relevan:** `Fungu Server MCP.html`.
- **Mockup baru:** `design/acuan/Fungu Redesign - Server MCP.html`.

## 4. Pembagian task

| Task | Halaman | Area berkas (eksklusif) |
|---|---|---|
| T-250 | 3.1 Layar chat, 3.2 Chat baru | `packages/ui/src/v4/{SessionPane,ConversationRowView,ConversationHeader,conversationLayout}.ts(x)`, `v4/ConversationDraft*.tsx`, `v4/draftSuggestedPrompt*.ts`, `WorkspaceHeader.tsx`, `components/ai-elements/tool.tsx`, `ToolCallBlocks/**` |
| T-251 | 3.3 Komposer, 3.4 Kartu izin | `v4/ConversationComposer.tsx`, `v4/ConversationQueuePanel.tsx`, `v4/composer/**`, `chat-input-toolbar/**`, `composer-toolbar-layout/**`, `LexicalChatInput.tsx`, `PermissionDialog.tsx`, `ElicitationDialog.tsx`, `v4/V4InteractionDialogs.tsx`, `v4/V4UserInputDialog.tsx`, `cua-permission/**`, `WorkflowPermissionBlock.tsx` |
| T-252 | 3.5 Panel tinjau, 3.6 Automations | `MessageChangeSummaryPanel.tsx`, `v4/ConversationFileSummaryPanel.tsx`, `GitPane.tsx`, `GitPane/**`, `GitPaneChangeCard.tsx`, `PreviewPane.tsx`, `previewPane*.tsx`, `app-shell/{SidePaneTab*,sidePaneTabPresentation,AnimatedSidePanePanel}.ts(x)`, `settings/Automation*.tsx`, `settings/automation*.ts` |
| T-253 | 3.7 Pengaturan kerangka, 3.8 Proyek & Arsip | `SettingsPage.tsx`, `settingsPageHelpers.tsx`, `settingsCodePreview.tsx`, `settings/{SettingsPageParts,SettingsHeaderBreadcrumb,SettingsBackButton,SettingsSearchInput,SettingsSegmentedTabs,SettingsFormActions,SettingsFormTextarea}.tsx`, `settings/settingsPageConfig.ts`, `project-sidebar/{ProjectManagement,ProjectManagementRow,ArchiveManagement}.tsx`, `DeleteAllArchivedTasksButton.tsx` |
| T-254 | 3.9 Model & provider, 3.10 Server MCP | `settings/ModelProviderSection.tsx`, `settings/model-provider-section/**`, `settings/claude-subscription/**`, `settings/Mcp*.tsx`, `settings/mcpSettingsShared.ts`, `settings/{SettingsResourceGroup,SettingsResourceGroupHeader,SettingsResourceHeaderActions,SettingsScopeBadge,StatusDot}.tsx` |

Semua path relatif ke `packages/ui/src/` kecuali yang ditulis lengkap. Berkas bersama di §1.7 boleh disentuh semua task. Urutan yang disarankan: T-250 → T-251 → T-253 → T-252 → T-254 (chat dulu, lalu kerangka Pengaturan sebelum sub-halamannya).
