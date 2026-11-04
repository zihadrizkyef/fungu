# design/: mockup

```
design/
├── acuan/   mockup yang DIPAKAI sebagai acuan implementasi
└── arsip/   mockup lama, hanya referensi
```

| File | Status | Isi |
|---|---|---|
| `acuan/Fungu Node Tree.html` | ✅ Acuan utama | Kanvas node tree ala Obsidian, panel chat, filter, animasi halus, mode gelap/terang |
| `acuan/Fungu Chat Menumpuk.html` | ✅ Acuan (K-16) | Kanvas saat chat ribuan: beres disembunyikan, arsip otomatis, batas chat per grup, cari cepat Ctrl K |
| `acuan/Fungu Kelola Node.html` | 🟡 Usulan (T-023), menunggu persetujuan user | Tambah chat/grup, ganti nama inline, menu ⋯ / klik kanan, pindahkan ke…, arsipkan + urungkan, hapus selamanya dengan konfirmasi |
| `arsip/Fungu Node View.html` | 🗄️ Arsip | Versi node sebelumnya (kanvas kotak bersarang + panel kiri) |
| `arsip/Fungu Friendly Options.html` | 🗄️ Arsip | 5 opsi gaya ramah: papan, agenda, obrolan, meja, linimasa |
| `arsip/Fungu Main Screen.html` | 🗄️ Arsip | Mockup pertama, gaya teknis 3 kolom |

Struktur data tidak ada di sini lagi. Tempatnya sekarang di `app/src/main/db/schema.sql`.

**Aturan:**
- Kalau mengubah UI, perbarui mockup di `acuan/` (atau buat file baru di sana), tunjukkan ke user, baru tulis kode.
- Mockup yang sudah tidak dipakai dipindah ke `arsip/`, jangan dihapus.
