# chat-panel-escape

Esc di panel chat mengambang kanvas: tekan = stop, tahan = tutup panel. Aturan lengkap:
`docs/fungu/esc-panel-chat.md`.

Invarian:

- Kanvas memakai hook yang sama untuk tahan Esc = keluar cabang, hanya saat panel chat tersembunyi,
  jadi keduanya tidak pernah aktif bersamaan.
- `useChatPanelEscapeKeys` di Shell satu-satunya pemilik keputusan tekan/tahan. Pane hanya
  mendaftarkan target stop dan tidak memasang listener Esc sendiri selama controller tersedia.
- Satu tekanan menghasilkan paling banyak satu aksi: tutup atau stop.
- Stop hanya dikirim ke sesi yang menjadi target saat Esc mulai ditekan.
