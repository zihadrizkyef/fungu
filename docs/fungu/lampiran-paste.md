# Lampiran hasil Ctrl+V tidak lagi macet di 0%

> Perbaikan ini menyentuh kode upstream (`useComposerAttachments`, platform IPC desktop), bukan
> fitur Fungu baru. Dicatat di sini supaya alasan perubahannya tidak hilang saat sinkron upstream.

## Gejala

Menempel (Ctrl+V) gambar ke composer, terutama pada chat baru dengan opsi **worktree** aktif,
kadang menampilkan cincin progres **0%** yang tidak bergerak lama sekali. Selama itu tombol
kirim ikut mati.

## Penyebab

1. Cincin persen di composer menggambar `uploadProgress` untuk **semua** status selain
   `ready`/`failed`. Status `waitingSession` (menunggu sesi) dan `queued` sama-sama tampil
   sebagai "0%", padahal belum ada satu byte pun yang dikirim.
2. Upload attachment memakai transaksi `attachmentBeginV4`/`attachmentChunkV4`/`attachmentCommitV4`
   yang **wajib** membawa `sessionId`. Gambar hasil tempel dari clipboard adalah `File` tanpa
   path lokal, jadi satu-satunya jalur yang tersedia adalah upload tersebut.
3. Chat baru dengan worktree **tidak** memakai sesi draft pemanasan: sesi dibuat Host baru
   saat pesan pertama dikirim (`SessionPane` → `useDraftSessionPrewarm` dengan
   `enabled: ... && !draftWorktreeEnabled`). Artinya sebelum kirim tidak ada `sessionId`
   untuk upload.
4. Composer menahan kirim selama ada attachment yang belum `ready`
   (`hasUnreadyAttachments` → `canSend=false`, `prepareForSend()` mengembalikan `null`).

Kombinasi 2–4 membuat gambar tempel tanpa path **tidak pernah bisa siap dan tidak bisa
dikirim**: satu-satunya jalan membuat sesi adalah mengirim, dan mengirim butuh attachment
yang sudah siap. Itulah "macet 0% lama sekali" — bukan transfer lambat, melainkan menunggu
sesi yang tidak akan datang sampai pesan dikirim.

Pada chat yang sudah punya sesi, upload selesai dalam hitungan milidetik (log host:
`attachmentBeginV4`/`ChunkV4`/`CommitV4` < 10 ms), jadi gejalanya hanya muncul pada kondisi
tanpa sesi di atas.

## Perbaikan

Saat target masih lokal dan composer belum punya `sessionId`, gambar hasil tempel yang belum
punya path langsung "dijadikan file": renderer mengirim byte-nya ke main
(`createTempPasteAttachment`, pola yang sama dengan `createTempTextAttachment`), main menulis
ke `~/.zcode/tmp/paste-attachments/<tanggal>/`, lalu item ditandai `ready` sebagai referensi
path zero-copy.

- Item jadi `ready` seketika → tidak ada cincin 0%, tombol kirim aktif.
- Referensi path diteruskan apa adanya lewat `firstInput.attachments`, jalur yang sama dengan
  lampiran hasil picker/drag, jadi Host tidak perlu upload ulang setelah sesi worktree dibuat.
- Kalau penulisan file gagal atau platform tidak punya API ini (Web/phone), perilaku lama
  tetap berlaku: item kembali menunggu sesi dan di-upload setelah sesi ada.
- Target remote tidak ikut diubah; remote tetap memakai staging sesi.

## Batasan

- Hanya untuk gambar (`image/*`), sesuai isi clipboard yang relevan.
- API baru hanya diimplementasikan Desktop. Web/phone tidak terdampak.
- File sementara tidak dibersihkan otomatis oleh perbaikan ini; lokasinya sama dengan
  lampiran teks tempel yang sudah ada.
