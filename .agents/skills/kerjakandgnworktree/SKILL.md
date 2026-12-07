---
name: kerjakandgnworktree
description: Kelola pekerjaan Fungu lewat git worktree: kerjakan task di worktree baru, lanjutkan worktree existing, tampilkan daftar, atau hapus yang sudah selesai. Worktree dan prompt asli tercatat di satu folder (Fungu-worktrees).
---

# Kerjakan dengan worktree

ROOT = `%USERPROFILE%\Documents\Claude\Fungu-worktrees` (di luar repo). Jangan hardcode nama user
dan jangan buat worktree di tempat lain. Di PowerShell `$root = Join-Path $env:USERPROFILE "Documents\Claude\Fungu-worktrees"`; di Git Bash `root="$HOME/Documents/Claude/Fungu-worktrees"`.

```
ROOT\INDEKS.md        # | Slug | Branch | Dibuat | Status |
ROOT\<slug>\          # worktree, branch fitur/<slug>
ROOT\_prompt\<slug>.md
```

## 0. Discovery per mesin

Skill ini dipakai dari tiga mesin Fungu; pastikan masing-masing bisa menemukannya:

| Mesin | Folder yang dibaca | Tindakan |
| --- | --- | --- |
| ZCode (provider custom) | `<repo>/.agents/skills` | tidak perlu apa-apa |
| opencode | `<repo>/.agents/skills` (kompatibilitas) + `.opencode/skills` | tidak perlu apa-apa |
| Claude Code | `<repo>/.claude/skills` saja | buat junction bila belum ada |

Claude saja yang butuh junction. `.claude/skills/` di-gitignore, jadi worktree baru tidak mewarisinya:

```powershell
$repo = (git rev-parse --show-toplevel)
New-Item -ItemType Directory -Force "$repo\.claude\skills" | Out-Null
cmd /c mklink /J "$repo\.claude\skills\kerjakandgnworktree" "$repo\.agents\skills\kerjakandgnworktree"
```

Bila junction sudah ada, `mklink` menolak — abaikan. Junction tidak butuh admin. Mention skill
(`[$slug](path)`) tetap membawa path `SKILL.md`, jadi mesin yang belum menemukannya pun bisa
membaca skill lewat link di pesan.

Tentukan mode dari prompt pengguna: **baru**, **lanjut**, **daftar**, atau **hapus**. Bila tidak jelas, tanya satu kali.

## 1. Baru

1. Turunkan `<slug>` (kebab-case, singkat) dari prompt. Bila sudah ada di `INDEKS.md`, pakai mode **lanjut**.
2. Buat worktree dari repo utama:
   ```powershell
   $root = Join-Path $env:USERPROFILE "Documents\Claude\Fungu-worktrees"
   New-Item -ItemType Directory -Force "$root\_prompt" | Out-Null
   git worktree add -b "fitur/<slug>" "$root\<slug>" main
   ```
   Di Git Bash sama saja: `root="$HOME/Documents/Claude/Fungu-worktrees"; mkdir -p "$root/_prompt"; git worktree add -b "fitur/<slug>" "$root/<slug>" main`.
   Sesudah worktree jadi, ulangi langkah 0 untuk workspace baru (junction `.claude/skills`).
3. Tulis `_prompt\<slug>.md` sebelum bekerja: tanggal, branch, `## Prompt asli` (salin persis, tanpa kredensial/data pelanggan), `## Log`. Tambah baris `berjalan` ke `INDEKS.md`.
4. Kerjakan semuanya dari dalam `$root\<slug>` (`pnpm install` bila perlu). Ikuti [AGENTS.md](../../../AGENTS.md); uji jendela nyata lewat `pnpm dev:desktop:queue`, lalu **wajib** `pnpm dev:desktop:stop` begitu uji selesai supaya antrean agen lain tidak macet (`pnpm dev:desktop:status` untuk melihat pemegang lock).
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
