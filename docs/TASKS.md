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
| T-175 | **Aturan sinkron upstream setelah `main` jadi repo gabungan (T-176)**: tentukan prosedur (merge vs rebase), skrip cek daftar berkas patch, dan tulis di FORK.md + AGENTS.md | todo | T-176 | docs/FORK.md, AGENTS.md, scripts/ | – | – |
| T-232 | **Skin UI Fungu lapis 2**: bentuk dan animasi header chat, komposer, dan balon pesan milik Fungu (panel fitur upstream tetap dipakai); sisa warna hardcoded merek provider, Mermaid/Shiki, dan grafik data. Mockup baru di `design/acuan/` dulu, tunjukkan ke user, baru ubah komponen v4 | todo | T-180 | `design/acuan/`, `packages/ui/src/v4/**`, `packages/ui/src/fungu-shell/**`, docs | – | – |

## MC · Langganan Claude lewat Claude CLI (sejak K-81, 2026-11-16)

> **Baca [CLAUDE-CLI.md](CLAUDE-CLI.md) dulu**: tujuan, aturan K-03/K-59, opsi arsitektur, peta titik sambung fork, tabel pemetaan stream-json → v4, katalog fitur, dan acuan port legacy. Area pasti tiap task baru ditetapkan setelah T-204; isi kolom Area saat mengklaim. Perubahan UI wajib mockup di `design/acuan/` dulu.

| ID    | Task | Status | Butuh | Area | Dikerjakan | Hasil |
| ----- | ---- | ------ | ----- | ---- | ---------- | ----- |
| T-234 | **Implementasi fork sesi Claude (K-86)**: salin entri `fungu:claude-session-id` ke bundle fork `commitForkBundle` dengan id/sessionID anak + penanda `fork-session`, lalu adapter mengirim `--resume <id induk> --fork-session` pada giliran pertama chat anak. Uji: fork sesi Claude dapat id CLI baru; chat anak tidak menimpa sesi induk | todo | T-233 | `apps/zcode-cli/packages/core/src/runtime/methods/session-fork.ts`, `apps/zcode-cli/packages/bootstrap/src/app/{claudeSessionResume,input-facade,claudeChatSession}.ts`, tes, docs | – | – |

## Lain-lain

| ID    | Task | Status | Butuh | Area | Dikerjakan | Hasil |
| ----- | ---- | ------ | ----- | ---- | ---------- | ----- |
