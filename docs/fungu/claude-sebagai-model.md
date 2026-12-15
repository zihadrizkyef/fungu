# Claude sebagai model (bukan mesin terpisah)

> Fitur Fungu (rencana, belum dikerjakan; dicatat 2026-12-15). Peta file contoh kode: [referensi-opencode.md](referensi-opencode.md). Acuan konsep: provider `claude-agent` di repo opencode (`packages/core/src/plugin/provider/claude-agent/`, spec `specs/v2/claude-agent-provider.md`, dibaca 2026-12-15).

## Tujuan

Hari ini Claude di Fungu adalah **mesin luar**: [Claude CLI](claude-subscription.md) menjalankan agent-nya sendiri (tool, izin, subagent, riwayat milik `claude`), Fungu hanya tampilan depan. Fitur ini menambah jalur kedua: Claude sebagai **model biasa** di dalam agent ZCode.

Hasilnya:

- Model Claude muncul di pemilih model seperti provider lain dan bisa **ganti model di tengah sesi** (Claude ↔ GLM ↔ lainnya) dengan riwayat yang sama.
- Satu sistem tool, izin, dan subagent: milik runtime ZCode.
- Login tetap **langganan Claude lewat OAuth milik `claude`**; user tidak perlu API key.

## Kenapa mungkin (bukti kode)

- Runtime ZCode membuat model lewat Vercel AI SDK: `apps/zcode-cli/packages/adapters/src/model/model-execution.ts` (sekitar baris 296-370) punya `switch` provider (`openai`, `anthropic`, `openai-compatible`) yang mengembalikan `LanguageModel` dari paket `ai` (v6).
- opencode melakukan hal yang sama: `claude-agent/language-model/` adalah `LanguageModel` buatan sendiri (~1.000 baris) yang membungkus `@anthropic-ai/claude-agent-sdk`, didaftarkan lewat hook `sdk` (`aisdk.ts`).
- ZCode sudah punya tool Agent dengan override model (`core/src/tool/handlers/agent.ts`, `subagentModelOverride`), jadi subagent bisa memakai model Claude tanpa jalur khusus.

## Aturan yang tidak boleh dilanggar

1. **Tanpa API key.** Jalankan `claude` milik user (dicari di `PATH`, override lewat env). Fungu tidak membaca token/berkas login dan tidak membuat alur login sendiri; login tetap `claude auth login --claudeai` seperti di [claude-subscription.md](claude-subscription.md). Langganan, API key, dan akun cloud yang sudah dipakai `claude` tetap jalan, tapi Fungu tidak pernah memintanya.
2. **Tool Claude dimatikan, tool ZCode dipakai.** Claude diberi tool runtime ZCode lewat server MCP in-process. Saat Claude memanggil tool, panggilan **ditahan**, runtime ZCode mengeksekusinya (termasuk dialog izin dan mode Ask/Guarded/Full access), lalu hasilnya dikirim balik ke Claude. Bila tool ZCode tidak bisa diberikan, request **gagal**; tidak pernah jatuh balik ke tool bawaan Claude Code.
3. **Subagent wajib tetap bisa.** Prompt seperti "buat subagent haiku 5.5, cari tahu tentang X" harus menghasilkan subagent lewat tool Agent ZCode dengan model yang diminta (di opencode perilaku ini sudah terbukti jalan, dicek user 2026-12-15). Subagent berjalan sebagai sesi anak ZCode (panel/aktivitas subagent bawaan ZCode), bukan subagent internal Claude Code.
4. **Setting Claude Code tidak diwarisi.** Tidak membaca `~/.claude`, `.claude/`, `CLAUDE.md`, hooks, MCP, skills Claude. Auto compaction dan memori otomatis Claude dimatikan; compaction dan instruksi (AGENTS.md, skills) milik ZCode.
5. **Tanpa cabang per provider di kode bersama.** Ini jalur *provider* (model), bukan jalur mesin luar; jangan menyentuh registry `external-engine/` dan jangan menambah `if (provider === "claude-agent")` di kode bersama. Provider baru masuk lewat satu case di factory model + descriptor.
6. **Jalur `claude-cli` lama tetap ada** berdampingan sampai pengguna memutuskan lain. Tidak ada perubahan perilakunya.
7. Hanya desktop lokal (butuh menjalankan proses `claude`), sama seperti `claude-cli`.

## Yang hilang dibanding jalur mesin luar (harga yang diterima)

Subagent/hooks/skills/memori **milik Claude Code**, tool bawaan Claude Code, dan plan mode Claude Code tidak dipakai. Padanannya memakai fitur ZCode. Untuk pengalaman Claude Code utuh, pakai jalur `claude-cli`.

## Perilaku produk (rencana)

- Pengaturan → Model: entri provider **Claude Agent** dengan titik status (hijau = `claude` ada dan sudah login, kuning = perlu login, merah = tidak ditemukan), sakelar aktif, tombol Login/Periksa ulang, dan daftar model dari SDK dengan kotak centang. Pola sama seperti panel Langganan Claude.
- Pemilih model composer: grup **Claude Agent** terpisah dari grup **Claude** (mesin luar) agar jelas bedanya. Nama final grup diputuskan saat C5.
- Effort: dari `supportedEffortLevels` model, dikirim lewat opsi SDK.
- Kuota 5 jam/mingguan: memakai meter akun yang sudah ada ([kuota-claude-akun.md](kuota-claude-akun.md)); banner kuota habis memakai kode yang sama.

## Hal yang harus diverifikasi (risiko)

| # | Pertanyaan | Cara memastikan |
| --- | --- | --- |
| R1 | Apakah `LanguageModel` buatan opencode cocok dengan spesifikasi `ai` v6 milik ZCode (`specificationVersion`, bentuk stream part)? | Probe C0: buat model kosong, jalankan satu prompt lewat `runModelTextRequest` |
| R2 | Apakah SDK resmi memakai login langganan tanpa `ANTHROPIC_API_KEY`? Env anak harus dibersihkan seperti di `claude-subscription.md` | Probe C0 dengan profil terisolasi |
| R3 | Menahan panggilan tool di tengah stream lalu melanjutkan: apakah cocok dengan loop tool ZCode (`streaming-tool-coordinator`, `providerExecuted` filter)? | Baca `provider-tool-rounds/CONTRACT.md` dan `tool/executor`; prototipe C2 |
| R4 | Daftar tool ZCode berubah di tengah sesi: SDK tidak bisa menukar tool saat jalan (opencode me-restart proses `claude`) | Terima restart; ukur biayanya di C2 |
| R5 | Syarat penamaan SDK ("Claude Agent" boleh, "Claude Code" tidak sebagai nama produk) | Pakai nama "Claude Agent" di UI |
| R6 | Dependensi baru `@anthropic-ai/claude-agent-sdk` di zcode-cli: ukuran bundel, lisensi, dan perlakuan di build desktop/Web | Cek di C1 sebelum menambah dependensi |

## Papan kerja

Status: `todo`. Satu task = satu sesi; baca spec ini dulu, kerjakan satu task, perbarui tabel dan Log. Buntu → `blocked` dengan alasan.

| ID | Task | Status | Bergantung | Risiko |
| --- | --- | --- | --- | --- |
| C0 | Probe: model Claude Agent minimal (satu prompt, tanpa tool) lewat factory model ZCode; jawab R1 dan R2 | todo | - | sedang |
| C1 | Kunci keputusan: dependensi SDK (R6), lokasi kode (`adapters/src/model/claude-agent/`), id provider, aturan nama; perbarui spec | todo | C0 | rendah |
| C2 | `LanguageModel` lengkap: stream teks/thinking/usage, tool ditahan dan dieksekusi runtime ZCode, restart saat daftar tool berubah (R3, R4) | todo | C1 | tinggi |
| C3 | Subagent: tool Agent dengan override model Claude berjalan sebagai sesi anak ZCode; tes skenario "buat subagent haiku, cari tahu X" | todo | C2 | sedang |
| C4 | Layanan status/login/daftar model di Host lokal (pola `claude-cli-service`; login lewat `claude auth login --claudeai`, tanpa baca token) | todo | C1 | sedang |
| C5 | UI: panel Pengaturan → Model, grup di pemilih model, effort, banner login/kuota | todo | C4 | sedang |
| C6 | Ganti model di tengah sesi (Claude Agent ↔ provider lain): riwayat, compaction, dan reasoning metadata tetap valid | todo | C2 | tinggi |
| C7 | Uji penerimaan jendela nyata (`pnpm dev:desktop:queue`): chat, izin, batal, subagent, ganti model, login; tutup dengan `pnpm dev:desktop:stop` | todo | C3, C5, C6 | sedang |

## Log

- 2026-12-15: dicatat dari analisis repo opencode (clone dangkal, hanya dibaca). Belum ada kode. Keputusan pengguna: subagent wajib tetap bisa (aturan 3); login lewat OAuth langganan tanpa API key (aturan 1).
