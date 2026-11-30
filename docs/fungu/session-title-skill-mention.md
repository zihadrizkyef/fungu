# Judul sesi dari skill mention

## Masalah

Composer menulis skill mention sebagai Markdown link, misalnya
`[$mulai-sesi](C:\Users\zihad\Documents\Claude\SipilOne\.agents\skills\mulai-sesi\SKILL.md)`.
Saat skill dipanggil sebagai isi pertama sebuah sesi, teks mentah ini dipakai dua kali:

- `titleFromInput` menulis judul `first_input` apa adanya (dipotong 60 karakter), sehingga
  sidebar/header menampilkan `[$mulai-sesi](C:\Users\...)`.
- `normalizeTitleInput` mengirim teks yang sama ke sidecar judul; model sering menyalinnya
  kembali, jadi judul `generated` juga berisi path.

## Aturan

- Judul sesi tidak boleh memuat sintaks mention (`[label](path)`); yang dipakai hanya labelnya.
- Label skill (`$slug`) ditampilkan sebagai nama yang bisa dibaca dengan aturan yang sama
  seperti bubble chat: pecah `-`/`_`, huruf awal tiap kata kapital (`mulai-sesi` → `Mulai Sesi`).
  Label yang sudah berupa frasa berspasi dibiarkan apa adanya.
- Label subagent (`@name`) dan sesi (`#name`) hanya kehilangan sigil-nya.
- Mention file/direktori memakai label file, bukan path lengkap.
- Teks biasa tanpa mention tidak berubah.

## Cakupan

Berlaku untuk judul `first_input` dan seed pembuatan judul (`generated`, fallback goal summary),
termasuk judul chat Claude yang dibuat lewat `claude -p` ([session-title-ai.md](session-title-ai.md)).
Aturannya hanya ada satu: `readableTitleText` di `packages/shared/src/session-title-text.ts`
(dipakai core dan bootstrap).
Judul yang sudah tersimpan sebelum perbaikan ini tidak dimigrasi; ubah manual bila perlu.
