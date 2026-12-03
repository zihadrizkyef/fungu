# Judul sesi dari AI (chat Claude)

## Masalah

Saat chat Fungu dijalankan lewat Claude CLI (langganan Claude), tidak ada yang membuat judul
semi-otomatis. Runtime zcode-cli punya sidecar judul (`title-generation-sidecar.ts`), tetapi
sidecar itu hanya berjalan di jalur `runtime.executeTurn`; giliran berprovider `claude-cli`
dilewati ke proses `claude` anak (`input-facade` → `claudeChat.admit`). Akibatnya judul tetap
`first_input` — potongan query user (maks 60 karakter) yang dipotong di tengah kalimat,
misalnya `buatkan fitur makan online di room berdagang saat user se...`.

## Aturan

- Judul dibuat oleh AI, bukan potongan prompt: satu panggilan kecil ke binary `claude` resmi
  milik user (`claude -p`), dengan model `haiku`, tanpa alat, tanpa menyimpan sesi
  (`--no-session-persistence`), batas 45 detik. Binary tidak dibundel dan tidak dimodifikasi
  (aturan yang sama dengan [claude-subscription.md](claude-subscription.md)).
- Pemicu: setelah giliran **pertama** sebuah sesi Claude diterima (`startTurn`), bukan setelah
  giliran selesai — supaya judul muncul saat jawaban masih berjalan. Materi judul = teks
  pesan user (sebelum ekspansi slash command / blok susulan konteks), dengan sintaks mention
  dibaca sebagai label (`readableTitleText`, lihat
  [session-title-skill-mention.md](session-title-skill-mention.md)).
- Hanya untuk sesi root interaktif yang judulnya masih `default`/`first_input`. Judul
  `custom` (user menimpa manual) dan `generated` tidak pernah ditimpa: penulisan memakai CAS
  `expectedTitleSources` yang sama dengan sidecar core.
- Panjang isi yang dicoba minimal 10 karakter; input lebih pendek sudah terbaca sebagai judul
  (sama dengan aturan sidecar core), jadi tidak dibakar satu panggilan model.
- Hasil ditulis lewat `runtime.setGeneratedSessionTitle` (core): store berubah
  `titleSource: "generated"` dan event `SessionTitleUpdated` dipancarkan, sehingga sidebar,
  header, dan session list ikut berganti lewat proyeksi yang sudah ada. Tidak ada tabel atau
  kolom baru.
- Gagal (CLI tidak ada, keluar bukan 0, JSON tidak terbaca, judul kosong, batas waktu) =
  judul `first_input` dipertahankan. Percakapan tidak pernah gagal karena judul.
- Dimatikan bila `runtimeConfig.titleGeneration.enabled === false` (jalur yang sama dengan
  sidecar core, mis. automation). Jalur provider ZCode tidak berubah: sidecar core tetap
  yang membuat judul.

## Alur

```
composer ──sendText──> v4 startPromptTurn
                         │ (provider claude-cli)
                         ▼
                   input-facade ──> ClaudeChatController.startTurn
                         │                 ├─ admitPrompt (turn pertama, judul first_input)
                         │                 └─ (async) generateTitle
                         │                        │ spawn: claude -p --model haiku ...
                         │                        ▼
                         │                 runtime.setGeneratedSessionTitle
                         │                        │ CAS titleSource default|first_input
                         │                        ▼
                         │                 SessionTitleUpdated(source=generated)
                         ▼                        │
                   proyeksi v4 / sessions-index ──┘
```

## Pemilik state

| State                         | Pemilik                                                |
| ----------------------------- | ------------------------------------------------------ |
| Teks judul + `titleSource`    | session store (satu jalur tulis: core runtime)          |
| Kapan judul dicoba            | `ClaudeChatController` (sekali per sesi per proses)     |
| Proses `claude` untuk judul   | `claude-cli-runtime/claudeChatTitle.ts` (sekali pakai)  |
| Tampilan judul                | proyeksi v4 yang sudah ada (tidak ada jalur tulis baru) |

## Cakupan

- Berlaku untuk chat Claude di desktop (jalur `claude-cli`). Chat berprovider ZCode tetap
  memakai sidecar core.
- **opencode (fase D2):** tidak ada panggilan model kedua. Judul datang dari opencode sendiri
  lewat `session_info_update` (`title` string tidak kosong). Cabang itu meneruskan judul
  pertama ke `persistGeneratedTitle` **sekali per sesi Fungu** (flag di controller, bertahan
  walau proses dibunuh oleh penutup idle; update berikutnya diabaikan). Replay `session/load`
  tidak pernah diteruskan. Penulisan memakai jalur core yang sama (CAS, `titleSource: generated`).
  Bila opencode tidak mengirim judul, judul `first_input` tetap. Lihat
  [opencode-subscription.md §3](opencode-subscription.md#3-pemetaan-event-acp-ke-event-fungu).
  Belum diverifikasi terhadap opencode v2.4.3 nyata: tes memakai peer ACP tiruan.
- Judul yang sudah tersimpan tidak dimigrasi; chat lama berganti judul saat pesan berikutnya
  dikirim (selama judulnya masih `first_input`).
