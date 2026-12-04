# MCP plugin tidak tertutup konektor claude.ai

> Fitur Fungu, bagian dari [Langganan Claude](claude-subscription.md).

## Masalah

Di `claude -p` (mode yang dipakai Fungu), konektor claude.ai yang **belum login** (`needs-auth`) menutupi server MCP plugin/user yang menunjuk URL sama. Contoh: konektor "claude.ai Sera-App" menutupi plugin `sera-scrum:sera-app` yang sudah login, sehingga tool Sera-App tidak ada di chat Fungu, padahal di Claude CLI interaktif ada. Terbukti 2026-12-03 (Claude CLI 2.1.335): tanpa blokir `mcp_status` hanya menampilkan `claude.ai Sera-App: needs-auth`; dengan blokir, `plugin:sera-scrum:sera-app` tersambung dan tool `whoami` berhasil dipanggil.

## Aturan

- Sebelum membuat proses chat Claude, runtime menjalankan proses `claude -p` singkat dan mengirim `control_request mcp_status` (`claudeMcpConnectors.ts`).
- Daftar konektor claude.ai dimuat CLI secara asinkron, ±0,3–1 detik setelah start. Balasan `mcp_status` pertama sering belum memuat konektor claude.ai sama sekali; saat daftar itu masuk, plugin ber-URL sama langsung hilang. Karena itu probe mengulang `mcp_status` tiap 300 ms sampai ada entri konektor claude.ai, lalu baru menentukan yang diblokir. Bila dalam 5 detik sejak balasan pertama tidak ada entri claude.ai (mis. akun tanpa konektor claude.ai), probe selesai tanpa blokir.
- Semua konektor claude.ai (`scope: "claudeai"` atau `config.type: "claudeai-proxy"`) berstatus `needs-auth` diblokir lewat `--settings '{"deniedMcpServers":[{"serverName":"…"}]}'`. Konektor ini memang tidak bisa dipakai di `-p` (login-nya di claude.ai), jadi tidak ada fungsi yang hilang.
- Konektor claude.ai yang sudah login tidak disentuh. Server non-claude.ai tidak pernah diblokir.
- Hasil probe di-cache 5 menit per folder kerja. Probe gagal/timeout 15 detik = tidak ada yang diblokir; chat tetap jalan.
- Fungu tidak membaca berkas login/token; hanya status dari CLI.

## Uji

- `pnpm --dir apps/zcode-cli/packages/bootstrap exec vitest run tests/claude-cli-mcp-connectors.test.ts`
- Bukti race 2026-12-04: dari 6 probe sekali-tanya, 3 kali `claude.ai Sera-App` belum ada di balasan sehingga tidak diblokir dan tool Sera-App hilang di chat.
- Manual: chat Claude di Fungu → minta panggil tool `whoami` Sera-App → nama user muncul.
