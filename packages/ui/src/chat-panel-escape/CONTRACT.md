# chat-panel-escape

Esc di panel chat mengambang kanvas: tekan = tutup panel, tahan = stop. Aturan lengkap:
`docs/fungu/esc-panel-chat.md`.

Invarian:

- `useChatPanelEscapeKeys` di Shell satu-satunya pemilik keputusan tekan/tahan. Pane hanya
  mendaftarkan target stop dan tidak memasang listener Esc sendiri selama controller tersedia.
- Satu tekanan menghasilkan paling banyak satu aksi: tutup atau stop.
- Stop hanya dikirim ke sesi yang menjadi target saat Esc mulai ditekan.
