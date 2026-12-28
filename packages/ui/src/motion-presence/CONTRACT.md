# ui-motion

Satu tempat untuk durasi, kurva, dan perilaku kurangi-gerak transisi masuk/keluar
(aturan: `docs/fungu/animasi.md`).

Invarian:

- Hanya opacity dan transform; tinggi hanya pada varian `collapse`.
- `prefers-reduced-motion` menjatuhkan semua varian ke fade.
- Mount pertama tidak dianimasikan kecuali diminta lewat `appear`.
- `useComposerDockGlide` adalah satu-satunya pengecualian: lebar composer ikut dianimasikan saat prompt pertama.
