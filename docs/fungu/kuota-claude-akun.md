# Kuota Claude level akun (getter `/usage`, tanpa sesi)

> Fitur Fungu. Menggantikan sumber data [kuota-claude.md](kuota-claude.md): kuota langganan adalah fakta **akun**, bukan fakta sesi. Bagian dari [Langganan Claude](claude-subscription.md); gerbangnya memakai capability `quota` dari [mesin-luar-agnostik.md](mesin-luar-agnostik.md).

## Masalah

1. Indikator kuota hanya terisi dari `rate_limit_event` milik CLI sebuah sesi dan baru dikirim di `ModelComplete` akhir giliran. Akibatnya angka baru muncul setelah Claude selesai menjawab.
2. Karena disimpan per sesi, dua sesi menampilkan angka berbeda untuk akun yang sama (sesi lama menampilkan angka lama).
3. Hover popover tidak punya cara mengambil data terbaru.

## Temuan eksperimen (2026-12-04, Claude CLI 2.1.331)

- `claude -p "/usage"` mengembalikan kuota akun **tanpa giliran model**: `num_turns: 0`, `total_cost_usd: 0`, sekitar 3 detik, tanpa token atau HTTP dari kode Fungu. Angkanya sama dengan halaman Settings → Usage di claude.ai.
- Keluaran teks (`--output-format json` hanya membungkus teks yang sama di `result`):
  ```text
  Current session: 33% used · resets Dec 4, 9:20am (Asia/Jakarta)
  Current week (all models): 4% used · resets Dec 10, 11pm (Asia/Jakarta)
  ```
  disusul blok "What's contributing to your usage?" yang **tidak dipakai**.
- `rate_limit_event` baru muncul **sesudah** respons model; tidak ada cara memintanya tanpa memanggil model (probe `haiku` ~US$0,005, ditolak sebagai pendekatan).

## Pemilik state dan arsitektur

Pemilik tunggal: **`IClaudeCliService` di Host lokal** (`packages/services/src/claude-cli/`), service yang sudah menjalankan `--version`, `auth status`, dan daftar model tanpa terikat sesi. Ditambah satu getter:

```ts
interface IClaudeCliService {
  /** Menjalankan `claude -p /usage` sekali jalan. Tidak memakai giliran model dan tidak membaca token. */
  getUsage(options?: { refresh?: boolean }): Promise<ClaudeCliUsage>;
}

interface ClaudeCliUsage {
  /** Hasil parse terakhir yang berhasil; `null` bila belum pernah berhasil. */
  quota: ClaudeQuotaSnapshot | null;   // tipe yang sama dengan usage.claudeQuota
  /** `true` bila percobaan terakhir gagal dan `quota` adalah nilai lama. */
  stale: boolean;
}
```

```text
UI hover / mount / timer
 └─ useClaudeAccountUsage (claude-subscription)        proyeksi baca, tanpa fakta sendiri
     └─ claudeCliService.getUsage({ refresh? })        Host lokal; satu-satunya pemilik
         ├─ cache + updatedAt, throttle 30 dtk, single-flight
         └─ spawn `claude -p /usage` (sekali jalan, cwd = tmpdir, env disanitasi)
             └─ parseClaudeUsageText()  (packages/shared/src/claude-cli/usage.ts, murni)
```

Sesi Claude tetap punya proses sendiri (percakapan). Getter akun bukan proses panjang: tiap query adalah perintah sekali jalan yang gagalnya terisolasi.

### Getter akun yang ada dan TTL-nya

| Getter | Sumber | Cache |
| --- | --- | --- |
| versi, login | `--version`, `auth status` (`getStatus`) | tanpa cache; dipanggil saat Recheck dan cek login |
| model | `initialize` CLI (`getModels`) | per versi binary; `refresh` mengabaikan |
| **kuota (baru)** | `/usage` (`getUsage`) | throttle 30 dtk; jeda gagal 60 dtk; single-flight |

Getter berikutnya ditambahkan di service yang sama dengan pola ini; belum ada yang direncanakan di luar tabel.

## Aturan perilaku

1. **Jalankan**: `claude -p /usage` dengan `sanitizeClaudeChatEnv`, cwd = direktori temp (hindari memuat MCP/proyek), timeout **30 detik** (perintah lain tetap 15 detik; `/usage` terukur sampai ~15 detik saat CLI cold start), `shell: false`, `windowsHide`. Tanpa `--output-format`; teks biasa dibaca.
2. **Single-flight**: panggilan saat satu `/usage` masih berjalan memakai promise yang sama.
3. **Throttle**: bila hasil terakhir berumur < 30 detik, `getUsage` mengembalikan cache. **Jeda gagal**: bila percobaan terakhir gagal kurang dari 60 detik yang lalu (termasuk timeout saat belum pernah berhasil), `getUsage` mengembalikan nilai lama dengan `stale: true` tanpa menjalankan `claude`. `refresh: true` melewati throttle dan jeda gagal; dipakai tombol refresh manual di section kuota (aturan 13), sedangkan hover memakai throttle biasa.
4. **Gagal tidak menghapus**: gagal spawn, timeout, atau parse tidak menemukan baris kuota → `quota` tetap nilai lama, `stale: true`. Belum pernah berhasil → `quota: null`. CLI tidak terpasang atau belum login → `quota: null`, tanpa galat ke UI.
5. **Pemetaan**: `Current session` → `fiveHour`; `Current week (all models)` → `sevenDay`. Baris lain (mis. per-model) diabaikan. Persen di-clamp 0–100. `status` = `"rejected"` bila persen ≥ 100, selain itu `"allowed"`. `updatedAt` = waktu parse.
6. **Waktu reset** (`resets Dec 4, 9:20am (Asia/Jakarta)`): zona IANA diambil dari kurung, tanggal tanpa tahun diambil sebagai kejadian terdekat **di masa depan** (maks ±1 tahun), `9:20am`/`11pm` dibaca sebagai 12 jam. Bentuk tanpa tanggal (`resets 9:20am (Zona)`) berarti hari ini, atau besok bila sudah lewat. Gagal parse waktu → `resetAt: null`; persen tetap tampil.
7. **Parser toleran**: kunci ke label dan `N% used`, tidak ke baris lain; teks dalam bahasa selain Inggris atau format yang tidak dikenal → tidak ada baris cocok → aturan 4. Tidak boleh melempar.
8. **Kapan UI mengambil** (hook `useClaudeAccountUsage`, hanya bila capability `quota` aktif untuk provider yang dipilih **dan** sakelar langganan hidup):
   - saat hook pertama kali aktif (app dibuka / composer tampil) → satu panggilan;
   - saat popover context di-hover/dibuka → panggilan (dibatasi throttle service);
   - tiap 5 menit selama jendela fokus (dijeda saat jendela tersembunyi);
   - tidak bergantung pada ada atau tidaknya sesi, giliran, atau sesi mana yang aktif.
9. **Sumber yang ditampilkan**: nilai dari `getUsage` adalah sumber utama untuk **semua sesi sekaligus**. `usage.claudeQuota` pada snapshot sesi hanya dipakai sebagai cadangan bila `getUsage` belum pernah memberi nilai (CLI lama, parse tidak cocok). Tidak ada penggabungan "terbaru menang" antar dua sumber.
10. **Syarat tampil** berubah dari [kuota-claude.md](kuota-claude.md) aturan 3: section tampil bila provider terpilih punya capability `quota`, sakelar langganan hidup, dan ada nilai dari `getUsage` atau cadangan snapshot, **tanpa** menunggu giliran Claude di sesi itu. Draft sesi baru ikut menampilkannya.
11. **Tidak ada jalur baru ke token**: Fungu tidak membaca `~/.claude`, token, atau akun; tidak ada HTTP dari kode Fungu.
12. **Indikator token konteks** (used/total jendela model, [indikator-konteks-claude.md](indikator-konteks-claude.md)) tetap per sesi karena jendela konteks memang milik sesi; hanya meter kuota yang dipindah ke level akun.
13. **Tombol refresh manual**: header section "Claude subscription" punya tombol ikon refresh (aria-label `chat.claudeQuota.refresh`) yang memanggil `getUsage({ refresh: true })`, sehingga angka bisa dipaksa baru tanpa menunggu hover/5 menit.
    - **Selama request jalan**: ikon berputar (`animate-spin`, `motion-reduce` berhenti) dan tombol `disabled` + `aria-busy`.
    - **Spam klik**: klik saat request masih jalan digabung ke request yang sama (tidak spawn proses kedua); klik dalam 1 detik setelah request selesai diabaikan (cooldown UI). Service tetap single-flight, jadi permintaan bersamaan berbagi satu proses `claude`.
    - Hasil sukses/gagal mengikuti aturan 4: gagal tidak menghapus angka lama; tidak ada toast/galat baru di UI.

## Yang tidak berubah

- `rate_limit_event` → `ModelComplete.claudeQuota` → snapshot v4 tetap ada (cadangan, dan sumber untuk [claude-quota-continue.md](claude-quota-continue.md) yang butuh status `rejected` per sesi).
- Meter dan warna bar (`ClaudeSubscriptionQuota.tsx`) tidak berubah.
- Protokol desktop upstream tidak berubah; tambahan hanya satu method service Host lokal (additive).
- opencode tidak punya capability `quota`; tidak ada perubahan.

## Rencana implementasi

Berurutan; tiap langkah typecheck + lint sebelum lanjut.

1. `packages/shared/src/claude-cli/usage.ts` + ekspor di `index.ts`: `parseClaudeUsageText(text, now)` (murni, tanpa efek samping).
2. `packages/services/src/claude-cli/claudeCliService.ts` + `contract.ts`: `getUsage` (spawn sekali jalan, single-flight, throttle, nilai lama saat gagal). Pasang method di descriptor/channel RPC yang sudah ada dan di proxy klien.
3. `packages/ui/src/claude-subscription/useClaudeAccountUsage.ts`: mount, hover (dipanggil dari trigger popover), timer 5 menit saat fokus; `refreshNow` untuk tombol manual (coalesce + cooldown, aturan 13).
4. `V4ComposerToolbar.tsx` / `contextUsage.tsx`: `claudeQuota` memakai hook; hover memanggil refresh; tombol refresh di `ClaudeSubscriptionQuota.tsx`; cadangan snapshot.
5. Spec: tandai aturan 3 dan 6 [kuota-claude.md](kuota-claude.md) digantikan; tambah baris tabel README.md dan README.en.md.

## Skenario penerimaan

1. Buka app dengan sakelar Claude hidup → popover context menampilkan meter 5 jam dan mingguan **tanpa** mengirim pesan; angka sama dengan Settings → Usage claude.ai.
2. Dua sesi Claude terbuka → kedua popover menampilkan angka yang sama; angka berubah di keduanya bersamaan setelah refresh.
3. Hover popover → angka diperbarui; hover berulang dalam 30 detik tidak memunculkan proses `claude` baru (cek daftar proses).
4. Draft sesi baru (belum ada giliran) → section tampil.
5. `claude` dimatikan/timeout → angka lama tetap tampil, tidak ada galat di UI.
6. Model GLM aktif → section Claude tidak tampil dan tidak ada proses `/usage` yang berjalan.
7. Sakelar langganan mati → tidak ada panggilan `/usage`.
8. Format `/usage` berubah → nilai cadangan dari snapshot sesi dipakai bila ada; tidak ada crash.
9. Klik tombol refresh → ikon berputar dan angka diperbarui dengan `refresh: true`; klik beruntun selama request jalan tidak menambah proses `claude` baru.

## Verifikasi

- Pemeriksaan parser dengan keluaran asli (`claude -p /usage`) dan variasi tanggal/zona; bukan unit test App baru (kebijakan [AGENTS.md](../../AGENTS.md)).
- `pnpm typecheck`, `pnpm lint`, `pnpm architecture:check --changed`.
- Uji jendela nyata lewat `pnpm dev:desktop:queue`, tema terang dan gelap, skenario 1-7.
