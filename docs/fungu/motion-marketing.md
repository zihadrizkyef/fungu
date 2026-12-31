# Motion marketing Fungu (Remotion)

Aset video untuk mengenalkan Fungu. Bukan fitur produk: tidak ada perubahan perilaku aplikasi,
protokol, atau skema data.

## Video README (`FunguShowcase`)

Status: 2026-12-31. Video utama Fungu, tampil di [README.md](../../README.md) (Indonesia) dan
[README.en.md](../../README.en.md) (Inggris). Durasi 76 detik, 1920×1080, 30 fps, tanpa suara.

| Berkas | Pakai untuk |
| --- | --- |
| `docs/fungu/media/fungu-id.avif`, `fungu-en.avif` | Tampil dan berputar otomatis di README (1080p, 30 fps) |
| `docs/fungu/media/fungu-id.mp4`, `fungu-en.mp4` | Video biasa yang bisa dijeda, dibuka dengan mengklik gambar README |

GitHub tidak memutar MP4 dari dalam repo di README, jadi yang ditempel adalah AVIF animasi.
WebP 960 px yang dipakai sebelumnya tampak pecah di GitHub (dilaporkan user 2026-12-31): layar
berskala memperbesarnya, dan sumbernya sudah terkompres.

### Aturan: satu titik perhatian

Diminta user 2026-12-31: penonton tidak bisa melihat dua titik bersamaan.

1. Tiap adegan dimulai dengan **teks sendirian**; aplikasi di belakangnya tertutup dan buram.
2. Fitur baru bergerak **setelah teksnya hilang**. Tidak ada teks penjelas selama fitur berjalan.
3. Kamera zoom in ke satu hal yang sedang terjadi, lalu zoom out untuk menunjukkan akibatnya di peta.
4. Saat kamera di panel chat, kanvas meredup. Catatan tempel hanya tampil di adegan peta dan penutup.
5. Teks tampil cukup lama untuk dibaca: lamanya mengikuti jumlah kata (`readUntil`). Tulisan di dalam
   fitur, misalnya kartu pertanyaan, juga ditahan sebelum kursor mengklik.

### Adegan

| Teks | Yang terjadi |
| --- | --- |
| (jamur mendarat, "Fungu") Ruang kerja AI yang rasanya seperti main. | - |
| Semua proyekmu, satu peta. | Node tumbuh satu per satu sambil kamera mundur |
| Klik, tulis, langsung jalan. | Klik `+`, tulis, kirim, jamur bekerja, node draf di peta berubah menjadi chat |
| Banyak kerjaan, jalan bersamaan. | Empat chat mulai berjalan bergiliran |
| Yang butuh kamu, menyala. | Node berpendar, diklik, pertanyaan dijawab, AI lanjut |
| Dapat ide? Tulis saja. | Prompt ditulis tanpa dikirim, node draf putus-putus muncul sendiri |
| Mau fokus? Masuk satu cabang. | Kamera diam. Panah di kelompok diklik, cabang lain hilang satu per satu, baru cabang ini mengisi kanvas |
| Pakai langganan AI yang kamu punya. | Menu model: opencode, Qwen, GLM, Claude |
| Fungu. Gratis untuk Windows. | Peta mengecil, jamur salto |

Tampilan meniru aplikasi ([gaya-racikan.md](gaya-racikan.md), [composer-jamur.md](composer-jamur.md)).
Label tombol tetap Inggris seperti di aplikasi. Menu model disederhanakan menjadi satu baris per
penyedia. Huruf antarmuka Candara berasal dari Windows, jadi render di Windows.

### Render ulang

```bash
cd design/motion-fungu
npm ci
npm run readme     # MP4 + AVIF dua bahasa, langsung ke docs/fungu/media/ (butuh ffmpeg)
```

Teks ada di `src/showcase/copy.ts`, adegan dan durasinya di `src/showcase/Showcase.tsx`.

## Video lama (sebelum gaya Racikan)

Masih bisa dirender, tetapi warna dan bentuknya sudah tidak sama dengan aplikasi.

### Hasil

| Berkas | Ukuran | Durasi | Pakai untuk |
| --- | --- | --- | --- |
| `design/motion-fungu/out/fungu-demo.mp4` | 1920×1080, 30 fps | 36 dtk | YouTube, situs, presentasi |
| `design/motion-fungu/out/fungu-demo-vertikal.mp4` | 1080×1920, 30 fps | 36 dtk | Reels, Shorts, TikTok |
| `design/motion-fungu/out/fungu-logo.mp4` | 1920×1080, 30 fps | 3 dtk | Sting pembuka/penutup |

Still per scene untuk thumbnail atau review ada di
`design/motion-fungu/out/stills/`.

### Alur

Inti film adalah **satu shot peta yang berubah keadaan**, bukan kumpulan scene
fitur terpisah. Peta yang sama dipakai dari awal sampai akhir, jadi penonton
melihat kanvas sebagai sistem kerja.

| Mulai | Bagian | Yang terjadi | Copy |
| --- | --- | --- | --- |
| 0:00,0 | Logo | Jamur digambar bertahap, wordmark naik dari balik garis | "Ruang kerja AI dengan peta proyek." (di layar pembuka) |
| 0:03,0 | Peta | Node proyek dan chat muncul berurutan dengan spring | "Semua proyek. Satu peta." |
| 0:06,6 | Fokus + bekerja | Kursor klik chat → node jadi **kartu amber solid**, panel chat masuk, prompt dikirim, lalu **pita cahaya** mengitari node selama bekerja | "Klik. Fokus. Lalu bekerja." |
| 0:12,4 | Nanti | Klik kanan → **Tandai nanti** → node **redup 0.32 + border dan garis putus-putus**, tetap di peta | "Tunda dulu. Jangan hilang." |
| 0:17,1 | Selesai | Klik kanan → **Selesaikan chat** → node **mengecil lalu hilang**, garis ke induk memudar, hitungan proyek turun 3 → 2, toast "Chat selesai · Urungkan" | "Selesai. Hilang." |
| 0:20,5 | Draf | Node draf **putus-putus** muncul di slot yang kosong → diklik → pindah ke composer terisi → Enter → node lahir sebagai chat berjalan | "Ide sekarang. Jalan nanti." |
| 0:24,0 | Peta akhir | Kamera menarik keluar: satu chat bekerja, satu ditandai nanti, satu sudah hilang, satu chat baru dari draf | "Semua keadaan. Satu peta." |
| 0:30,0 | Langganan Claude | Pemilih model dari akun, prompt dikirim, test berjalan | "Mesinnya? Langgananmu." |
| 0:34,5 | Penutup | Wordmark, tiga pilar, rel status | "Semua proyek, semua keadaan, satu peta." |

### Keadaan node (harus sama dengan aplikasi)

Sumber perilaku: [chat-nanti.md](chat-nanti.md) dan [draft-prompt.md](draft-prompt.md);
sumber visual: `packages/ui/src/project-sidebar/canvas/canvas.css`.

| Keadaan | Tampilan di video | Aturan asli |
| --- | --- | --- |
| Fokus / terpilih | Kartu **solid amber** `#e59a2e`, teks `#241a0b`, pendar amber | `.is-selected` / `.is-active` |
| Bekerja | **Pita cahaya** empat lapis mengitari border, laju tetap 2 detik per putaran, pendar amber | `CanvasRunningSweep` + `.fungu-canvas-sweep` (rect `pathLength=100`, dashoffset 112,5 → 12,5) |
| Nanti | Opacity **0.32**, border **putus-putus**, garis penghubung putus-putus | `.is-later` |
| Draf | Opacity **0.6**, border putus-putus, tanpa ikon/teks tambahan | `.is-draft` |
| Selesai | Node **hilang** dari peta (skala turun + blur + memudar), garis memudar, hitungan proyek turun | "Selesai = keluar dari daftar fokus" |

Yang **tidak** boleh terjadi di demo: node selesai tetap tampil redup, node nanti
hilang, atau draf langsung menjadi chat tanpa lewat composer.

### Bahasa visual

- Palet dan token dari [tema-warna.md](tema-warna.md): gelap hangat `#100d0a`/`#191510`,
  amber `#e59a2e`, krem `#faf7f2`.
- Warna node mengikuti [kanvas.md](kanvas.md): akar ungu `#8a6fc9`, proyek zaitun
  `#8f9d48`, chat amber `#b4772f`, border 2 px, radius 7 px.
- Bentuk antarmuka adalah tiruan jendela Fungu: title bar 40 px, HUD kanvas, kartu
  chat mengambang, composer, menu klik kanan 196 px, toast urungkan.
- Rel status (Fokus · Bekerja · Nanti · Selesai · Draf) di kolom kiri menunjukkan
  keadaan mana yang sedang didemokan dan menumpuk sepanjang film.
- Tipografi: Sora untuk kepala, Inter untuk teks antarmuka. Berkas WOFF2 (OFL)
  dibundel di `public/fonts/` supaya render deterministik tanpa jaringan.
- Tidak memakai gradien biru/ungu, glassmorphism, kartu fitur berikon, atau angka
  statistik karangan.

### Menjalankan

Proyek Remotion ini berdiri sendiri di `design/motion-fungu/` (bukan anggota
workspace pnpm, supaya `pnpm typecheck`/`pnpm lint` repo tidak terpengaruh).

```bash
cd design/motion-fungu
npm install
npm run studio                 # pratinjau + scrub timeline
npm run render                 # FunguDemo → out/fungu-demo.mp4
npm run render:vertical        # FunguDemoVertical
npm run render:logo            # FunguLogo
npm run typecheck              # tsc --noEmit
```

Komposisi dan still terdaftar di `src/Root.tsx`; urutan scene dan durasinya di
`src/FunguDemo.tsx`; timeline aksi dan kamera di `src/scenes/ScenePeta.tsx`.

### Batasan

- Video vertikal memakai kamera diskalakan 0,8 dan kartu chat 356 px supaya kanvas
  tidak tertutup panel. Teks di kanvas jadi kecil bila diputar di layar ponsel.
- Tidak ada trek audio. Menambahkan musik berarti menambah berkas dan `Audio`
  di komposisi, lalu mengatur ulang tempo.
- `node_modules/` dan `out/` tidak di-commit; hasil render dibuat ulang dengan
  perintah di atas.
