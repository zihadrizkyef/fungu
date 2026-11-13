# Fork: cara Fungu hidup di dalam ZCode

> **Baca ini sebelum menyentuh kode fork.** Dokumen ini menjawab satu pertanyaan yang sudah pernah bikin bingung beberapa kali: *"kode fork Fungu itu di mana, dan dari mana masuknya?"* Kalau ada yang tidak cocok dengan kenyataan di mesinmu, perbaiki dokumen ini dulu, baru kerjakan task.

> **Bentuk repo sejak T-176 dikunci di [K-71](KEPUTUSAN.md#k-71--bentuk-final-repo-main--kode-fork--dokumen-t-176):** `main` = kode + dokumen, `zcode-fork` = riwayat. Bagian "Alur" dan "Kenyataan per mesin" di bawah sudah mengikuti itu.

## Konsep: Fungu = ZCode yang diganti sebagian

Fungu **bukan** aplikasi yang dijalankan di samping ZCode. Fungu **adalah** ZCode, dengan beberapa bagian diganti (K-68).

- Aplikasi yang kamu jalankan sebagai "Fungu" adalah hasil build dari repo `zai-org/ZCode` (Apache-2.0) yang kodenya ada di repo ini.
- Harness (tool, MCP, izin, subagent, todo, hook, skill, plugin, provider, browser, terminal) datang **utuh** dari upstream. Tidak ditulis ulang.
- Yang dikerjakan Fungu hanya **bagian yang berbeda**: sekarang itu peta proyek berbentuk kanvas (K-70) yang menggantikan daftar project/task di panel kiri.

## Tiga hal yang mudah tertukar

| Istilah | Yang dimaksud | Di mana |
| --- | --- | --- |
| **Repo main** | Dokumen proyek + mockup **dan** kode fork | branch `main` di `zihadrizkyef/fungu` — sejak T-176 berisi `apps/`, `packages/`, dll. |
| **Kode fork** | Isi lengkap ZCode, 17 ribu berkas | dulu branch `zcode-fork` + worktree terpisah; sejak T-176 sudah di-merge ke `main` |
| **Fungu lama** | Aplikasi tulis-dari-nol sebelum K-68 (`app/`) | branch `legacy-fungu`, **read-only**, jangan digabung |

Folder `app/` yang masih terlihat di `main` adalah sisa legacy, bukan aplikasi yang dipakai sekarang.

## Alur satu perubahan Fungu (sejak T-176)

1. Kode ditulis langsung di repo ini (`apps/`, `packages/`), branch `main`.
2. Sentuh **hanya** berkas Fungu, dan catat tiap berkas di [Daftar berkas patch Fungu](#daftar-berkas-patch-fungu).
3. Commit kode + dokumen dalam satu commit di `main`, pesan `… (T-xxx)`.
4. `git push origin main`.
5. `zcode-fork` tidak ditulis lagi. Isinya adalah riwayat sampai merge T-176 (`b81de9d1`).
6. Sinkron upstream untuk `main` yang sudah gabungan **belum ditetapkan** — lihat T-175.

## Kenyataan per mesin (jangan ditebak)

Satu mesin tidak bisa melihat branch lokal mesin lain **sampai di-push**.

- Kalau sebuah branch diklaim ada tetapi `git ls-remote --heads origin` tidak menunjukkannya, **branch itu belum ada di repo** — apa pun isi laporan dari mesin lain.
- `docs/` adalah satu-satunya sumber kebenaran bersama. `git pull --ff-only origin main` dulu sebelum memutuskan arah.
- **Sejak T-176 cukup satu branch:** `main` berisi kode + dokumen. Tidak perlu worktree terpisah lagi. Kalau mesin lama masih punya worktree `zcode-fork`, itu hanya untuk menyelaraskan riwayat.
- Commit yang harus disamakan antar mesin adalah `main` (dan opsional `zcode-fork`, yang berakhir di `b81de9d1`).

### Kondisi mesin yang tercatat

| Mesin | Worktree | Isi | Status |
| --- | --- | --- | --- |
| laptop-1 (2026-11-10) | `D:/Dev/Claude/Projects/zcode-fork` | `zcode-fork` = `v3.17.2`, bootstrap selesai | Harus pindah ke `main`; pekerjaan lokal yang belum di-push jangan dipaksa masuk — bandingkan dulu |
| laptop-2 (2026-11-11) | `C:/Users/zihad/Documents/Claude/zcode-fork-site` | `zcode-fork` dari tag yang sama; T-172 + merge T-176 | `main` sudah berisi kode + dokumen (`97f0346b` merge, `f9fa5450` T-176). `zcode-fork` berakhir di `b81de9d1` |

### Cara menyelaraskan dua mesin

```bash
# mesin baru / mesin lain: cukup clone/pull main
git fetch origin
git pull --ff-only origin main        # kode + dokumen ada di sini (sejak T-176)

# kalau masih memakai worktree zcode-fork lama:
git -C <worktree> fetch origin
git -C <worktree> log --oneline origin/zcode-fork -1   # harus b81de9d1
```

Jangan menyalin berkas manual dan jangan menulis ulang riwayat. Kalau sebuah worktree lama punya commit yang belum di-push, bandingkan dulu dengan `origin/main` sebelum memutuskan apa pun — tanya user.

## Sumber

| Hal | Nilai |
| --- | --- |
| Repo | `zai-org/ZCode` — Apache-2.0 |
| Rilis yang di-fork | `v3.17.2` (`a9fe401e`) |
| Riwayat upstream | di-*squash*, hanya 8 commit ("sync ZCode source …") → rebase murah |
| Remote | `upstream` (baca) · `origin` = `zihadrizkyef/fungu` (tulis) |
| Branch kerja | **`main`** (kode + dokumen, sejak T-176). `zcode-fork` = riwayat sampai `b81de9d1` |
| Riwayat Fungu lama | branch `legacy-fungu` (acuan port kanvas, jangan digabung) |
| Toolchain | Node **24** · pnpm **10.33.2** (`packageManager`) · `pnpm bootstrap` lalu `pnpm dev:desktop` |

## Invarian arsitektur (terbukti di kode)

- **Satu jendela = satu Window Host proses** (`packages/desktop/src/main/index.ts:679` `windowHostProcessMap`), bukan satu workspace.
- **Satu `workspaceKey` = maksimal satu proses `zcode-cli` per Host** (`packages/services/src/zcode-agent/zcodeAgentService.ts:1578` `activeClientsByWorkspaceKey`).
- **Satu jendela BOLEH memegang banyak workspace.** `packages/ui/src/store/tabStore.ts:113` menyimpan `tabs: WindowTabState[]`; main menyimpan `windowWorkspaceMap = Map<number, Set<string>>` (`packages/desktop/src/main/index.ts:676`); Host memetakan per scope `local\0<workspaceKey>` / `remote\0<…>\0<workspaceKey>` (`packages/desktop/src/host/windowHostControllerProjection.ts:96`).
- **Tidak ada router.** Navigasi = `tabStore` + state `workspaceMainView` (`packages/ui/src/app-shell/types.ts:211`).
- **`workspaceKey` = `workspaceIdentity?.trim() || workspacePath`**; identitas untuk isolasi, `workspacePath` untuk cwd/berkas/git.

> Koreksi terhadap asumsi awal: ZCode **bukan** satu-workspace-per-jendela. Kanvas banyak-proyek tidak perlu mengubah model proses apa pun — cukup jadi tampilan baru.

## Di mana "daftar workspace" hidup

| Peran | Berkas |
| --- | --- |
| Shell aplikasi | `packages/ui/src/App.tsx:1178` → `app-shell/WorkspaceShellLayout.tsx:2179` (`<WorkspaceSidebar …>`) |
| Kertas pembungkus sidebar | `packages/ui/src/WorkspaceSidebar.tsx` — cuma 3 baris, hanya mengekspor `ProjectSidebar` sebagai `WorkspaceSidebar` |
| Sidebar proyek (sumber daftar) | `packages/ui/src/project-sidebar/index.tsx:69` (`ProjectSidebar`), render `:176`–`:260` |
| Data pohon proyek | `useProjectDirectory()` + `project-sidebar/useProjectTree.ts:34` → `project-tree-reader.ts:9` → RPC `"project"` (`packages/shared/src/channels.ts:123`) |
| Tipe data | `packages/services/src/project-storage/repository-contract.ts:35` (`ProjectTree`, `VirtualProject`, `ProjectTask`) |
| Buka workspace | `root/useRootWorkspaceActions.ts:643` `handleOpenWorkspace` → `:545` `handleSelectProject` → `platform.activateOrSetWorkspace` |
| Buka task lama | `app-shell/useWorkspaceTaskNavigation.ts:67` → `taskNavigationWorkspace.ts:6` |

"Buka workspace" **bukan** jendela baru — `primaryWindowCoordinator.ts:68` memakai ulang jendela yang ada; hasilnya tab + draft chat.

## Titik sisip Peta Proyek (K-72, T-179; sebelumnya K-70/T-172)

**Yang dipakai sekarang: view baru di area utama.** `WorkspaceMainView` dapat nilai `"map"`, dan `WorkspaceShellLayout` merender `<WorkspaceMap>` di slot `conversation` selama nilainya `"map"`. Panel kiri **tidak dirender** di desktop, jadi peta tidak lagi menggantung di dalam sidebar.

| Berkas | Perubahan |
| --- | --- |
| `packages/ui/src/project-sidebar/workspace-map/model.ts` | **baru**: model murni peta (status task, pohon, tata letak horizontal, garis siku, fit) |
| `packages/ui/src/project-sidebar/workspace-map/WorkspaceMap.tsx` + `WorkspaceNodes.tsx` | **baru**: peta ukuran penuh — toolbar (judul, meta, chip saringan, legenda) + kanvas geser/zoom, kartu akar/proyek/chat, tombol zoom, petunjuk |
| `packages/ui/src/fungu-shell/{FunguTitleBar.tsx,index.ts,contract.ts}` | **baru**: modul `fungu-shell` — title bar jendela (logo, kembali/maju, nav Chat baru/Peta/Automations/Plugin, Pengaturan, avatar, window controls) |
| `packages/ui/src/project-sidebar/index.tsx` | daftar Projects/Tasks diganti `<WorkspaceMap>`; jalur home-only (saklar `webRemoteControlWorkspaceSwitcher`) **tetap** memakai daftar relai. Sejak T-179 tidak ada state `mapMode`/lapisan ⤢ lagi |
| `packages/ui/src/i18n/locales/en-US.ts`, `zh-CN.ts` | entri `map.*` berisi teks Indonesia (K-69). Dua berkas locale ini satu-satunya yang ada, jadi keduanya diisi string yang sama |

**Keputusan kecil di dalam T-179:**

- **Panel kiri dihapus** (K-72 opsi C). Konsekuensinya: `ProjectSidebar` tidak dipasang di desktop, jadi dialog yang dulu hidup di dalamnya (`ProjectCreation`, `ProjectEditor`, `RemoteProjectPicker`) tidak punya jalan buka dari desktop. Sebelum T-179 pun tombol pembukanya sudah hilang bersama daftar T-172, jadi tidak ada fitur yang benar-benar hilang — tapi kalau nanti butuh "proyek baru / ubah proyek", buat task baru dan pasang dialognya di peta atau title bar.
- **Title bar selebar jendela** (`h-11`, `absolute` di atas shell; shell diberi `pt-11`). Isinya: logo Fungu, kembali/maju task, nav **Chat baru** (primer) / **Peta** / **Automations** / **Plugin**, tombol update, Pengaturan, avatar, dan window controls Windows/Linux. `DesktopTopOverlay` tidak dirender di desktop lagi.
- **Tampilan utama awal = peta.** Membuat chat (nav Chat baru) atau mengklik chat di peta beralih ke chat; nav **Peta** atau tombol **← Peta** di header chat mengembalikan. Keluar dari Pengaturan kembali ke peta kalau memang dibuka dari peta.
- **Grup bertingkat** belum ada: upstream tidak punya grup proyek. Kosakata `MapNode.parent` siap untuk itu (T-173/T-174).
- **Proyek terlipat secara default.** Yang disimpan di `localStorage` adalah himpunan proyek yang **dibuka** (`fungu:project-map:expanded`), bukan yang dilipat — supaya proyek baru tidak muncul dengan seluruh chatnya terbuka. Proyek dari chat aktif dibuka otomatis saat peta tampil.
- **Pill teks hanya untuk status yang perlu ditindak** (`butuh kamu`, `kendala`, `jalan`, `nunggu`). `beres`/`nganggur`/`draf` hanya titik warna: 150+ chat dengan pill di tiap kartu jadi derau.
- **Status task:** `attention` (ada izin/pertanyaan tertunda) → `failed` (`phase: error`, atau `task.status === "error"`) → `running` (`prewarming`/`running`, atau `hasBackgroundWork`) → `draft` (`phase: "draft"`) → `done` (`completedSuccess`/`completedInterrupted`, atau `task.status === "completed"`) → `idle`. **Kalau tidak ada baris `activity`**, status diambil dari `task.status` yang tersimpan; `status === "running"` yang tersimpan **diabaikan** (upstream: "残留 status=running 不能置顶历史任务"). `waiting` disiapkan untuk pergeseran protokol.
- **Warna:** pada T-179 semua warna diambil dari token upstream (`success`, `destructive`, `idle-task`, `foreground-subtlest`); amber satu-satunya aksen = `--color-trajectory-tool-call`. **Direvisi K-73 (2026-11-12):** peta akan memakai palet/gaya Fungu sendiri (T-182), lalu tema Fungu dipromosikan ke seluruh aplikasi (T-180). Token upstream tetap menjadi pipa tema, bukan wajah akhir. **Dilaksanakan T-187 (2026-11-13):** kartu/kanvas/toolbar peta sekarang memakai palet `app/src/renderer/tema/dasar.css` dan anatomi `app/src/renderer/kanvas/kanvas.css` lewat `workspace-map/map-theme.css` (`.fungu-map`, gelap = `.dark .fungu-map`); tidak ada token warna ZCode tersisa di permukaan peta.

### Rencana paritas dengan kanvas lama (2026-11-12)

Peta fork sekarang masih minimal. Rencana mengembalikan fitur kanvas Fungu lama — gestur, drag/ukuran node, pratinjau grup terlipat, menu kartu, multi-select, cari Ctrl+K, token, draf, arsip — ada di **[PETA.md](PETA.md)**. Di sana juga ada pemetaan data lama → upstream dan rincian tiap task.

- Urutan: ~~**T-182** (mockup + token Fungu, dibatalkan K-74)~~ → **T-173** (mesin kanvas) → **T-183** (kartu/status) → **T-187** (kulit kanvas legacy) → **T-181** (buat/ubah proyek) → **T-184** (kelola node) → **T-185** (cari/saringan) → **T-186** (skala) → **T-174** (grup bertingkat); **T-180** (skin seluruh aplikasi) memakai token Fungu dari `map-theme.css`.
- Prinsip: state milik upstream (judul, pin, arsip, status, folder) ditulis lewat API upstream; state tampilan (posisi, ukuran, lipatan, kamera) disimpan di penyimpanan Fungu. **Jangan menambah kolom/tabel upstream** tanpa alasan kuat dan catatan di daftar patch.

## Data status yang sudah tersedia (gratis, tanpa backend baru)

- `WindowHostControllerTaskRow.liveStatus`: `idle | running | waiting | completed | error` — `packages/shared/src/zcode-protocol-v4/controller.ts:105`.
- Penghitungnya `packages/desktop/src/host/windowHostControllerService.ts:83` `sessionOverlay`: `waiting` bila ada `pendingInteraction`, `running` bila `phase ∈ {prewarming,running}`, `error` bila `phase === "error"`.
- Detail per task: `activity { phase, lastActivityAt, hasBackgroundWork, pendingInteractions{permissionCount,userInputCount}, workflowActivity }` (`controller.ts:79`).
- Sampai UI: `packages/ui/src/v4/windowControllerTaskListRegistry.ts:146` → `readActivities()` `:258` → `project-sidebar/useProjectTree.ts:360` (`applyProjectTaskActivities`) → sidecar `__zcodeSessionActivity` (`v4/taskListRowActivity.ts:11`), dengan helper `isTaskListRowRunning` `:44` dan `getTaskListAttention` `:64`.
- **Yang belum ada:** agregat status per workspace ("proyek X sedang jalan / menunggu izin"). Yang tersedia hanya per task + konektivitas sumber (`WindowHostControllerWorkspaceFact.sourceAvailability`, `controller.ts:37`). Warna/angka grup di kanvas harus dihitung Fungu sendiri dari data per task — bukan kolom baru di upstream.

## Daftar berkas patch Fungu

Setiap perubahan Fungu **wajib** tercatat di sini. Berkas di luar daftar ini milik upstream; menyentuhnya harus punya alasan tertulis di bawah.

| Berkas | Perubahan Fungu |
| --- | --- |
| `packages/ui/src/project-sidebar/workspace-map/model.ts` | **baru** (2026-11-12, T-179; pindahan dari `project-sidebar/peta/model.ts` milik T-172): model murni peta — `taskStatusOf`, `mapProjectsFromTree`, `countStatuses`, `compareTasks`/`sortTasks`, `applyFilters`, `layoutMap` (horizontal: kartu akar → kolom proyek → kolom chat, plus node akar `root`), `wirePath` (siku horizontal), `fitTransform`, `MAP_PILLED_STATUSES`. Ukuran: akar 190×64, proyek 230×56, chat 280×52, jarak kolom 42, padding 24. Dites di `model.test.ts`. **T-173:** `layoutMap` menerima `sizes` opsional (ukuran kartu dari layout store); proyek yang lebih lebar mendorong kolom chat-nya sendiri. **T-183:** `MapTask` membawa `pinned`/`unread`/`lastError`/`goalTitle`/`goalTokens`; `MapProject` membawa `totalChats`/`doneCount`/`primaryPath`/`rootMissing`/`unassigned`; filter menjadi `{attentionOnly, showDone}` (beres disembunyikan default, K-16); `layoutMap` membatasi `MAP_CHAT_LIMIT`=8 chat per proyek lalu menambah node `more` (`+N`), proyek terlipat dengan chat setinggi 118 px (`MAP_PROJECT_CARD_FOLDED`), kartu `more` 280×34 **T-184:** `MapChatRow` (baris panel: `id/title/status/archived/updatedAt/workspace*`) dan `chatRowsForProject(tree, key)` yang membaca `tree.tasks` **termasuk arsip**, memakai aturan key yang sama dengan `mapProjectsFromTree` |
| `packages/ui/src/project-sidebar/workspace-map/model.test.ts` | **baru** (2026-11-12, T-179): 31 tes model (status, adapter pohon, filter, tata letak horizontal, garis, fit). Didaftarkan di `scripts/engineering-test-files.json`. **T-173:** +2 tes ukuran kartu eksplisit (**33** tes). **T-183:** filter `showDone`, field kartu baru, `rootMissing`, tinggi terlipat, batas `+N` (**40** tes) |
| `packages/ui/src/project-sidebar/workspace-map/WorkspaceMap.tsx` | **baru** (2026-11-12, T-179): peta ukuran penuh — toolbar (judul, meta, chip Semua/Butuh kamu/Sembunyikan beres, legenda) + kanvas geser/zoom, tombol zoom, petunjuk, state kamera. Tanpa mode ⤢/▤. `data-testid`: `project-map`, `project-map-toolbar`, `project-map-canvas`, `project-map-meta`, `project-map-root`, `project-map-project`, `project-map-task`. State buka/lipat di `localStorage` `fungu:project-map:expanded`, kamera di `fungu:project-map:view`. **T-173:** memakai modul `gesture/camera/animation/drag/resize/layout-store/useCanvasCamera`; klik = pilih, klik 2× = buka/fold, Esc lepas pilihan, F2/Del disiapkan T-184, `⭯ Rapikan posisi`, 8 pegangan resize; kamera `{x,y,k,w,h}` per tampilan; posisi/ukuran di `fungu:project-map:layout`. **Koreksi klik (legacy parity):** klik tunggal chat membuka chat, klik tunggal proyek hanya memilih, klik 2× proyek lipat/buka, Ctrl/⌘+klik multi-select tanpa membuka. **T-183:** merender `MoreNode` (`+N chat lainnya`), memakai `useTaskDrafts` untuk badge draf, dan chip `✓ N` mengaktifkan `showDone`; toolbar dipindah ke `WorkspaceToolbar.tsx` agar berkas tetap < 800 baris. **T-187:** root `fungu-map`, kanvas `fungu-canvas` (+`fungu-panning`), garis `fungu-edge`, kontrol/petunjuk/galat kelas `fungu-*`, impor `map-theme.css` (756 baris). **T-181:** menerima prop opsional `onCreateTask`/`allowDeviceManagement`, memasang `useMapProjectDialogs` (chip `Proyek baru` di toolbar + aksi pensil kartu proyek), lalu merender dialog proyek upstream (777 baris) **T-184:** memasang `useMapNodeActions` (menu/panel/rename/move) dan `useMapPointer` (gestur kanvas dipindah ke berkas itu), merender `MapNodeMenu`/`MapChatsPanel`/`MapMoveDialog`, keyboard F2 (rename chat / editor proyek) + Del (arsip) + Esc bertingkat, `+N` membuka panel tab yang memuat chat terlipat dan `✓ N` tab Beres. Berkas tetap 661 baris |
| `packages/ui/src/project-sidebar/workspace-map/WorkspaceNodes.tsx` | **baru** (2026-11-12, T-179): kartu akar/proyek/chat + chip saringan, legenda, tombol kanvas. Dipisah dari `WorkspaceMap.tsx` supaya tiap berkas di bawah batas 800 baris `architecture:check`. **T-173:** `ResizeHandles` 8 sisi, `data-map-key`/`data-selected`, transisi posisi/ukuran 0,4 dtk (dimatikan `group-data-[dragging=true]` + `motion-reduce`), chevron proyek jadi tombol sendiri. **T-183:** kartu proyek dengan `✓ N`, sub `N chat · folder`/`folder hilang`/`offline`, pratinjau mini SVG saat terlipat (`project-map-preview`), dan `MoreNode` (`project-map-more`); kartu chat dua baris — pill status Fungu, `lastError`/objective goal/`Draf tersimpan · waktu`, chip token goal, bintang pin, aksen amber butuh kamu, cincin aktif. **T-187:** markup memakai kelas `fungu-card/*`; `STATUS_COLOR` pindah ke token Fungu; kartu proyek/akar accent; hitungan status jadi badge solid; pill status solid; root 20 px/800; `+N` dashed. Ring pilih memakai `!important` karena `styles.css` membersihkan `box-shadow` semua elemen fokus. **T-181:** kartu proyek punya aksi baris `project-map-edit-project` (pensil, redup → terang saat hover/pilih/fokus, `data-no-drag`), disembunyikan untuk cabang "Tanpa proyek" **T-184:** kartu chat jadi `div role=button` (boleh berisi tombol), tombol **⋯** `project-map-card-menu` di kartu chat & proyek menggantikan pensil T-181, input rename inline `project-map-rename` (Enter/Esc/blur, `data-no-drag`), `MoreNode` jadi tombol yang membuka panel |
| `packages/ui/src/project-sidebar/workspace-map/node-actions.ts` + `node-actions.test.ts` | **baru** (2026-11-13, T-184): modul murni kelola node — `validMapName`, `mapMenuEntries(kind, opsi)` (isi menu kartu + alasan nonaktif `later`/`unavailable`), `selectionPinState`, `MAP_SELECTION_ACTIONS`, `liveSelection`, `taskIdText`, `taskForAgentText`. **16 tes**, terdaftar di `scripts/engineering-test-files.json` |
| `packages/ui/src/project-sidebar/workspace-map/chat-list.ts` + `chat-list.test.ts` | **baru** (2026-11-13, T-184): modul murni panel "Semua chat" — `chatTabOf` (arsip > beres > aktif), `countChatTabs`, `matchesChatQuery`, `chatsInTab`, `pageChats`/`remainingChats`/`mergeChatPage`/`withoutChat`/`decrementArchived`, `MAP_CHAT_PAGE`=30, debounce 250 ms. **13 tes**, terdaftar di `scripts/engineering-test-files.json` |
| `packages/ui/src/project-sidebar/workspace-map/MapNodeMenu.tsx` | **baru** (2026-11-13, T-184): menu kartu (port `app/src/renderer/kanvas/MenuNode.tsx`) — posisi layar + jepit jendela, fokus butir pertama, ↑/↓, Esc, klik luar menutup, ikon Lucide, `kbd` F2/Del, butir berbahaya (hapus) bergaya merah |
| `packages/ui/src/project-sidebar/workspace-map/MapSelectionBar.tsx` | **baru** (2026-11-13, T-184): kotak putus-putus + bilah aksi multi-select (port `KotakPilih.tsx`), digambar di ruang layar supaya tidak ikut mengecil saat zoom-out; `data-no-drag` |
| `packages/ui/src/project-sidebar/workspace-map/MapChatsPanel.tsx` | **baru** (2026-11-13, T-184): panel "Semua chat di proyek" (port `PanelDaftarChat.tsx`) — tab Aktif/Beres/Arsip + hitungan, saring nama (250 ms), 30 baris/halaman + "Muat N lagi", tombol Pulihkan. Paging **lokal** di atas `tree.tasks` (arsip sudah ikut termuat), tanpa query/IPC baru |
| `packages/ui/src/project-sidebar/workspace-map/MapMoveDialog.tsx` | **baru** (2026-11-13, T-184): pemilih proyek tujuan (Radix `Dialog`) untuk `IProjectService.moveTask`; proyek asal & host lain nonaktif, label "sekarang di sini"/"perangkat lain" |
| `packages/ui/src/project-sidebar/workspace-map/useMapNodeActions.tsx` | **baru** (2026-11-13, T-184): satu tempat semua efek samping kelola node — `mutateProjectTask` (rename/pin/archive/delete), `moveTask` (+ `addMissingRoot` lewat `useConfirmDialog`), `saveProject` (bintang proyek), clipboard, `toast` hasil + **Urungkan** (varian `info`, karena varian `default` tidak menggambar tombol aksi); juga menyusun `menuItems` dan `panelRows` (dari `tree.tasks`, arsip ikut) |
| `packages/ui/src/project-sidebar/workspace-map/useMapPointer.ts` | **baru** (2026-11-13, T-184): gestur kanvas dipindah keluar dari `WorkspaceMap.tsx` (pointer down/move/up, klik, klik 2×, klik kanan → menu) + `defaultCardSize`. Dipisah supaya `WorkspaceMap.tsx` tetap di bawah batas 800 baris `architecture:check` |
| `packages/ui/src/project-sidebar/workspace-map/WorkspaceToolbar.tsx` | **baru** (2026-11-13, T-183): bar atas peta dipisah dari `WorkspaceMap.tsx` — judul + meta, chip **Semua / Butuh kamu / Tampilkan beres**, legenda status. `data-testid` lama dipertahankan (`project-map-toolbar`, `project-map-meta`). **T-187:** bar panel/line/ink dan chip gaya mockup (`fungu-toolbar`, `fungu-chips`, `fungu-legend`); chip aktif = tint `--fungu-sel` + border accent. **T-181:** chip primer `project-map-new-project` (`Proyek baru`, `fungu-chip-action`) di kanan bar membuka `ProjectCreation` — di luar `.fungu-chips` supaya tetap tampil di jendela sempit |
| `packages/ui/src/project-sidebar/workspace-map/map-theme.css` | **baru** (2026-11-13, T-187): satu-satunya sumber warna/bentuk peta — token `--fungu-*` dari `app/src/renderer/tema/dasar.css` (terang; gelap di `.dark .fungu-map`), anatomi kartu/pill/badge/pratinjau/edge/toolbar dari `app/src/renderer/kanvas/kanvas.css`. Kelas `fungu-*`; Tailwind hanya untuk posisi/responsif. Tanpa tombol tema (K-45). **T-181:** `.fungu-chip-action` (chip primer toolbar) dan `.fungu-card-actions`/`.fungu-card-icon` (aksi baris kartu, redup → terang saat hover/pilih/fokus) **T-184:** gaya menu (`.fungu-menu*`), rename inline (`.fungu-rename`, `.fungu-editing`), kotak/bilah multi-select (`.fungu-select*`), panel chat (`.fungu-panel*`, lebar 320 px), dialog pindah (`.fungu-move*`). Token `--fungu-*` kini juga dipakai `.fungu-dialog-surface` karena dialog dirender di portal Radix, di luar `.fungu-map` |
| `workspace-map/{model.ts,model.test.ts,WorkspaceMap.tsx,WorkspaceNodes.tsx,WorkspaceToolbar.tsx,map-theme.css}` | **diubah** (2026-11-13, T-189, K-77): rupa disamakan dengan kanvas legacy — `wirePath` jadi kurva Bézier + marker panah, `MAP_COLUMN_GAP` 80, kartu akar/proyek bertepi netral `--fungu-group`, kartu proyek berbaris chip folder (`fungu-card-info`) tanpa bar status, legenda di kiri bawah kanvas, teks petunjuk dan meta bar dibuang; lapisan garis jadi komponen `MapWires` di `WorkspaceNodes.tsx` |
| `workspace-map/{model.ts,WorkspaceMap.tsx,WorkspaceNodes.tsx,useTaskTokens.ts}` + `i18n/locales/{en-US,zh-CN}.ts` | **diubah** (2026-11-13, T-190): draf sisa T-183 dirapikan. `useTaskTokens.ts` (token per chat lewat `getTaskTokenUsage`, lazy, maks 4 paralel, cache per `updatedAt`) dipasang di `WorkspaceMap` → prop `tokens` di `TaskNode` (cadangan `goalTokens`); `MapTask.updatedAt` ditambah. **Dihapus** karena duplikat: `display-rules.ts`+tes (sudah ada `applyFilters`/`MAP_CHAT_LIMIT` di `model.ts`), `useMapDrafts.ts` (sudah ada `useTaskDrafts.ts`; API `readV4ComposerDraftIndex` tidak pernah ada), `map-cards.css` (kelas `.map-card` tak dipakai; digantikan `fungu-card*` di `map-theme.css`). Kunci i18n `map.hint` dibuang, `map.moreHint` diperbaiki |
| `workspace-map/{view-state.ts,view-state.test.ts,useViewSlot.ts,useMapKeyboard.ts}` + `WorkspaceMap.tsx`, `useMapNodeActions.tsx`, `MapChatsPanel.tsx` | **baru/diubah** (2026-11-13, T-191): state tampilan peta (filter, proyek yang dimasuki, pilihan, panel "Semua chat" + tabnya) disimpan di memori modul `view-state.ts` selama satu sesi aplikasi lewat `useViewSlot` supaya bertahan saat peta di-unmount (buka chat). Tanpa storage: legacy mereset filter saat aplikasi dibuka ulang. `useMapKeyboard.ts` = efek keyboard (Ctrl+K, Esc, F2, Del) dipindah dari `WorkspaceMap.tsx` (785 → ±745 baris). `MapChatsPanel` dapat `onTabChange` + sinkron `initialTab`; efek reset `viewProjectKey` menunggu `loading` selesai. Tes didaftarkan di `scripts/engineering-test-files.json` |
| `workspace-map/{card-size.ts,card-size.test.ts,model.ts,model.test.ts,resize.ts,resize.test.ts,useMapPointer.ts,WorkspaceMap.tsx,WorkspaceNodes.tsx,map-theme.css}` | **baru/diubah** (2026-11-13, T-192): geometri kartu disamakan dengan legacy. `card-size.ts` (port `tinggiIsi`/`barisNama`/`hitungBaris`/`ukur-teks`) = lebar bawaan 300, min 190×70, tinggi isi dari nama yang terbungkus (pengukur kanvas 2D, perkiraan per huruf di tes) + baris detail/info. `layoutMap` memusatkan induk pada rentang anak (jarak chat 18, jarak cabang 24, akar di tengah proyek); `sizes` jadi `{w?,h?}` (sisi yang tak pernah diatur mengikuti isi, tinggi tersimpan di bawah tinggi isi dinaikkan). `fitTransform`: zoom maks 1,1, tengah dua sumbu, margin 100/120. `resizeBox` dapat parameter `minHeight` (70; kartu `+N` 34) dan `useMapPointer` memakai `cardContentHeight` sebagai tinggi minimum (`defaultCardSize` dibuang). Pegangan resize chat hilang saat rename. CSS: nama chat/proyek membungkus. `MapNode` +`folded`/`hasTokens`; `useTaskTokens` kini dipanggil sebelum layout. Tes terdaftar di `scripts/engineering-test-files.json` |
| `workspace-map/{ProjectNode.tsx,TaskNode.tsx,card-parts.tsx,useTitleReveal.ts,WorkspaceNodes.tsx,WorkspaceMap.tsx,card-size.ts,cards.ts,preview.ts,model.ts,useMapNodeActions.tsx,map-theme.css}` + tes + `i18n/locales/{en-US,zh-CN}.ts` | **baru/diubah** (2026-11-13, T-193): anatomi kartu legacy. `WorkspaceNodes.tsx` dipecah: kartu proyek → `ProjectNode.tsx`, kartu chat → `TaskNode.tsx`, bagian bersama (warna status, pegangan resize, chip folder dengan tooltip jalur, ikon aksi hover, tombol ⋯) → `card-parts.tsx`. Pill status untuk semua status ("Ada kendala"), chat beres redup 0,6, chat tanpa judul redup miring + judul masuk fade (`useTitleReveal` + aturan murni `isPlaceholderTitle`/`titleRevealOn` di `cards.ts`), baris ringkasan → info → draf sekaligus (urutan legacy) dengan draf ikut fade, token pindah ke baris bawah, pratinjau terlipat = pohon mini SVG 212×70 (`previewLayout` baru: batang proyek + batang chat + kurva), kartu terlipat min 160, keterangan "· M punya draf", chevron hanya bila proyek punya chat, ikon aksi hover (proyek: Bikin chat/Fokus; chat: Arsipkan/Hapus lewat `runCardAction`), kartu `+N` kini baris (teks tidak lagi terpotong). `layoutMap` menerima `drafts` untuk tinggi kartu. `map.openTag` dihapus, `MAP_PILLED_STATUSES` dihapus. |
| `workspace-map/{map-interactions.ts,map-interactions.test.ts,useMapDoubleClick.ts,MapViewPanel.tsx,expanded-store.ts,useMapPointer.ts,useMapKeyboard.ts,WorkspaceMap.tsx,WorkspaceToolbar.tsx,MapSelectionBar.tsx,TaskNode.tsx,WorkspaceNodes.tsx,useMapNodeActions.tsx,useMapProjectDialogs.tsx,map-filters.ts,node-actions.ts,map-theme.css}` + tes + `i18n/locales/{en-US,zh-CN}.ts` | **baru/diubah** (2026-11-13, T-194): interaksi & bar atas legacy. `map-interactions.ts` murni (`worldPointAt`, `offsetToPoint` = trik T-073, `toggledPaletteOpen`, `doubleClickIntent`) + 10 tes murni. `useMapDoubleClick.ts` = klik 2× (proyek → bikin chat lewat `onCreateTask`, judul chat → rename, latar → `ProjectCreation` di titik klik); `useMapPointer` tidak lagi melipat lewat klik 2×, klik tunggal di judul chat hanya memilih, Ctrl+klik latar mempertahankan pilihan. `useMapProjectDialogs` menyimpan titik + kunci proyek lama dan menyerahkan `placement`; `WorkspaceMap` memasang offset kartu baru. `useMapKeyboard` Ctrl+K toggle. `MapViewPanel.tsx` baru = popover Tampilan (badge filter aktif, switch + subjudul, bagian Tampilkan/Posisi). `expanded-store.ts` baru = `readExpanded`/`persistExpanded`/`collapsedKeys` dipindah dari `WorkspaceMap.tsx` + `foldKeys` untuk aksi Lipat; `MapSelectionBar` dapat tombol Lipat dan status nonaktif per jenis kartu, `node-actions` `MapSelectionAction` +`fold`. `TaskNode` rename inline dengan petunjuk + merah saat tidak valid. Locale baru `map.view.*`, `map.filter.attentionHint/None`, `map.selectionFold`, `map.rename*`, placeholder cari panjang. `WorkspaceMap.tsx` 774 baris |
| `packages/ui/src/project-sidebar/workspace-map/{cards.ts,preview.ts,drafts.ts}` | **baru** (2026-11-13, T-183): modul murni kartu — `cards` (detail `lastError`→goal, chip folder hanya bila beda dari root proyek, `formatTokenCount` `12,4rb`), `preview` (geometri pratinjau mini terlipat), `drafts` (membaca `zcode-v4-composer-drafts:v1:*` dari localStorage) |
| `packages/ui/src/project-sidebar/workspace-map/useTaskDrafts.ts` | **baru** (2026-11-13, T-183): hook draf composer (muat ulang saat mount, fokus, event `storage`, dan tiap 60 dtk) |
| `packages/ui/src/project-sidebar/workspace-map/{cards,preview,drafts}.test.ts` | **baru** (2026-11-13, T-183): **28 tes** murni (detail kartu, nama folder, format token; geometri pratinjau; parsing draf). Didaftarkan di `scripts/engineering-test-files.json` |
| `packages/ui/src/project-sidebar/workspace-map/{gesture.ts,camera.ts,animation.ts,drag.ts,resize.ts,layout-store.ts}` | **baru** (2026-11-12, T-173): port murni mesin kanvas legacy — `gesture` (roda mouse vs trackpad, Ctrl/pinch zoom di kursor, Shift horizontal, `adjustForResize`, `dotGridStyle`), `camera` (`{x,y,k,w,h}` per tampilan, migrasi bentuk lama `{scale,x,y}`), `animation` (tween 0,4 dtk, ease in-out kubik, `prefersReducedMotion`), `drag` (ambang 3 px, offset per node), `resize` (8 sisi, lebar min 190, tinggi min = isi), `layout-store` (`fungu:project-map:layout`, hanya offset/ukuran, bukan data upstream). **T-187:** `dotGridStyle` memakai `var(--fungu-dot)` (bukan `--color-border`) |
| `packages/ui/src/project-sidebar/workspace-map/useCanvasCamera.ts` | **baru** (2026-11-12, T-173): satu pemilik state kamera — ukur viewport sebelum paint, restore/fit pertama, refit beranimasi saat tata letak berubah (dilewati sekali setelah resize), listener roda non-pasif, simpan `{x,y,k,w,h}` saat gesture berhenti dan saat unmount |
| `packages/ui/src/project-sidebar/workspace-map/{gesture,camera,animation,drag,resize,layout-store}.test.ts` | **baru** (2026-11-12, T-173): **77 tes** murni untuk mesin kanvas. Didaftarkan di `scripts/engineering-test-files.json`. **T-187:** `gesture.test.ts` +1 tes token dot Fungu (**total workspace-map 144 tes**) |
| `packages/ui/src/project-sidebar/workspace-map/selection.ts` | **baru** (2026-11-12, T-173 koreksi klik): aturan pilih murni — klik biasa mengganti pilihan, Ctrl/⌘+klik menambah/mengurangi tanpa membuka, `singleSelection` untuk F2/Del |
| `packages/ui/src/project-sidebar/workspace-map/selection.test.ts` | **baru** (2026-11-12, T-173 koreksi klik): 5 tes aturan pilih. Didaftarkan di `scripts/engineering-test-files.json` |
| `packages/ui/src/project-sidebar/workspace-map/project-dialogs.ts` | **baru** (2026-11-13, T-181): modul murni jalan proyek dari peta — `MapProjectDialogRequest` (`create` / `edit` + key), `findEditableProject` (key kartu → `VirtualProject` upstream, lewat `projectKey()` jadi host ikut terbedakan; proyek terhapus tidak pernah terbuka), `projectParentOptions` (daftar induk untuk `ProjectEditor`, tanpa proyek terpasang/terhapus) |
| `packages/ui/src/project-sidebar/workspace-map/useMapProjectDialogs.tsx` | **baru** (2026-11-13, T-181): satu-satunya tempat `ProjectCreation`/`ProjectEditor` upstream dipasang di peta — `openCreate`/`openEdit` + elemen `dialogs`. Tanpa `onCreateTask` dari shell, proyek baru hanya ditambahkan lalu `refresh` (tidak ada draf chat di peta); hapus proyek ikut dialog editor upstream |
| `packages/ui/src/project-sidebar/workspace-map/project-dialogs.test.ts` | **baru** (2026-11-13, T-181): 6 tes murni (resolve key kartu per host, proyek terhapus, key kosong/asing, daftar induk). Didaftarkan di `scripts/engineering-test-files.json` |
| `packages/ui/src/project-sidebar/workspace-map/map-search.ts` | **baru** (2026-11-13, T-185): aturan palet Ctrl+K — flatten pohon (termasuk arsip, nama proyek), `matchScore` (sama/awalan/awal kata/mengandung; semua kata kunci wajib), `searchMapHits` (proyek dulu; cocok nama proyek selalu di bawah cocok judul), `remoteSearchHits` (hasil `useGlobalTaskList` host-wide + snippet, dedupe dengan hasil lokal), `groupHits` |
| `packages/ui/src/project-sidebar/workspace-map/map-filters.ts` | **baru** (2026-11-13, T-185): default `MapFilters`, urutan entri popover Tampilan, penanda saringan aktif (hanya yang beda dari default), `toggleFilter`/`clearFilter`/`isDefaultFilters` |
| `packages/ui/src/project-sidebar/workspace-map/map-quota.ts` | **baru** (2026-11-13, T-185): `limitRemainingPercent` (balik `percentage` = terpakai; fallback `usage`/`number`), `primaryQuotaLimit` (bucket **terketat**), `mapQuotaView`, `quotaPercentText` — chip kuota di bar peta |
| `packages/ui/src/project-sidebar/workspace-map/MapPalette.tsx` | **baru** (2026-11-13, T-185): palet Ctrl+K (cmdk `CommandDialog`, `shouldFilter=false`, debounce 250 ms) — Proyek/Chat/recent, highlight judul & snippet (`HighlightedMatchText`), badge Arsip, baris "Cari di semua percakapan & file…" → Command Center |
| `packages/ui/src/project-sidebar/workspace-map/MapQuotaChip.tsx` | **baru** (2026-11-13, T-185): chip kuota dari snapshot entitlement upstream (`useWorkspaceSidebarFooterUsageSummaryState`); tidak render apa pun bila provider tanpa paket coding |
| `packages/ui/src/project-sidebar/workspace-map/{map-search,map-filters,map-quota}.test.ts` | **baru** (2026-11-13, T-185): **27 tes** murni (14 + 5 + 8). Didaftarkan di `scripts/engineering-test-files.json` |
| `packages/ui/src/fungu-shell/FunguTitleBar.tsx` | **baru** (2026-11-12, T-179): title bar selebar jendela (h-11, `absolute` di atas shell) — logo Fungu, tombol kembali/maju, nav **Chat baru / Peta / Automations / Plugin**, update, Pengaturan, avatar, dan window controls Windows/Linux. Menggantikan `DesktopTopOverlay` di desktop. `data-testid`: `fungu-titlebar`, `fungu-titlebar-back`, `fungu-titlebar-forward`, `fungu-titlebar-new-chat`, `fungu-titlebar-map`, `fungu-titlebar-automations`, `fungu-titlebar-plugins`, `fungu-titlebar-settings`, `fungu-titlebar-avatar` |
| `packages/ui/src/fungu-shell/{index.ts,contract.ts,contract.example.ts,module.ts,CONTRACT.md}` | **baru** (2026-11-12, T-179): modul managed `fungu-shell` untuk title bar — entrypoint publik `index.ts`, tipe props di `contract.ts`, contoh pakai, manifes modul, dan catatan kontrak. Wajib ada karena `architecture:check` menolak berkas baru di luar modul managed |
| `architecture-policy.yaml` | diubah (2026-11-12, T-179): modul `fungu-shell` didaftarkan (`managed: true`, root `packages/ui/src/fungu-shell`, requires `shared`+`ui`) lewat `architecture:adopt`. Berkas upstream; hapus entri ini kalau modulnya dibubarkan |
| `packages/ui/src/app-shell/types.ts` | diubah (2026-11-12, T-179): `WorkspaceMainView` dapat nilai `"map"` |
| `packages/ui/src/App.tsx` | diubah (2026-11-12, T-179): tampilan utama awal = `"map"`; keluar dari Pengaturan kembali ke peta kalau memang dibuka dari peta (upstream selalu jatuh ke chat). **T-185:** `useAppKeyboard({ openCommandCenter })` menerima `null` saat `workspaceMainView === "map"` — Ctrl+K di peta milik palet peta (`MapPalette`), yang baris terakhirnya memanggil Command Center. Efek samping yang disengaja: `Ctrl+Shift+P` juga tidak aktif di peta |
| `packages/ui/src/app-shell/WorkspaceShellLayout.tsx` | diubah (2026-11-12, T-179): cabang `workspaceMainView === "map"` merender `<WorkspaceMap>`; header task & panel terminal disembunyikan di peta; panel kiri **tidak dirender** di desktop (`funguTitleBar`) dan `DesktopTopOverlay` diganti `<FunguTitleBar>`; tombol **← Peta** (slot `leadingSlot`) di header chat; remote-control mobile tetap memakai sidebar upstream | **T-181:** `<WorkspaceMap>` menerima `onCreateTask={handleCreateTaskInChat}` dan `allowDeviceManagement={Boolean(isDesktop)}` untuk dialog proyek; baris `handleCreateProjectDraft` masih belum terpakai (kandidat T-184 "tambah chat di proyek"). **T-185:** `<WorkspaceMap>` utama juga menerima `onOpenCommandCenter={handleOpenCommandCenter}` (baris serah-terima di palet Ctrl+K) |
| `packages/ui/src/WorkspaceHeader.tsx` | diubah (2026-11-12, T-179): prop opsional `reserveTopOverlaySpace` (matikan padding bekas overlay), `showInlineWindowControls` (title bar yang menggambar window controls), dan `leadingSlot` (tombol ← Peta). Tanpa prop, perilaku upstream tidak berubah |
| `packages/ui/src/project-sidebar/index.tsx` | diubah (2026-11-12, T-172 lalu T-179): region daftar proyek dirender `<WorkspaceMap>`. **Sejak T-179** tidak ada lagi state `mapMode` (`panel`/`full`/`rail`) maupun lapisan ⤢ di dalam sidebar; desktop tidak memasang sidebar ini, sedangkan home remote-control mobile memakainya sebagai peta layar penuh | **T-181:** `<WorkspaceMap>` di jalur remote-control mobile juga diberi `onCreateTask`/`allowDeviceManagement`. **T-185:** jalur ini juga meneruskan `onOpenCommandCenter` dari `ProjectSidebarProps` |
| `packages/ui/src/i18n/locales/en-US.ts` | ditambah/diubah (2026-11-12, T-172 lalu T-179): entri `map.*` berisi **Bahasa Indonesia** (K-69). T-179 membuang `map.fullscreen/restore/hide/show/railHint` dan menambah `map.nav.*`, `map.filter.all`, `map.root`, `map.rootSummary`, `map.openTag`. **T-173:** menambah `map.resetPositions`, `map.toggleProject`, dan hint "Klik chat untuk buka · klik 2× proyek untuk lipat/buka · seret untuk geser · Ctrl+gulir untuk zoom". **T-183:** `map.filter.hideDone` → `map.filter.showDone`; menambah `map.chats`, `map.offline`, `map.folderMissing`, `map.doneChip*`, `map.previewCaption`, `map.moreChats`, `map.moreHint`, `map.tokens`, `map.draftAt`, `map.pinned`; `map.status.running` = "Lagi jalan" **T-184:** menambah `map.cardMenu`, `map.untitled`, `map.moreOpen`, `map.selection*`, `map.menu.*`, `map.toast.*`, `map.confirm.*`, `map.panel.*` (tab/natatan/baris/pulihkan/paging), `map.move.*`. **T-185:** menambah `map.crumb.label`, `map.settings`, `map.view.button`, `map.search.*` (button/hint/title/placeholder/empty/projects/chats/recent/enter/archived/all/footer), `map.filter.pinned`, `map.filter.showDoneShown`, `map.filter.remove`, `map.menu.enter`, `map.quota.*` |
| `packages/ui/src/i18n/locales/zh-CN.ts` | sama dengan `en-US.ts` (dua berkas locale ini satu-satunya yang ada, jadi diisi string yang sama) |
| `scripts/engineering-test-files.json` | ditambah (2026-11-11, T-172; **diperbarui T-179, T-173, T-183**): `packages/ui/src/project-sidebar/workspace-map/model.test.ts` + 6 tes mesin kanvas (`gesture`, `camera`, `animation`, `drag`, `resize`, `layout-store`) + `selection.test.ts` + `cards.test.ts` + `preview.test.ts` + `drafts.test.ts`. **Paket `@zcode/ui` sebelumnya nol tes di daftar ini** — tanpa entri, tes UI tidak pernah jalan lewat `pnpm test:engineering` **T-184:** + `node-actions.test.ts`, `chat-list.test.ts`. **T-185:** + `map-search.test.ts`, `map-filters.test.ts`, `map-quota.test.ts`. **T-194:** + `map-interactions.test.ts` |
| `.oxlintrc.json` | ditambah (2026-11-11, T-177): override `max-lines: off` untuk `app/**` (legacy). Sejak `app/` ikut `main` (T-176), empat berkas besarnya menggagalkan `pnpm lint` dan karena itu **memblokir semua push** lewat pre-push hook. Hapus blok ini bersama folder `app/` |
| `packages/desktop/build/{icon.png,icon_windows.png,icon_installer.png,icon.ico,icon_installer.ico}` + `build/icons/{16…1024}.png` | diganti (2026-11-11, T-178): ikon ZCode diganti ikon Fungu (jamur amber + node tree), dirender 1024 px dari `design/ikon/fungu-ikon.svg` lalu diperkecil Lanczos + ICO multi-ukuran. Dipakai jendela dev Windows (`src/main/index.ts` membaca `build/icon_windows.png`), about/tray, dan build. `icon.icns`/`icon_installer.icns` (macOS) **belum** diganti — Pillow tidak menulis ICNS |
| `packages/ui/src/assets/fungu-logo.svg` | **baru** (2026-11-11, T-178): logo aplikasi 18×18 (jamur amber di kotak gelap) untuk titlebar & logo mobile. `logo-zai.svg` tidak diubah karena masih dipakai sebagai ikon provider Z.ai (`lib/oauthProviderIcon.tsx`) |
| `packages/ui/src/App.tsx` | diubah (2026-11-11, T-178): `appLogoUrl` memakai `@/assets/fungu-logo.svg` (baris 53), bukan `logo-zai.svg` |
| `packages/ui/src/components/mobile-ui/ZCodeAppLogo.tsx` | diubah (2026-11-11, T-178): impor logo Fungu; komentar Cina disesuaikan (Z 字形 → 蘑菇) |
| `packages/ui/src/root/RootStartupLoading.tsx` | diubah (2026-11-11, T-178): isi `ZCodeStartupLogo` diganti path jamur Fungu (badge startup, onboarding, titlebar). **T-188:** geometri ikon diperbaiki — `viewBox="160 220 704 610"` (ketat ke kotak jamur), `width/height` 704×610, dan `transform` `scale(0.33)` dibuang; sebelumnya ikon terpotong di sisi kanan dan bawah |
| `packages/desktop/src/renderer/index.html` | diubah (2026-11-13, T-188): SVG di dalam `.startup-logo-shell` (bingkai `#loading` sebelum React siap) diganti jamur Fungu dengan `viewBox` yang sama seperti badge React. Sebelumnya masih tiga garis logo ZCode upstream, jadi bingkai pertama dan badge React memperlihatkan ikon berbeda |

## Aturan sinkron

1. `git fetch upstream && git rebase upstream/main` di worktree fork. Jangan merge, jangan rewrite riwayat upstream.
2. Sisa konflik harus jatuh di berkas daftar patch saja. Kalau konflik muncul di berkas lain, berarti ada perubahan Fungu yang belum dicatat — catat dulu, baru lanjut.
3. Jangan mengubah `LICENSE`, `NOTICE.md`, atau `THIRD-PARTY-NOTICES.md` upstream. Setiap distribusi Fungu menyertakan pemberitahuan Apache-2.0 dan tidak boleh mengaku disponsori Z.ai.
4. Nama produk di UI boleh jadi "Fungu", tapi jangan menyentuh nama paket `@zcode/*` di `package.json` workspace — itu memperbesar konflik tanpa manfaat.
5. `pnpm bootstrap` hanya sekali; setelah itu cukup `pnpm install` bila lockfile berubah.
6. **Bahasa (K-69):** teks UI yang Fungu tambah atau ubah = Bahasa Indonesia (lewat entry locale Fungu, bukan string di komponen); kode, nama berkas, nama tes, dan komentar = Inggris. Teks upstream yang tidak diubah dibiarkan apa adanya.

## Perintah harian (sudah terbukti jalan di mesin ini)

```bash
cd <repo Fungu di mesin ini>          # sejak T-176 kode ada di main
SHIM=/c/Users/$USER/AppData/Local/Temp/tarfix        # dibuat sekali, lihat bagian Jebakan

# bootstrap: cukup sekali (butuh ~30-60 menit karena jaringan lambat)
PATH="$SHIM:$PATH" pnpm bootstrap

# menjalankan aplikasi; data dipisah supaya tidak bentrok dengan ZCode yang terpasang
PATH="$SHIM:$PATH" \
  ZCODE_DATA_BASE_DIR="C:/Users/$USER/AppData/Local/Temp/zcode-dev-home" \
  pnpm dev:desktop
```

Jalan pertama `dev:desktop` makan ~8 menit (build CLI `apps/zcode-cli` lalu tsup host/main/preload/scheduler, terlihat dari `.host-build-ready`, `.main-build-ready`, `.preload-build-ready`, `.scheduler-build-ready` di `packages/desktop/out/`). Setelah itu `[vite] ready` + `创建主窗口` menandakan jendela terbuka.

## Jebakan yang sudah ditemui

- **GNU tar vs bsdtar (mematikan `pnpm bootstrap`).** `prepare:agent-bundle` mengekstrak `npm-12.2.0.tgz` dengan `tar -xzf D:/…`, dan spawn-nya memakai `shell: true`. Kalau `tar` yang kena adalah GNU tar milik Git Bash (`/usr/bin/tar`, versi 1.35), argumen `D:/…` dibaca sebagai **host remote** → `tar (child): Cannot connect to D: resolve failed`. Obatnya: taruh `bsdtar` Windows di depan PATH, jangan mengubah kode upstream.
  ```bash
  SHIM=/c/Users/$USER/AppData/Local/Temp/tarfix
  mkdir -p "$SHIM" && cp /c/Windows/System32/tar.exe "$SHIM/tar.exe"
  PATH="$SHIM:$PATH" pnpm bootstrap      # pastikan POSIX (/c/...), bukan C:/...
  ```
  Verifikasi lewat jalur yang dipakai skrip: `PATH="$SHIM:$PATH" cmd //c "where tar"` harus menunjuk shim lebih dulu.
- **`ECONNRESET` saat mengunduh npm bawaan.** `packages/desktop/scripts/bundled-npm-assets.mjs:21` mengunduh `https://registry.npmjs.org/npm/-/npm-12.2.0.tgz` dengan sha512 tetap. Jaringan lambat memutusnya. Unduh manual lalu taruh di cache — skrip akan memverifikasi sendiri:
  `curl -sSL --retry 8 --retry-all-errors -C - -o node_modules/.cache/zcode-bundled-npm/npm-12.2.0.tgz https://registry.npmjs.org/npm/-/npm-12.2.0.tgz`
- Jaringan npm di mesin ini lambat (~30–45 KiB/s); `pnpm bootstrap` mengunduh ~2.700 paket. Jangan jalankan `du -sh node_modules` (lebih dari 2 menit).
- `ssh2` / `cpu-features` gagal dibangun di Windows ini ("Could not find any Visual Studio installation to use"). Keduanya opsional dan tidak menghentikan install; hanya perlu Visual Studio Build Tools kalau fitur SSH nanti dipakai.
- `pnpm` global 11.7.0 otomatis memakai 10.33.2 sesuai `packageManager`; jangan mengubah field itu.
- Dokumen resmi repo berbahasa Mandarin; nama berkasnya tetap bisa dicari dalam bahasa Inggris.
- `liveStatus` di `controller.ts:105` **belum dikonsumsi** `packages/ui` — UI memakai `activity.phase`. Kalau butuh `liveStatus`, itu perubahan Fungu yang harus dicatat.
- **Derau build di `git status`.** `apps/zcode-cli/packages/node-repl-host/dist-types/*.d.ts` (14 berkas) tampil termodifikasi karena CRLF setelah bootstrap. Jangan ikut ke-commit ke `zcode-fork`.
- **`upstream/main` belum ada setelah `git fetch upstream`** kalau riwayat upstream belum ditarik penuh. Di mesin baru, tunjuk manual ke commit tag (`a9fe401e`) supaya `zcode-fork` punya tracking ref.
- **Worktree di luar repo tidak boleh di-commit.** Masukkan ke `.git/info/exclude` (lokal), bukan `.gitignore`.
- **`tsc -p packages/ui/tsconfig.json --noEmit` selalu gagal** (TS6305: `packages/services/dist/index.d.ts` belum dibangun). Pakai mode build seperti skrip root: `node_modules/.bin/tsc -b packages/ui --force`. Typecheck UI butuh package `shared/services/rpc/provider` sudah dibangun dulu (`tsc -b` mengurusnya).
- **Tes UI tidak ikut `pnpm test:engineering` kecuali didaftarkan** di `scripts/engineering-test-files.json`. Jalankan satu berkas: `node_modules/.bin/vitest run --project engineering packages/ui/src/project-sidebar/peta/model.test.ts`.
- **Push dari klon shallow ditolak GitHub.** Worktree dibuat dari `git fetch --depth=1 upstream tag v3.17.2`, jadi `.git/shallow` berisi `a9fe401e`. Push `zcode-fork` ke `origin` gagal dengan `remote: fatal: did not receive expected object <sha>` (objek berganti tiap percobaan `--deepen`), karena server menelusuri lewat batas shallow. Obatnya **sekali**: `git fetch --unshallow --no-tags upstream main` (17 detik di mesin ini; riwayat upstream cuma 8 commit), setelah itu push normal 20 detik. Jangan mengakalinya dengan `--force` atau commit baru berakar.
- **Pre-push hook repo fork menolak push selama worktree kotor** (`scripts/check-push-worktree.mjs`). Derau CRLF 14 `.d.ts` `node-repl-host/dist-types` membuat worktree selalu "kotor", jadi push perlu `--no-verify`; kembalikan berkas itu dulu dengan `git checkout -- apps/zcode-cli/packages/node-repl-host/dist-types/` lalu jalankan pemeriksaan yang relevan manual (lint, typecheck, tes).
- **`git config core.autocrlf = true` di mesin ini.** `oxfmt` menulis LF, git menyimpan LF. Berkas upstream yang disentuh editor bisa tampil "seluruh berkas berubah" kalau baris LF/CRLF bercampur di dalam satu berkas — periksa `git diff --stat` sebelum commit.
