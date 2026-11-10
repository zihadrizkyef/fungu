# Fork: cara Fungu hidup di dalam ZCode

> **Baca ini sebelum menyentuh kode fork.** Dokumen ini menjawab satu pertanyaan yang sudah pernah bikin bingung beberapa kali: *"kode fork Fungu itu di mana, dan dari mana masuknya?"* Kalau ada yang tidak cocok dengan kenyataan di mesinmu, perbaiki dokumen ini dulu, baru kerjakan task.

## Konsep: Fungu = ZCode yang diganti sebagian

Fungu **bukan** aplikasi yang dijalankan di samping ZCode. Fungu **adalah** ZCode, dengan beberapa bagian diganti (K-68).

- Aplikasi yang kamu jalankan sebagai "Fungu" adalah hasil build dari repo `zai-org/ZCode` (Apache-2.0) yang kodenya ada di repo ini.
- Harness (tool, MCP, izin, subagent, todo, hook, skill, plugin, provider, browser, terminal) datang **utuh** dari upstream. Tidak ditulis ulang.
- Yang dikerjakan Fungu hanya **bagian yang berbeda**: sekarang itu peta proyek berbentuk kanvas (K-70) yang menggantikan daftar project/task di panel kiri.

## Tiga hal yang mudah tertukar

| Istilah | Yang dimaksud | Di mana |
| --- | --- | --- |
| **Repo main** | Dokumen proyek + mockup: `AGENTS.md`, `docs/`, `design/`, `scripts/` | branch `main` di `zihadrizkyef/fungu` — **tidak berisi kode aplikasi** |
| **Kode fork** | Isi lengkap ZCode, 17 ribu berkas | branch `zcode-fork`, checkout di worktree terpisah |
| **Fungu lama** | Aplikasi tulis-dari-nol sebelum K-68 (`app/`) | branch `legacy-fungu`, **read-only**, jangan digabung |

Folder `app/` yang masih terlihat di `main` adalah sisa legacy, bukan aplikasi yang dipakai sekarang.

## Alur satu perubahan Fungu

1. Kode ditulis di worktree `zcode-fork` (folder terpisah dari repo ini).
2. Sentuh **hanya** berkas Fungu, dan catat tiap berkas di [Daftar berkas patch Fungu](#daftar-berkas-patch-fungu).
3. Commit di `zcode-fork` dengan pesan `… (T-xxx)`.
4. Catat juga di `docs/TASKS.md`, `docs/PROGRESS.md`, dan `docs/KEPUTUSAN.md` bila ada keputusan baru — di branch `main`.
5. Push keduanya: `git push origin zcode-fork` dan `git push origin main`.
6. Setelah deviasi Fungu lulus (T-176), isi fork dipindah jadi `main`.

## Kenyataan per mesin (jangan ditebak)

Satu mesin tidak bisa melihat branch lokal mesin lain **sampai di-push**.

- Kalau sebuah branch diklaim ada tetapi `git ls-remote --heads origin` tidak menunjukkannya, **branch itu belum ada di repo** — apa pun isi laporan dari mesin lain.
- `docs/` adalah satu-satunya sumber kebenaran bersama. `git pull --ff-only origin main` dulu sebelum memutuskan arah.
- Folder worktree boleh beda per mesin; yang harus sama adalah commit di `zcode-fork` (pangkal `a9fe401e` = tag `v3.17.2`).

### Kondisi mesin yang tercatat

| Mesin | Worktree | Isi | Status |
| --- | --- | --- | --- |
| laptop-1 (2026-11-10) | `D:/Dev/Claude/Projects/zcode-fork` | `zcode-fork` = `v3.17.2`, bootstrap selesai, jendela ZCode pernah terbuka | **Belum pernah di-push.** Kode peta belum ditulis. Dokumen tertinggal 10 commit (belum tahu K-70) |
| laptop-2 (2026-11-11) | `C:/Users/zihad/Documents/Claude/zcode-fork-site` | `zcode-fork` dari tag yang sama, dibuat `git worktree add` di repo `Fungu`. Bootstrap **lulus (exit 0)** | `peta/model.ts` ditulis, **belum di-commit** |

### Cara menyelaraskan dua mesin

```bash
# di mesin yang punya kode fork tapi belum di-push
cd <worktree zcode-fork>
git push origin zcode-fork

# di mesin lain
git fetch origin
git worktree add <folder-baru> zcode-fork
git pull --ff-only origin main        # dokumen selalu dari main
```

Kalau dua mesin sama-sama menulis kode peta, hentikan salah satunya sampai commit kedua masuk ke `origin/zcode-fork`. Jangan diselesaikan dengan menyalin berkas manual.

## Sumber

| Hal | Nilai |
| --- | --- |
| Repo | `zai-org/ZCode` — Apache-2.0 |
| Rilis yang di-fork | `v3.17.2` (`a9fe401e`) |
| Riwayat upstream | di-*squash*, hanya 8 commit ("sync ZCode source …") → rebase murah |
| Remote | `upstream` (baca) · `origin` = `zihadrizkyef/fungu` (tulis) |
| Branch kerja | `zcode-fork`, tracking `upstream/main`. Folder worktree beda per mesin — lihat tabel kondisi mesin di atas |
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
| `packages/ui/src/project-sidebar/peta/PetaProyek.tsx` | komponen kanvas — **belum ditulis** |
| `packages/ui/src/project-sidebar/index.tsx` | daftar Projects/Tasks diganti peta; data dari hook yang sama |
| `packages/ui/src/i18n/locales/*.ts` | teks UI (K-69) |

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
| `packages/ui/src/project-sidebar/peta/model.ts` | **baru** (2026-11-11, T-172): `taskStatusOf`, `mapProjectsFromTree`, `countStatuses`, `sortTasks`, `applyFilters`, `layoutMap`, `wirePath`, `fitTransform`. Belum di-commit, belum dites |

## Aturan sinkron

1. `git fetch upstream && git rebase upstream/main` di worktree fork. Jangan merge, jangan rewrite riwayat upstream.
2. Sisa konflik harus jatuh di berkas daftar patch saja. Kalau konflik muncul di berkas lain, berarti ada perubahan Fungu yang belum dicatat — catat dulu, baru lanjut.
3. Jangan mengubah `LICENSE`, `NOTICE.md`, atau `THIRD-PARTY-NOTICES.md` upstream. Setiap distribusi Fungu menyertakan pemberitahuan Apache-2.0 dan tidak boleh mengaku disponsori Z.ai.
4. Nama produk di UI boleh jadi "Fungu", tapi jangan menyentuh nama paket `@zcode/*` di `package.json` workspace — itu memperbesar konflik tanpa manfaat.
5. `pnpm bootstrap` hanya sekali; setelah itu cukup `pnpm install` bila lockfile berubah.
6. **Bahasa (K-69):** teks UI yang Fungu tambah atau ubah = Bahasa Indonesia (lewat entry locale Fungu, bukan string di komponen); kode, nama berkas, nama tes, dan komentar = Inggris. Teks upstream yang tidak diubah dibiarkan apa adanya.

## Perintah harian (sudah terbukti jalan di mesin ini)

```bash
cd <folder worktree zcode-fork di mesin ini>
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
