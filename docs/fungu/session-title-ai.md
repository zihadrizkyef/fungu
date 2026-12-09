# Judul sesi dari mesin luar (chat Claude CLI dan opencode)

## Masalah

Saat chat Fungu dijalankan lewat mesin luar, runtime core tidak membuat judul: giliran
berprovider `claude-cli`/`opencode` dilewati ke proses mesin (input-facade), sedangkan sidecar
judul core hanya berjalan di jalur `runtime.executeTurn`. Dua mesin itu sudah punya judul sesi
sendiri:

- Claude CLI menyimpan nama sesi di transkrip (`custom-title` untuk rename user, `ai-title`
  untuk judul buatan AI) dan menampilkannya di prompt box, `/resume` picker, dan judul terminal.
- opencode menyimpan `title` sesi dan mengirim perubahannya lewat `session_info_update` (ACP).

Fungu dulu tidak memakai judul mesin untuk Claude: judul dibuat sidecar `claude -p --model
haiku` (prompt sendiri), sehingga judul di Fungu dan judul sesi di Claude CLI bisa berbeda.
Untuk opencode, judul mesin sudah diteruskan, tetapi judul placeholder opencode (`New session -
<ISO>`) belum disaring.

## Aturan

- Judul chat Fungu diambil dari judul sesi mesin itu sendiri, bukan judul buatan Fungu.
- **Claude CLI:** Fungu meminta judul ke proses chat yang sedang berjalan lewat control request
  `{"subtype":"generate_session_title","description":<pesan user pertama>,"persist":true}`.
  CLI memakai generator judulnya sendiri (model kecil internal, bahasa mengikuti pesan) dan
  menjawab `{title}` di `control_response`; dengan `persist: true` CLI juga menulis
  `{"type":"ai-title","aiTitle":...}` ke transkrip sesi Claude. Jadi judul di Fungu dan judul
  yang ditampilkan Claude CLI adalah teks yang sama. Tidak ada proses `claude` kedua dan tidak
  ada prompt judul buatan Fungu. Binary tidak dibundel dan tidak dimodifikasi (aturan yang
  sama dengan [claude-subscription.md](claude-subscription.md)).
- **opencode:** judul datang dari `session_info_update` (tidak ada panggilan model kedua).
  Judul placeholder `New session - <ISO>` diabaikan; judul pertama yang bukan placeholder
  diteruskan sekali per sesi Fungu.
- Pemicu Claude: saat giliran **pertama** diterima (`startTurn`), bukan setelah selesai —
  supaya judul berganti saat jawaban masih mengalir. Control request boleh dikirim selagi
  giliran berjalan (diuji pada CLI 2.1.335).
- Hanya untuk sesi root interaktif yang judulnya masih `default`/`first_input`. Judul `custom`
  (user menimpa manual) dan `generated` tidak pernah ditimpa: penulisan memakai CAS
  `expectedTitleSources` yang sama dengan sidecar core.
- Materi judul Claude = teks pesan user (sebelum ekspansi slash command), dengan sintaks
  mention dibaca sebagai label (`readableTitleText`, lihat
  [session-title-skill-mention.md](session-title-skill-mention.md)). Panjang isi yang dicoba
  minimal 10 karakter; input lebih pendek sudah terbaca sebagai judul.
- Hasil ditulis lewat `runtime.setGeneratedSessionTitle` (core): store berubah
  `titleSource: "generated"` dan event `SessionTitleUpdated` dipancarkan, sehingga sidebar,
  header, dan session list ikut berganti lewat proyeksi yang sudah ada. Tidak ada tabel atau
  kolom baru.
- Gagal (proses mati, CLI lama tanpa control request ini, JSON tidak terbaca, judul kosong,
  batas waktu 45 detik) = judul `first_input` dipertahankan. Percakapan tidak pernah gagal
  karena judul.
- Dimatikan bila `runtimeConfig.titleGeneration.enabled === false` (jalur yang sama dengan
  sidecar core, mis. automation). Tanpa `persistGeneratedTitle`, mesin tidak pernah mencoba
  judul. Jalur provider ZCode tidak berubah: sidecar core tetap yang membuat judul.

## Alur

```
composer ──sendText──> v4 startPromptTurn
                         │ (provider claude-cli)
                         ▼
                   input-facade ──> ClaudeChatController.startTurn
                         │                 ├─ admitPrompt (turn pertama, judul first_input)
                         │                 └─ (async) generateSessionTitle
                         │                        │ control_request ke proses chat yang hidup
                         │                        ▼
                         │                 control_response {title}
                         │                 (+ CLI menulis ai-title ke transkrip sesinya)
                         │                        │
                         │                 runtime.setGeneratedSessionTitle
                         │                        │ CAS titleSource default|first_input
                         ▼                        ▼
                   proyeksi v4 / sessions-index <── SessionTitleUpdated(source=generated)
```

opencode:

```
opencode acp ──session_info_update{title}──> controller.onSessionTitle
                                                │ saring "New session - ..."
                                                │ sekali per sesi Fungu
                                                ▼
                                        persistGeneratedTitle (core, CAS sama)
```

## Pemilik state

| State                          | Pemilik                                                             |
| ------------------------------ | ------------------------------------------------------------------- |
| Teks judul + `titleSource`     | session store (satu jalur tulis: core runtime)                       |
| Judul sesi Claude (`ai-title`) | CLI `claude` (ditulis saat `generate_session_title` dengan persist)  |
| Kapan judul Claude dicoba      | `ClaudeChatController` (sekali per sesi per proses)                  |
| Permintaan judul ke CLI        | `claudeChatSession.generateSessionTitle` (control request)           |
| Judul opencode                 | opencode (dikirim via `session_info_update`), diteruskan controller  |
| Tampilan judul                 | proyeksi v4 yang sudah ada (tidak ada jalur tulis baru)              |

## Cakupan

- Berlaku untuk chat Claude dan opencode di desktop. Chat berprovider ZCode tetap memakai
  sidecar core (`title-generation-sidecar.ts`).
- opencode: replay `session/load` tidak pernah diteruskan; flag "sudah diteruskan" hidup di
  controller supaya tetap berlaku setelah penutup idle membuat proses baru. Bila opencode tidak
  mengirim judul, judul `first_input` tetap. Lihat
  [opencode-subscription.md §3](opencode-subscription.md#3-pemetaan-event-acp-ke-event-fungu).
- Judul yang sudah tersimpan tidak dimigrasi; chat lama berganti judul saat pesan berikutnya
  dikirim (selama judulnya masih `first_input`).
- Diverifikasi 2026-12-09 terhadap Claude CLI 2.1.335 (`generate_session_title` menjawab judul
  dan menulis `ai-title`) dan opencode v2.4.3 (probe ACP `deepseek-v4.1-flash`: judul asli
  datang lewat `session_info_update`, placeholder `New session - ...` tidak dikirim).
