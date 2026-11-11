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

## Titik sisip Peta Proyek (K-70, T-172)

**Yang dipilih: ganti isi `ProjectSidebar`, bukan menambah view baru.** `WorkspaceShellLayout.tsx:2179` memanggil `<WorkspaceSidebar …>` yang cuma meneruskan `ProjectSidebar`, jadi berkas pengimpor di luar `project-sidebar/` tidak perlu diubah.

| Berkas | Perubahan |
| --- | --- |
| `packages/ui/src/project-sidebar/peta/model.ts` | **baru**: model murni peta (status task, pohon, tata letak, garis, fit) |
| `packages/ui/src/project-sidebar/peta/PetaProyek.tsx` | **baru**: komponen kanvas — judul + saringan, kanvas geser/zoom, node proyek & task, rel, lapisan layar penuh |
| `packages/ui/src/project-sidebar/index.tsx` | daftar Projects/Tasks diganti `<PetaProyek>`; state `mapMode` (`panel`/`full`/`rail`) + lapisan layar penuh. Jalur home-only (saklar `webRemoteControlWorkspaceSwitcher`) **tetap** memakai daftar relai |
| `packages/ui/src/i18n/locales/en-US.ts`, `zh-CN.ts` | entri `map.*` berisi teks Indonesia (K-69). Dua berkas locale ini satu-satunya yang ada, jadi keduanya diisi string yang sama |

**Keputusan kecil di dalam T-172 (bisa diubah kalau user tidak setuju):**

- **Chat baru tersisa satu jalan: tombol `+` di header** (`ProjectSidebarNavigation`, membuka chat baru di workspace aktif). Yang hilang bersama daftar lama: tombol `+` per proyek, pilihan tampilan (Projects/Grouped/Timeline/Unread), lipat/sematkan/urutkan proyek, menu-kanan proyek, dan pengelolaan arsip. Klik baris proyek **tidak** diberi aksi (di upstream baris proyek hanya mengembang/melipat, tidak ada navigasi). Kalau user mau jalan itu kembali di dalam peta, jadikan tugas baru.
- **Grup bertingkat** belum ada: upstream tidak punya grup proyek. Kosakata `MapNode.parent`/`depth` sudah siap untuk itu (T-173).
- **Layar penuh = satu lapisan `absolute inset-0` yang dipasang di akhir `<aside>` sidebar.** Karena `aside` tidak `relative`, lapisan itu diposisikan terhadap shell jendela (`WorkspaceShellLayout`), sehingga ⤢ **menutupi seluruh jendela** (chat ikut tertutup) — persis "peta layar penuh" di mockup. Tidak ada berkas upstream di luar `project-sidebar/` yang disentuh, dan tidak perlu melebarkan panel. Esc atau klik task mengembalikan ke tampilan normal.
- **Tata letak peta selalu vertikal** (proyek ke bawah, chat menggantung di bawahnya), termasuk saat layar penuh. Mockup menggambar layar penuh dengan pohon ke kanan; itu belum diikuti.
- **Proyek terlipat secara default.** Yang disimpan di `localStorage` adalah himpunan proyek yang **dibuka** (`fungu:project-map:expanded`), bukan yang dilipat — supaya proyek baru tidak muncul dengan seluruh chatnya terbuka. Proyek dari chat aktif dibuka otomatis saat peta pertama tampil.
- **Pill teks hanya untuk status yang perlu ditindak** (`butuh kamu`, `kendala`, `jalan`, `nunggu`). `beres`/`nganggur`/`draf` hanya titik warna: 150+ chat dengan pill di tiap baris jadi derau. Ini deviasi kecil dari mockup (mockup memasang pill di semua baris).
- **Status task:** `attention` (ada izin/pertanyaan tertunda) → `failed` (`phase: error`, atau `task.status === "error"`) → `running` (`prewarming`/`running`, atau `hasBackgroundWork`) → `draft` (`phase: "draft"`) → `done` (`completedSuccess`/`completedInterrupted`, atau `task.status === "completed"`) → `idle`. **Kalau tidak ada baris `activity`**, status diambil dari `task.status` yang tersimpan; `status === "running"` yang tersimpan **diabaikan** (upstream: "残留 status=running 不能置顶历史任务"). `waiting` disiapkan untuk pergeseran protokol.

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
| `packages/ui/src/project-sidebar/peta/model.ts` | **baru** (2026-11-11, T-172): `taskStatusOf` (+ fallback `task.status`), `mapProjectsFromTree`, `countStatuses`, `compareTasks`/`sortTasks`, `applyFilters`, `layoutMap`, `wirePath`, `fitTransform`, `MAP_PILLED_STATUSES`. Ukuran node: proyek 224×58, task 208×34, indent 14. Dites di `model.test.ts` |
| `packages/ui/src/project-sidebar/peta/model.test.ts` | **baru** (2026-11-11, T-172): 30 tes model. Didaftarkan di `scripts/engineering-test-files.json` (lihat baris di bawah) |
| `packages/ui/src/project-sidebar/peta/PetaProyek.tsx` | **baru** (2026-11-11, T-172): komponen peta (judul + meta, saringan, kanvas geser/zoom, rel, lapisan layar penuh, auto-scroll ke chat aktif). `data-testid`: `project-map`, `project-map-project`, `project-map-task`, `project-map-canvas`, `project-map-meta`, `project-map-fullscreen`, `project-map-hide`, `project-map-rail-open`. State buka/lipat disimpan di `localStorage` `fungu:project-map:expanded`. **Diubah (2026-11-11, T-177):** rel bisa diklik di mana saja, diberi `data-map-rail` + `data-testid="project-map-rail"`, label tegak `map.railHint`, dan mengimpor `peta-rail.css` |
| `packages/ui/src/project-sidebar/peta/peta-rail.css` | **baru** (2026-11-11, T-177): `:has([data-map-rail])` mengecilkan `[data-workspace-sidebar-panel]` jadi 60 px (sesuai mockup) dan mematikan drag handle selama rel. Satu-satunya sentuhan ke lebar panel; `WorkspaceShellLayout` tidak diubah |
| `packages/ui/src/project-sidebar/index.tsx` | diubah (2026-11-11, T-172): region daftar proyek diganti peta; impor yang tinggal tak terpakai (`ProjectTaskRows`, `ProjectSections`, `ProjectSidebarListHeader`, `SortableProjects`, `TaskGroupedView`, `ProjectSidebarNode`, `useProjectConnectionDiagnostics`) dilepas. **Enam baris ekspor di atas berkas dibiarkan** karena dipakai berkas lain. **Diubah lagi (2026-11-11, T-177):** saat `mapMode === "rail"`, `ProjectSidebarNavigation` dan `WorkspaceSidebarFooter` tidak dirender supaya labelnya tidak terpotong di lebar 60 px |
| `packages/ui/src/i18n/locales/en-US.ts` | ditambah (2026-11-11, T-172): 22 entri `map.*`, nilainya Bahasa Indonesia (K-69). **T-177:** +1 entri `map.railHint` (23 total) |
| `packages/ui/src/i18n/locales/zh-CN.ts` | ditambah (2026-11-11, T-172): 22 entri `map.*` yang sama. **T-177:** +1 entri `map.railHint` (23 total) |
| `scripts/engineering-test-files.json` | ditambah (2026-11-11, T-172): `packages/ui/src/project-sidebar/peta/model.test.ts`. **Paket `@zcode/ui` sebelumnya nol tes di daftar ini** — tanpa entri, tes UI tidak pernah jalan lewat `pnpm test:engineering` |
| `.oxlintrc.json` | ditambah (2026-11-11, T-177): override `max-lines: off` untuk `app/**` (legacy). Sejak `app/` ikut `main` (T-176), empat berkas besarnya menggagalkan `pnpm lint` dan karena itu **memblokir semua push** lewat pre-push hook. Hapus blok ini bersama folder `app/` |
| `packages/desktop/build/{icon.png,icon_windows.png,icon_installer.png,icon.ico,icon_installer.ico}` + `build/icons/{16…1024}.png` | diganti (2026-11-11, T-178): ikon ZCode diganti ikon Fungu (jamur amber + node tree), dirender 1024 px dari `design/ikon/fungu-ikon.svg` lalu diperkecil Lanczos + ICO multi-ukuran. Dipakai jendela dev Windows (`src/main/index.ts` membaca `build/icon_windows.png`), about/tray, dan build. `icon.icns`/`icon_installer.icns` (macOS) **belum** diganti — Pillow tidak menulis ICNS |
| `packages/ui/src/assets/fungu-logo.svg` | **baru** (2026-11-11, T-178): logo aplikasi 18×18 (jamur amber di kotak gelap) untuk titlebar & logo mobile. `logo-zai.svg` tidak diubah karena masih dipakai sebagai ikon provider Z.ai (`lib/oauthProviderIcon.tsx`) |
| `packages/ui/src/App.tsx` | diubah (2026-11-11, T-178): `appLogoUrl` memakai `@/assets/fungu-logo.svg` (baris 53), bukan `logo-zai.svg` |
| `packages/ui/src/components/mobile-ui/ZCodeAppLogo.tsx` | diubah (2026-11-11, T-178): impor logo Fungu; komentar Cina disesuaikan (Z 字形 → 蘑菇) |
| `packages/ui/src/root/RootStartupLoading.tsx` | diubah (2026-11-11, T-178): isi `ZCodeStartupLogo` diganti path jamur Fungu (badge startup, onboarding, titlebar) |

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
