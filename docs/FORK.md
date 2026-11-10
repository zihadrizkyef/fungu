# Fork: cara Fungu hidup di dalam ZCode

Dokumen ini adalah peta kerja fork (K-68). Isinya fakta kode upstream yang sudah diperiksa, tempat Fungu menempel, dan aturan supaya sinkron ke upstream tetap murah. **Baca ini sebelum menyentuh kode fork.**

## Sumber

| Hal | Nilai |
| --- | --- |
| Repo | `zai-org/ZCode` — Apache-2.0 |
| Rilis yang di-fork | `v3.17.2` (`a9fe401e`) |
| Riwayat upstream | di-*squash*, hanya 8 commit ("sync ZCode source …") → rebase murah |
| Remote | `upstream` (baca) · `origin` = `zihadrizkyef/fungu` (tulis) |
| Branch kerja | `zcode-fork` (tracking `upstream/main`). Worktree **per mesin**: laptop-1 `D:/Dev/Claude/Projects/zcode-fork`, laptop-2 `C:/Users/zihad/Documents/Claude/zcode-fork-site` (`git worktree add <folder> zcode-fork`) |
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
| Shell aplikasi | `packages/ui/src/App.tsx:1178` → `app-shell/WorkspaceShellLayout.tsx:2179`, `:2555` |
| Sidebar proyek (sumber daftar) | `packages/ui/src/project-sidebar/index.tsx:69` (`ProjectSidebar`), baris `:176` |
| Data pohon proyek | `project-sidebar/useProjectTree.ts:34` → `project-tree-reader.ts:9` → RPC `"project"` (`packages/shared/src/channels.ts:123`) |
| Tab workspace yang terbuka | `packages/ui/src/store/tabStore.ts:113`, proyeksi `App.tsx:417` |
| Buka workspace | `root/useRootWorkspaceActions.ts:643` `handleOpenWorkspace` → `:545` `handleSelectProject` → `platform.activateOrSetWorkspace` (`desktop/src/main/desktopMainIpcPlatform.ts:181`) |
| Buka task lama | `app-shell/useWorkspaceTaskNavigation.ts:67` → `taskNavigationWorkspace.ts:6` |

Catatan: "buka workspace" **bukan** jendela baru — `primaryWindowCoordinator.ts:68` selalu memakai ulang jendela yang ada; hasilnya tab + draft chat.

## Titik sisip "Peta Proyek" (pilihan untuk T-172)

**Yang dipilih: view baru, bukan mengganti sidebar.** Menambah mode utama hanya menyentuh 3–6 berkas; mengganti sidebar merembet ke 93 berkas pengimpor dan 33 berkas `workspaceTabs`.

1. `packages/ui/src/app-shell/types.ts:211` — tambah nilai di `WorkspaceMainView` (`"chat" | "automations" | "plugin-store"` → `+ "peta"`).
2. `packages/ui/src/app-shell/WorkspaceShellLayout.tsx:2778-2864` — cabang render, ikuti pola `workspaceMainView === "automations"`.
3. `packages/ui/src/App.tsx:864` — pengatur nilai view + tombol pembuka (pola tombol sidebar `:2229`).
4. Komponen kanvas baru + 2 berkas locale i18n.
5. Opsional: `packages/ui/src/Root.tsx:1575` (layar saat belum ada workspace) — **hati-hati**, `Root.tsx:1164-1229` otomatis membuat workspace default lewat `ensureConversationWorkspace()`, jadi cabang itu praktis tak pernah tampil kecuali digerbangi.

Jalur mount desktop: `packages/desktop/src/renderer/src/main.tsx:336` (`<Root …>`).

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
| _(kosong — diisi saat T-172)_ | |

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
