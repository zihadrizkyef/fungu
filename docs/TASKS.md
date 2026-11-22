# Papan tugas

Papan ini **hanya berisi task yang masih terbuka** (`todo`, `doing`, `blocked`). Task `done` dan `batal` ada di [TASKS-ARSIP.md](TASKS-ARSIP.md). Kalau ID di kolom "Butuh" tidak ada di sini, berarti sudah selesai atau batal.

**Cara pakai:**

1. Baca ulang file ini tepat sebelum mengklaim.
2. Ambil task `todo` yang semua task di kolom "Butuh"-nya sudah tidak ada di papan ini (sudah `done`).
3. Klaim: ubah status jadi `doing`, isi "Dikerjakan" dengan `<nama sesi> · <tanggal>`, misalnya `T-243 · Hapus proyek dari peta · 2026-11-20`; salin barisnya ke "Sedang dikerjakan".
4. Jangan menyentuh "Area" milik task `doing` sesi lain.
5. Selesai: isi "Hasil", ubah jadi `done`, lalu **pindahkan barisnya ke TASKS-ARSIP.md** (milestone yang sama) dan hapus dari "Sedang dikerjakan". Pekerjaan lanjutan ditulis sebagai task baru.

**Status:** `todo` · `doing` · `done` · `blocked` (tulis alasannya di kolom Hasil) · `batal`

**ID baru:** satu angka setelah ID terbesar di kedua file. Cari dengan:
`grep -oh "T-[0-9]*" docs/TASKS.md docs/TASKS-ARSIP.md | sort -t- -k2 -n | tail -1`

---

## Sedang dikerjakan

| ID    | Task                                                                                          | Status | Area                                                      | Dikerjakan                                     | Catatan                                            |
| ----- | --------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------- |

---

## MN · Node peta = proyek ZCode (sejak K-97, 2026-11-23)

> **Baca [NODE-PROYEK.md](NODE-PROYEK.md) dulu**: bagian "Model" dan bagian task-mu. Langkah, berkas, dan syarat selesai tiap task ada di sana. Kerjakan berurutan.

| ID    | Task | Status | Butuh | Area | Dikerjakan | Hasil |
| ----- | ---- | ------ | ----- | ---- | ---------- | ----- |
| T-266 | Database + service: kolom `projects.parent_id`, nama unik per induk, folder milik satu node, hapus subtree, folder warisan di `prepareSession`/`moveTask` | todo | | `packages/services/src/project-storage/`, `packages/services/src/project/`, tes services | | |
| T-267 | Peta membaca pohon dari `parentId`; grup sintetis (`group-store`, `GroupNode`, `useMapGroups`) dibuang | todo | T-266 | `workspace-map/` (data + render) | | |
| T-268 | Satu menu node: subnode, ganti nama, atur folder, bintang, pindah, hapus, garis sambung, klik 2× latar → semua lewat `projectService` | todo | T-267 | `workspace-map/` (menu + aksi), locale `map.*` | | |
| T-269 | Chat baru dari node = `projectId` saja; cabut tambalan `folderTarget` di `useRootWorkspaceActions.ts` | todo | T-266, T-267 | `packages/ui/src/root/useRootWorkspaceActions.ts`, `workspace-map/useMapDoubleClick.ts`, `model.ts` | | |
| T-270 | Uji ujung-ke-ujung (skenario "Bara") di jendela dev + perbarui PETA.md/FORK.md | todo | T-268, T-269 | `docs/` | | |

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
| T-263 | **Peta: node baru muncul dekat induknya walau induk sudah digeser** — "Bikin node di dalam" dan chat baru memakai posisi tampil induk (lewat `placeNode`), bukan tata letak dasar yang sudah dibekukan T-261 | todo | – | `packages/ui/src/project-sidebar/workspace-map/` (`useMapGroups.tsx`, `WorkspaceMap.tsx`), `docs/PETA.md` §13.4 | – | Lanjutan T-261; belum dikerjakan |

## Lain-lain

| ID    | Task | Status | Butuh | Area | Dikerjakan | Hasil |
| ----- | ---- | ------ | ----- | ---- | ---------- | ----- |
