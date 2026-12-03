---
name: kerjakandgnworktree
description: Kelola pekerjaan Fungu lewat git worktree: kerjakan task di worktree baru, lanjutkan worktree existing, tampilkan daftar, atau hapus yang sudah selesai. Worktree dan prompt asli tercatat di satu folder (Fungu-worktrees).
---

# Kerjakan dengan worktree

ROOT = `C:\Users\zihad\Documents\Claude\Fungu-worktrees` (di luar repo). Jangan buat worktree di tempat lain.

```
ROOT\INDEKS.md        # | Slug | Branch | Dibuat | Status |
ROOT\<slug>\          # worktree, branch fitur/<slug>
ROOT\_prompt\<slug>.md
```

Tentukan mode dari prompt pengguna: **baru**, **lanjut**, **daftar**, atau **hapus**. Bila tidak jelas, tanya satu kali.

## 1. Baru

1. Turunkan `<slug>` (kebab-case, singkat) dari prompt. Bila sudah ada di `INDEKS.md`, pakai mode **lanjut**.
2. Buat worktree dari repo utama:
   ```powershell
   $root = "C:\Users\zihad\Documents\Claude\Fungu-worktrees"
   New-Item -ItemType Directory -Force "$root\_prompt" | Out-Null
   git worktree add -b "fitur/<slug>" "$root\<slug>" main
   ```
3. Tulis `_prompt\<slug>.md` sebelum bekerja: tanggal, branch, `## Prompt asli` (salin persis, tanpa kredensial/data pelanggan), `## Log`. Tambah baris `berjalan` ke `INDEKS.md`.
4. Kerjakan semuanya dari dalam `$root\<slug>` (`pnpm install` bila perlu). Ikuti [AGENTS.md](../../../AGENTS.md); uji jendela nyata lewat `pnpm dev:desktop:queue`.
5. Selesai: commit, gabung ke `main`, push sesuai aturan AGENTS.md. Status `INDEKS.md` jadi `selesai (<hash>)`.

## 2. Lanjut

1. Cocokkan permintaan secara longgar dengan kolom Slug dan prompt asli di `INDEKS.md`. Beberapa kandidat atau tidak ada yang cocok: tanya pengguna, jangan menebak. Jangan buat worktree baru.
2. Baca `_prompt\<slug>.md`, lalu di worktree jalankan `git status`, `git log main..HEAD --oneline`, `git diff --stat` untuk tahu progres nyata. Sesi baru tidak mengingat percakapan lama.
3. Tambah prompt baru ke `## Log` (kutipan + tanggal), pastikan status `berjalan`, lanjut bekerja seperti langkah 4-5 mode baru.

## 3. Daftar

Baca `INDEKS.md` dan `git worktree list`. Tampilkan tabel: slug, branch, status, dan per worktree apakah ada perubahan belum di-commit dan jumlah commit di depan `main`. Tandai selisih: worktree ada di git tapi tidak di indeks, atau di indeks tapi folder hilang. Hanya melaporkan, tidak mengubah apa pun.

## 4. Hapus

Hanya bila pengguna memintanya, dan untuk slug yang disebut.

1. Periksa dulu: worktree bersih, dan `git merge-base --is-ancestor fitur/<slug> main` berhasil. Bila tidak, **berhenti** dan laporkan (perubahan belum di-commit / commit belum di `main`); jangan `--force` atau `branch -D` tanpa persetujuan eksplisit.
2. `git worktree remove "$root\<slug>"`, `git branch -d "fitur/<slug>"`, `git worktree prune`.
3. Status `INDEKS.md` jadi `dibersihkan`. Catatan `_prompt\<slug>.md` tidak dihapus.

Lapor ke pengguna: slug, branch, jalur worktree dan catatan; di akhir, hash commit dan status push (atau hasil penghapusan).
