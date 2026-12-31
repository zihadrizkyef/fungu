# Fungu Motion

Proyek [Remotion](https://remotion.dev) untuk video demo marketing Fungu.
Berdiri sendiri: bukan anggota workspace pnpm repo ini.

```bash
npm install
npm run studio           # pratinjau
npm run readme           # video README dua bahasa → docs/fungu/media/
npm run render           # out/fungu-demo.mp4 (1920×1080)
npm run render:vertical  # out/fungu-demo-vertikal.mp4 (1080×1920)
npm run render:logo      # out/fungu-logo.mp4
```

Isi scene, alasan visual, dan batasan dijelaskan di
[`docs/fungu/motion-marketing.md`](../../docs/fungu/motion-marketing.md).

Struktur:

```text
src/
  Root.tsx            komposisi + still
  showcase/           video README (gaya aplikasi saat ini)
  FunguDemo.tsx       video lama: urutan scene, transisi, durasi
  theme.ts            token warna/tipe dari DESIGN.md dan docs/fungu/tema-warna.md
  layout.ts           geometri landscape vs vertikal
  components/         mark, backdrop, Stage kamera, node + pita cahaya, chat UI
  scenes/             logo, peta (fokus/bekerja/nanti/selesai/draf), claude, outro
public/fonts/         Fredoka + Sora + Inter (OFL), dibundel lokal
```
