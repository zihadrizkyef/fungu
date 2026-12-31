# Logo Fungu di draft kosong

Status: digantikan [composer-jamur.md](composer-jamur.md) pada 2026-12-31. Garis jamur di belakang
sapaan sudah tidak ada; isi di bawah hanya riwayat.

## Tujuan

- Area draft/kosong chat (sapaan waktu + kotak input composer) tidak lagi menampilkan watermark "Z" milik ZCode. Latar sapaan memakai logo Fungu: jamur dari `design/ikon/fungu-ikon.svg`.
- Perubahan hanya pada watermark latar. Sapaan, ukuran font adaptif, dan tata letak composer tidak berubah.

## Perilaku

- Watermark digambar sebagai garis (line art) topi, batang, dan node tree jamur, tanpa kotak latar ikon.
- Warna memakai `currentColor` dari kontainer (`text-foreground-subtlest`), sehingga otomatis mengikuti tema terang dan gelap. Tidak ada aset gelap terpisah lagi.
- Mask gradasi ke bawah tetap dipakai agar logo memudar halus di belakang teks.

## Implementasi

- `packages/ui/src/v4/ConversationDraftEmptyState.tsx`: `ZCodeEmptyStateLogo` diganti `FunguEmptyStateLogo` (SVG inline, `viewBox` mengikuti bounding box jamur), impor `@/assets/Z.svg` dihapus.
- `packages/ui/src/assets/Z.svg` dibiarkan (milik upstream, tidak lagi diimpor). Menghapusnya bukan bagian perubahan ini agar diff upstream tetap kecil.

## Skenario uji

1. Buka chat baru (draft) di tema terang: latar sapaan menampilkan garis jamur Fungu, bukan huruf Z.
2. Ulangi di tema gelap: bentuk sama, warna mengikuti tema.
3. Sapaan panjang/lebar jendela sempit: ukuran font tetap menyesuaikan dan logo tidak menutupi teks.
4. Panel chat mengambang/mobile remote: watermark tetap proporsional.
