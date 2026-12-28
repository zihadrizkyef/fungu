# Gambar langsung di chat

## Masalah

Chat Fungu sudah merender markdown `![alt](path lokal)` sebagai gambar (thumbnail, klik untuk
memperbesar), tetapi model tidak diberi tahu. Saat diminta menampilkan gambar (mis. QR untuk
dipindai), model membuka photo viewer Windows.

## Aturan

- Model diberi tahu lewat satu teks bersama, `CHAT_IMAGE_HINT` (`@zcode/shared/chat-image-hint`).
  Tidak ada tool baru dan tidak ada perubahan UI.
- Gambar yang belum berupa file disimpan dulu ke file; `data:` URI tidak dirender.
- Format PNG/JPG/GIF/WebP, maksimal 4 MB (batas `readMediaPreview`), path absolut dengan garis
  miring `/`, dan `<...>` bila mengandung spasi.

## Saluran per jalur

| Jalur | Cara |
| --- | --- |
| ZCode, termasuk Claude Agent | blok "ZCode Desktop Context" (bagian Files & URLs) |
| Claude CLI | `--append-system-prompt` |
| Mesin ACP (opencode, Qwen CLI) | ACP tidak punya saluran system prompt: teks disisipkan di depan **prompt pertama tiap proses** di `acp-engine/`. Prompt berawalan `/` dilewati (command harus tetap di awal) dan petunjuk menunggu prompt berikutnya. Transkrip Fungu tidak berubah. |

## Penerimaan

1. Minta "tampilkan QR/gambar X di chat": jawaban berisi markdown gambar dan gambarnya tampil di
   chat, tanpa membuka aplikasi lain.
2. Bubble pesan pengguna tidak memuat teks petunjuk.
