# Motion marketing Fungu (Remotion)

Aset video demo untuk keperluan marketing Fungu. Bukan fitur produk: tidak ada
perubahan perilaku aplikasi, protokol, atau skema data.

## Hasil

| Berkas | Ukuran | Durasi | Pakai untuk |
| --- | --- | --- | --- |
| `design/motion-fungu/out/fungu-demo.mp4` | 1920×1080, 30 fps | 29,1 dtk | YouTube, situs, presentasi |
| `design/motion-fungu/out/fungu-demo-vertikal.mp4` | 1080×1920, 30 fps | 29,1 dtk | Reels, Shorts, TikTok |
| `design/motion-fungu/out/fungu-logo.mp4` | 1920×1080, 30 fps | 3,6 dtk | Sting pembuka/penutup |

Still per scene untuk thumbnail atau review ada di
`design/motion-fungu/out/stills/` (tujuh berkas: lima landscape, dua vertikal).

## Alur

| Mulai | Scene | Isi | Copy |
| --- | --- | --- | --- |
| 0:00,0 | Logo | Jamur digambar bertahap (topi, batang, garis node, node), wordmark naik dari balik garis | "Ruang kerja AI dengan peta proyek." |
| 0:03,6 | Kanvas | Node akar → proyek → chat muncul berurutan, garis relasi menggambar, panel chat masuk dari kanan dan kamera menyusut | "Semua proyek, satu peta." |
| 0:11,1 | Langganan Claude | Riwayat chat yang sama, pemilih model dibuka lalu memilih model dari langganan, prompt diketik, kirim, dialog izin, tool berjalan, diff dan test | "Bawa langganan Claude-mu." |
| 0:18,6 | Selesai | Klik kanan node chat → "Selesaikan chat"; node memudar dengan tanda centang, garis ke induk hilang, hitungan proyek turun 3 → 2 | "Tandai selesai. Lihat sisanya." |
| 0:23,7 | Penutup | Wordmark besar, tiga pilar sebagai catatan margin | "ZCode + Project Management + Langganan Claude." |

Transisi memakai fade ke latar ambient yang sama, bukan tumpang tindih dua scene,
supaya tidak terjadi double exposure.

## Bahasa visual

- Palet dan token dari [tema-warna.md](tema-warna.md): gelap hangat `#100d0a`/`#191510`,
  amber `#e59a2e`, krem `#faf7f2`.
- Warna node mengikuti [kanvas.md](kanvas.md): akar ungu `#8a6fc9`, proyek zaitun
  `#8f9d48`, chat amber `#b4772f`, lebar border 2 px, radius 7 px.
- Bentuk antarmuka yang ditampilkan adalah tiruan setia jendela Fungu: title bar
  40 px, HUD kanvas, kartu chat mengambang, composer, dialog izin tool, dan baris
  tool call. Tidak ada permukaan atau fitur yang tidak ada di aplikasi.
- Tipografi: Sora untuk kepala, Inter untuk teks antarmuka. Berkas WOFF2 (lisensi
  OFL) dibundel di `public/fonts/` supaya render deterministik tanpa jaringan.
- Tidak memakai gradien biru/ungu, glassmorphism, kartu fitur berikon, atau angka
  statistik karangan. Klaim di copy hanya yang tertulis di dokumen fitur.

## Menjalankan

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
`src/FunguDemo.tsx`.

## Batasan

- Video vertikal memakai tata letak bertumpuk (copy di atas, jendela di bawah).
  Kartu chat di sana lebih sempit dari lebar jendela karena itu lebar bawaan
  panel Fungu; teks di dalam kanvas kecil bila diputar di layar ponsel.
- Tidak ada trek audio. Menambahkan musik berarti menambah berkas dan `Audio`
  di komposisi, lalu mengatur ulang tempo.
- `node_modules/` dan `out/` tidak di-commit; hasil render dibuat ulang dengan
  perintah di atas.
