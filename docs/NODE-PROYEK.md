# Node peta = proyek ZCode (milestone MN, K-97)

> Dibaca oleh sesi yang mengerjakan T-266 sampai T-270. Baca bagian "Model" dulu, lalu hanya bagian task-mu.
> Status task ada di [TASKS.md](TASKS.md). Keputusan lengkap: [KEPUTUSAN.md § K-97](KEPUTUSAN.md#k-97--node-peta--proyek-zcode-satu-pohon-di-database-zcode).

## Kenapa

Peta menggantikan side panel ZCode. Saat ini peta punya dua jenis kotak:

- **Proyek**: tersimpan di database ZCode (tabel `projects`).
- **Grup**: buatan Fungu, hanya tersimpan di `localStorage` (`fungu:project-map:groups`). ZCode tidak tahu apa-apa soal grup.

Akibatnya muncul bug nyata. Grup "Bara" diberi folder Bara, lalu dibuat chat. Folder itu didaftarkan sebagai proyek baru, sehingga peta menggambar kotak "Bara" kedua dengan menu yang berbeda.

## Model (wajib dipatuhi semua task MN)

1. **Satu node = satu baris `projects`.** Tidak ada lagi grup sintetis. `group-store.ts`, `chatGroup`, `projectGroup`, dan key `localStorage` `fungu:project-map:groups` dibuang tanpa migrasi (masih tahap development, data lama tidak dipertahankan).
2. **Pohon disimpan di kolom baru `projects.parent_id`** (`NULL` = akar). Induk harus host yang sama, tidak boleh siklus, tidak boleh baris terhapus. Proyek remote tetap di akar (tidak ikut fitur pohon).
3. **Folder = `project_roots`.** Node tanpa folder adalah proyek dengan `roots` kosong. Upstream sudah mendukung ini (`saveProject` tanpa `roots`, `initializeProjectRoot`).
4. **Folder diwariskan.** Node tanpa folder yang punya leluhur berfolder memakai folder leluhur terdekat (*folder efektif*). Folder warisan **tidak disimpan** ke `project_roots`; dihitung saat dipakai.
5. **Satu folder = satu node.** Folder yang sudah menjadi root node lain **ditolak** (`project.root-owned-by-other`), lalu UI menampilkan toast "Folder ini sudah dipakai node «X»". Inilah yang menutup bug duplikat. Folder warisan tidak dihitung sebagai "memakai".
6. **Nama unik per induk**, bukan per host. "frontend" boleh ada di bawah dua induk yang berbeda.
7. **Favorit = `projects.pinned`.** Satu kolom untuk semua node.
8. **Urutan saudara = `projects.position`.**
9. **Chat = task ZCode dengan `project_id` = node tempatnya.** Memindahkan chat ke node lain berarti `moveTask` ke node itu. Tidak ada tabel penempatan chat terpisah.
10. **Hapus node = soft-delete node beserta seluruh keturunannya** dalam satu transaksi. Pulihkan node dari Pengaturan › Proyek hanya memulihkan node itu sendiri; kalau induknya masih terhapus, node yang dipulihkan naik ke akar.
11. **Tetap di `localStorage`** (murni tampilan): posisi kartu (`layout`), kamera, lipat/buka (`expanded`), bentuk rapikan (`arrange`), sisi garis (`links`).

## T-266 · Database dan service: pohon node di tabel `projects`

**Area:** `packages/services/src/project-storage/`, `packages/services/src/project/`, tes di `packages/services/test/` (cari pola tes repository yang sudah ada dengan `grep -rl "saveProject" packages/services`).

1. `schema.ts`: tambah kolom `parent_id TEXT` di `projects` lewat `ensureColumns` (dipanggil di `addProjectSchema`). Ganti indeks `idx_projects_host_name` menjadi unik per `(host_id, coalesce(parent_id,''), name) WHERE deleted=0`: `DROP INDEX IF EXISTS` lalu buat dengan nama baru `idx_projects_host_parent_name`. Perbarui `schema.baseline.sql` kalau ada tes yang membandingkannya.
2. `repository-contract.ts`: `VirtualProject.parentId?: string | null`; `SaveProjectInput.parentId?: string | null` (`undefined` = tidak diubah, `null` = pindah ke akar).
3. `project/index.ts`: `saveProjectSchema` menerima `parentId: z.string().min(1).nullable().optional()`. `reuseExistingRoot` tetap menolak key lain.
4. `project-repository.ts`:
   - Baca `parent_id` ke `VirtualProject.parentId` di semua tempat yang membangun objek proyek.
   - `saveProject`: validasi induk (ada, tidak terhapus, host sama, bukan diri sendiri/keturunan, lalu `project.invalid-parent`); tulis `parent_id`; loop sufiks nama `(2)` dibatasi ke saudara (induk sama).
   - `saveProject`: kalau salah satu `roots` sudah menjadi root proyek lain yang tidak terhapus, lempar `project.root-owned-by-other`. Pengecualian: `reuseExistingRoot` tetap mengembalikan proyek pemiliknya seperti sekarang.
   - `deleteProject`: soft-delete subtree (CTE rekursif `WITH RECURSIVE`).
   - `restoreProject`: kalau induknya terhapus, set `parent_id = NULL`.
   - `moveTask`: kalau proyek tujuan tidak punya root sendiri tetapi folder efektifnya sama dengan `task.root_path`, izinkan tanpa menambah root.
   - Tambah helper `effectiveRootPath(projectId)`: root utama sendiri, atau root utama leluhur terdekat.
5. `project/index.ts` `prepareSession`: kalau proyek tidak punya root dan punya folder efektif dari leluhur, pakai folder itu sebagai `workspacePath` (cek `readPrimaryRootStatus`), **jangan** panggil `initializeProjectRoot`. Kalau tidak ada folder efektif sama sekali, perilaku upstream tetap: buat folder di `workspaceDirectory/<id>`.
6. Tes: induk valid/siklus/host beda, nama sama di induk berbeda boleh, folder milik node lain ditolak, hapus subtree, pulihkan saat induk terhapus, folder efektif warisan, `moveTask` ke node tanpa folder.
7. Catat berkas upstream yang diubah di FORK.md (tabel patch).

**Selesai bila:** semua tes baru dan lama di area lulus, `tsc -b` untuk `packages/services` bersih, dan UI belum disentuh.

## T-267 · Peta membaca pohon dari `parentId`, grup sintetis dibuang

**Area:** `packages/ui/src/project-sidebar/workspace-map/` (data dan render saja, belum menu).

1. `model.ts` `mapProjectsFromTree`: bawa `parentId` dan *folder efektif* (root sendiri atau warisan leluhur) ke `MapProject`.
2. `map-forest.ts` `buildMapForest`: bangun pohon dari `parentId` proyek. Anak sebuah node = node anak (urut `position`) + chat dengan `projectId` node itu. Hapus semua cabang `group`.
3. Hapus `group-store.ts` (+ tesnya), `GroupNode.tsx`, `group-card.test.ts`, bagian grup di `useMapForests.ts`, `MapWorld.tsx`, `WorkspaceMap.tsx`, `map-delete.ts`, `map-links.ts` (`MapGroupState`), `map-filters.ts`, `map-search.ts`. `MapNodeKind` tidak lagi punya `"group"`.
4. Kartu node memakai `ProjectNode.tsx` untuk semua node. Chip folder: folder sendiri ditulis biasa, folder warisan ditulis miring/putus-putus (sama seperti chip warisan grup sekarang), dan node tanpa folder efektif menampilkan "Belum ada folder".
5. `useMapGroups.tsx` boleh dikosongkan atau dihapus. Menu yang rusak karena grup hilang cukup disembunyikan; menunya dikerjakan T-268.
6. Perbarui tes `map-forest.test.ts`, `model.test.ts`, dan tes lain yang memakai grup. Daftarkan/hapus berkas tes di `scripts/engineering-test-files.json`.

**Selesai bila:** typecheck UI bersih, tes engineering peta lulus, dan peta di jendela dev menampilkan node bertingkat dari database.

## T-268 · Menu dan aksi node disatukan

**Area:** `workspace-map/{node-actions.ts,useMapNodeActions.tsx,MapNodeMenu.tsx,MapMoveDialog.tsx,useMapLinkActions.ts,map-links.ts,useMapDoubleClick.ts,useMapProjectDialogs.tsx}`, `packages/ui/src/i18n/locales/*.ts`.

Satu menu ⋯ untuk semua node (`MapMenuKind` = `"root" | "node" | "task"`). Semua aksi memanggil `projectService` dan tidak menulis `localStorage`.

| Menu | Aksi |
|---|---|
| Masuk node | fokus cabang (yang sudah ada) |
| Tambah chat di sini | lihat T-269 |
| Tambah subnode di sini | `saveProject({ parentId: id, defaultName: "Node baru" })`, lalu rename inline |
| Ganti nama `F2` | `saveProject({ id, name })` |
| Atur folder… | pilih folder (dialog folder yang sudah ada, bawa dari `useMapGroups`), lalu `saveProject({ id, roots: [folder] })`. Kosongkan = `roots: []`. Galat `project.root-owned-by-other` menjadi toast "Folder ini sudah dipakai node «X»" |
| Ubah proyek… | `ProjectEditor` upstream (hanya untuk node yang punya folder sendiri) |
| Bintangi | `saveProject({ id, pinned })` |
| Pindahkan ke… | `MapMoveDialog` berisi semua node kecuali diri dan keturunannya, plus "Akar"; `saveProject({ id, parentId })` |
| Kembalikan posisi | yang sudah ada |
| Semua chat di node ini… | yang sudah ada |
| Hapus node… | dialog hapus yang sudah ada; sebut jumlah subnode + chat; `deleteProject` |

- **Klik 2× latar** = `saveProject({ parentId: null, defaultName: "Node baru" })` di titik klik (perilaku K-91 tetap).
- **Garis sambung (K-94)**: menarik node ke node lain = `saveProject({ id: anak, parentId: induk })`; chat ke node = `moveTask`. Aturan tolak tinggal siklus, chat sebagai induk, dan host beda.
- Hapus menu "Bubarkan grup" dan "Arsipkan" milik grup.
- Teks baru ditulis dalam Bahasa Indonesia di key `map.*` milik Fungu di `en-US.ts` **dan** `zh-CN.ts` (keduanya berisi teks Indonesia Fungu); hapus key grup yang tidak dipakai lagi (`map.menu.deleteGroup`, `map.confirm.groupDelete*`, dll.).
- Tes: `node-actions.test.ts`, `map-links.test.ts`.

**Selesai bila:** semua baris tabel di atas jalan di jendela dev, dan tidak ada sisa referensi `group` di `workspace-map/` (`grep -n "group" workspace-map/*.ts*` hanya menyisakan `TaskGroup` upstream bila ada).

## T-269 · Chat baru dari node = `projectId` saja

**Area:** `packages/ui/src/root/useRootWorkspaceActions.ts`, `workspace-map/useMapDoubleClick.ts`, `workspace-map/model.ts`.

1. Klik 2× node / ikon chat / menu "Tambah chat" memanggil alur proyek standar (`projectId` + `hostId`). Folder warisan diurus `prepareSession` (T-266).
2. Cabut tambalan `folderTarget` di `useRootWorkspaceActions.ts` dari commit `5225f9c7`, `dfc3956d`, `03b7f3bf` (validasi `targetWorkspace.workspacePath`, `saveProject reuseExistingRoot`). Kembalikan berkas itu sedekat mungkin ke upstream (`git diff upstream/main -- packages/ui/src/root/useRootWorkspaceActions.ts`). Pertahankan hanya bagian yang masih dipakai fitur lain (`workspace.startDraft` ekstensi); kalau ragu, tanya user.
3. Hapus `projectForFolder`/`sameFolderPath`/`projectPrimaryRootPath` di `model.ts` bila tidak dipakai lagi.
4. Perbarui baris FORK.md untuk berkas-berkas itu.

**Selesai bila:** chat baru dari node tanpa folder sendiri berjalan di folder leluhur, composer menampilkan node itu sebagai proyek (bukan "Select project"), dan tidak muncul kotak baru di peta.

## T-270 · Uji ujung-ke-ujung + dokumen

**Area:** `docs/PETA.md`, `docs/FORK.md`, `docs/KEPUTUSAN.md`.

Jalankan `.\scripts\dev-desktop-isolated.ps1`, lalu ikuti skenario ini (screenshot terang + gelap):

1. Klik 2× latar → "Node baru" → ganti nama "Bara" → Atur folder `…\Bara` → klik 2× → kirim chat. **Hanya ada satu kotak "Bara"**, dan composer menampilkan proyek Bara.
2. Tambah subnode "api" di Bara tanpa folder → klik 2× → chat berjalan di folder Bara; chat tampil di bawah "api".
3. Node kedua diberi folder yang sama → toast "Folder ini sudah dipakai node «Bara»".
4. Bintangi "api" → Fokus hari ini menampilkan cabangnya; restart aplikasi → bintang tetap ada.
5. Tarik garis "api" ke node lain → induk pindah, posisi kartu tidak bergeser (K-94).
6. Hapus "Bara" → "api" dan chat-chatnya ikut hilang; pulihkan dari Pengaturan › Proyek.

Perbarui PETA.md (bagian grup T-174 → model node K-97) dan tandai sisa catatan grup sintetis sebagai usang.
