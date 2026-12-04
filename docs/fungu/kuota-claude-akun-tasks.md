# Rencana kerja: kuota Claude level akun

> Papan progres untuk [kuota-claude-akun.md](kuota-claude-akun.md). File ini **satu-satunya sumber status**. Satu task = satu subagen (Haiku 5.5), dikerjakan **berurutan** (file yang disentuh bergantung satu sama lain). Orkestrator tidak mengerjakan kode task sendiri.
>
> Ikuti langkah apa adanya. Bila langkah tidak cocok dengan kode (nama file/fungsi berbeda), **berhenti dan tandai `blocked`** di Log, jangan menebak.

## Aturan untuk agen

1. Baca spec [kuota-claude-akun.md](kuota-claude-akun.md) dan task-mu di bawah. Kerjakan **hanya** task itu; temuan lain tulis di Log.
2. Kerja di worktree `C:\Users\zihad\Documents\Claude\Fungu-worktrees\kuota-claude-probe-akun` (branch `fitur/kuota-claude-probe-akun`). Jangan menyentuh repo utama dan jangan `git push`.
3. Nama di kode tetap milik upstream (`@zcode/*`). Jangan menjalankan `pnpm dev:desktop` atau Fungu Dev (task ini tidak butuh jendela).
4. Tanpa unit test App baru (AGENTS.md). Verifikasi lewat skrip sekali pakai di luar repo (mis. di `$env:TEMP`), jangan di-commit.
5. Komentar baru dalam Bahasa Indonesia. Log lewat `createServiceLogger` / `logger.ts` UI, bukan `console.log`.
6. Sebelum commit: `pnpm typecheck` dan `pnpm lint` dari root worktree. Laporkan hasil sebenarnya; jangan menulis lulus bila gagal. Kegagalan lama yang tidak terkait: catat, jangan perbaiki.
7. Selesai: ubah status di tabel + isi Log (tanggal, commit, penyimpangan, catatan untuk task berikutnya), commit di branch (pesan awali `Fungu:` dan akhiri dengan `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`). Jangan merge ke `main`.
8. Buntu: status `blocked`, alasan di Log, commit, berhenti. Jangan `--no-verify`.

## Ringkasan status

| ID | Task | Status | Bergantung |
| --- | --- | --- | --- |
| K1 | Parser murni `parseClaudeUsageText` | done | - |
| K2 | `getUsage` di `IClaudeCliService` (spawn, single-flight, throttle) | done | K1 |
| K3 | Hook `useClaudeAccountUsage` | done | K2 |
| K4 | Pasang di toolbar/popover (+ hover refresh, cadangan snapshot) | done | K3 |
| K5 | Jeda gagal 60 dtk di `getUsage` (tanpa spawn setelah `/usage` gagal) | done | K2 |

---

## K1 — Parser murni `parseClaudeUsageText`

**Status:** done

**File:** baru `packages/shared/src/claude-cli/usage.ts`; ekspor di `packages/shared/src/claude-cli/index.ts` (ikuti pola ekspor `quota.js`). Tipe `ClaudeQuotaSnapshot`/`ClaudeQuotaWindow` sudah ada di `contract.ts` (jangan diubah).

**Tanda tangan:**

```ts
export function parseClaudeUsageText(text: string, now: Date): ClaudeQuotaSnapshot | null;
```

**Aturan** (rujuk spec § Aturan perilaku 5-7):

1. Keluaran contoh yang harus terbaca:
   ```
   Current session: 33% used · resets Dec 4, 9:20am (Asia/Jakarta)
   Current week (all models): 4% used · resets Dec 10, 11pm (Asia/Jakarta)
   ```
2. Cari baris berlabel `Current session` → `fiveHour`; `Current week (all models)` → `sevenDay`. Baris lain diabaikan. Ambil `(\d+(?:\.\d+)?)%\s+used`, bulatkan, clamp 0-100 → `usedPercent`.
3. `resetAt` (ISO string atau `null`): bagian setelah `resets`. Bentuk `Mon D, h[:mm]am|pm (Zona/IANA)`; bentuk tanpa tanggal `h[:mm]am|pm (Zona)` = hari ini di zona itu, atau besok bila sudah lewat dari `now`. Tanpa tahun: ambil kejadian **terdekat di masa depan** terhadap `now` (maks 1 tahun). Konversi waktu-dinding di zona IANA ke UTC memakai `Intl.DateTimeFormat` (hitung offset zona pada instan itu; tanpa library baru). Gagal parse apa pun → `resetAt: null`, `usedPercent` tetap.
4. Kedua jendela tidak ditemukan → kembalikan `null`. Tidak boleh melempar untuk masukan apa pun (teks acak, kosong, bahasa lain).
5. Hasil: `{ status: "rejected" bila salah satu jendela ≥100 selain itu "allowed", fiveHour, sevenDay, updatedAt: now.toISOString() }`.

**Verifikasi:** skrip sekali pakai di `$env:TEMP` yang mengimpor fungsi dan mencetak hasil untuk: contoh di atas dengan `now` = 2026-12-04T09:00:00+07:00; reset hari ini yang sudah lewat; reset di akhir tahun (tahun berikutnya); teks acak; kosong; `100% used`. Lalu `pnpm typecheck`, `pnpm lint`. Keluaran asli juga boleh diuji dengan `claude -p "/usage"` di folder temp.

**Log:**
- 2026-12-04, commit `00507477` (kode + ekspor). Verifikasi lewat skrip sekali pakai di `$env:TEMP` (tidak di-commit) memakai `now` = 2026-12-04T09:00+07:00 dan kasus lain: contoh papan → fiveHour 33% reset 2026-12-04T02:20Z, sevenDay 4% reset 2026-12-10T16:00Z, `allowed`; reset hari ini sudah lewat (tanpa tanggal) → besok 02:20Z; reset belum lewat → hari ini; akhir tahun `Jan 2, 9am` → 2027-01-02T02:00Z; `Jan 1, 12pm` → 2027-01-01T05:00Z; teks acak, kosong, input non-string, `now` tidak valid → `null`; `100% used` → `rejected`; `150%` dijepit ke 100; zona tak dikenal dan `Feb 30` → `resetAt: null`, persen tetap; hanya baris minggu → `fiveHour: null`; baris per-model diabaikan; `12am`/`12pm` benar.
- `pnpm typecheck`: lulus (exit 0). `pnpm lint`: exit 0, 535 warning dan 0 error; tidak ada warning di file yang disentuh (warning lama ada di file lain).
- Penyimpangan: (1) `pnpm architecture:check --changed` gagal pada `max-file-lines` `packages/ui/src/project-sidebar/canvas/CanvasView.tsx` (863 baris > 800). File itu tidak disentuh K1; baseline di skrip tampak tidak cocok dengan cabang ini. Tidak diperbaiki, perlu ditinjau sebelum K4 (K4 menyentuh `packages/ui`). (2) Format: `usage.ts` diformat dengan `oxfmt` sebelum commit.
- Catatan untuk K2: ekspor `parseClaudeUsageText` tersedia dari modul `claude-cli` (`index.ts`). Parser mengembalikan `null` bila kedua jendela tidak ada; `getUsage` harus memetakan `null` ke jalur gagal (`stale: true`), bukan menimpa nilai lama.

---

## K2 — `getUsage` di `IClaudeCliService`

**Status:** done

**Bergantung:** K1 done.

**File:** `packages/services/src/claude-cli/contract.ts` (tambah method + tipe `ClaudeCliUsage`), `claudeCliService.ts` (implementasi), `contract.example.ts` bila perlu. Cari semua implementor/mock `IClaudeCliService` dan proxy klien RPC (`grep -rn "IClaudeCliService\|ClaudeCli" packages apps --include=*.ts -l`, kecuali `node_modules` dan `dist`) dan lengkapi method baru agar `pnpm typecheck` lulus.

**Tipe (di `packages/shared/src/claude-cli/contract.ts` bila perlu dipakai UI, selain itu di services):**

```ts
export interface ClaudeCliUsage {
  quota: ClaudeQuotaSnapshot | null;
  stale: boolean;
}
// IClaudeCliService:
getUsage(options?: { refresh?: boolean }): Promise<ClaudeCliUsage>;
```

**Perilaku** (spec § Aturan perilaku 1-5):

1. Jalankan `claude -p /usage` satu kali: `execFile`/`spawn` dengan `shell: false`, `windowsHide: true`, `env: sanitizeClaudeChatEnv(process.env)`, `cwd: os.tmpdir()`, timeout 15 detik. Pakai/ikuti `runClaude` yang sudah ada, tambahkan opsi `cwd`; jangan menduplikasi.
2. Parse stdout dengan `parseClaudeUsageText(stdout, new Date())`.
3. **Single-flight:** promise yang sedang berjalan dipakai bersama.
4. **Throttle:** hasil sukses terakhir berumur < 30 detik dikembalikan dari cache; `refresh: true` melewatinya.
5. **Gagal:** spawn gagal/timeout/parse `null` → kembalikan nilai lama dengan `stale: true`; belum pernah berhasil → `{ quota: null, stale: true }`. `ENOENT` (CLI tidak ada) → `{ quota: null, stale: false }`. Tidak pernah melempar.
6. Log `info` sekali per perubahan hasil (tanpa persen mentah di tingkat debug berlebih; tanpa data akun).
7. Jangan membaca `~/.claude`, token, atau melakukan HTTP.

**Verifikasi:** skrip sekali pakai di `$env:TEMP` yang membuat `createClaudeCliService()` lalu memanggil `getUsage()` dua kali beruntun (kedua harus sama, hanya satu proses `claude` menurut waktu) dan sekali dengan `command` palsu (harus `quota: null`, tanpa lempar). Lalu `pnpm typecheck`, `pnpm lint`.

**Log:**
- 2026-12-04, commit diisi setelah commit (lihat `git log`). Kode: `ClaudeCliUsage` + `getUsage(options?: { refresh? })` di `contract.ts` (ekspor juga dari `index.ts`), implementasi di `claudeCliService.ts`: `runClaude` mendapat opsi `cwd` (tidak diduplikasi), `claude -p /usage` dengan `cwd = tmpdir()`, timeout 15 dtk dari `runClaude`, parse `parseClaudeUsageText`, single-flight, throttle 30 dtk (hanya dari keberhasilan), `refresh` melewati throttle, gagal → nilai lama + `stale: true`, ENOENT → `{ quota: null, stale: false }` dan cache dikosongkan, tidak melempar, log `info` hanya saat hasil berubah (tanpa persen). `CONTRACT.md` modul diberi satu baris.
- Implementor: hanya `claudeCliService.ts`. Proxy klien `remoteServiceAccess.ts` memakai `ProxyChannel.toService` generik, jadi tidak perlu diubah; tidak ada mock. Tidak ada registrasi channel baru.
- Verifikasi lewat skrip sekali pakai di `$TEMP\k2-verify\verify.mts` (dijalankan dengan tsx dari root; tidak di-commit). Hasil: dua panggilan paralel → satu hasil bersama (single-flight: referensi objek sama), 7,6 dtk; panggilan berikutnya → cache 0 ms (throttle); `refresh: true` → proses baru, 6,9 dtk; `claude -p /usage` nyata → sesi 47%, minggu 5%, `allowed`, kedua reset terisi; command tidak ada → `{ quota: null, stale: false }` dalam 4 ms tanpa lempar; command yang jalan tanpa baris kuota (`node`) → `{ quota: null, stale: true }`, tanpa lempar.
- Belum diuji langsung: jalur "gagal setelah ada nilai lama" (`stale: true` dengan `quota` non-null). Logikanya sederhana (`return { quota: usageQuota, stale: true }`), tetapi tidak ada cara memicu kegagalan nyata di instance yang sama tanpa mengganti binary; ditinjau lewat kode.
- `pnpm typecheck`: lulus (exit 0). `pnpm lint`: exit 0, 7 baris warning dan tidak ada di `claude-cli`. `pnpm architecture:check --changed`: exit 1, hanya 1 pelanggaran, yaitu `max-file-lines` `CanvasView.tsx` (864 > 800), sama seperti K1; tidak diperbaiki.
- Penyimpangan: (1) oxfmt dijalankan pada 3 file yang disentuh; itu juga merapikan signature `createClaudeCliService` yang tidak disentuh. (2) Bentuk log: spec menyebut `info` sekali per perubahan; diikuti. (3) Pada ENOENT cache dikosongkan (spec tidak menyebut; dianggap konsisten dengan "CLI tidak ada").
- Catatan untuk K3: panggil `claudeCliService.getUsage({ refresh? })` lewat `useBaseWorkspaceServices().claudeCliService`. Nama method: `getUsage`; tipe hasil: `ClaudeCliUsage` (`{ quota, stale }`, diekspor dari `@zcode/services/...` index). Channel: tidak ada channel baru; memakai `ServiceChannels.ClaudeCli` yang sudah ada. Hook harus memakai `quota` dan tidak menimpa nilai lama saat `quota: null` (aturan K3 5). Panggilan dari UI harus lewat `useClaudeAccountUsage`, bukan langsung ke service.

---

## K3 — Hook `useClaudeAccountUsage`

**Status:** done

**Bergantung:** K2 done.

**File:** baru `packages/ui/src/claude-subscription/useClaudeAccountUsage.ts`; ekspor di `index.ts` modul itu; catat satu baris di `CONTRACT.md` modul. Ikuti pola `useClaudeSubscription.ts` (`useBaseWorkspaceServices().claudeCliService`, `useSettings`).

**Tanda tangan:**

```ts
export function useClaudeAccountUsage(enabled: boolean): {
  quota: ClaudeQuotaSnapshot | null;
  /** Dipanggil saat popover dibuka; dibatasi throttle service. */
  refresh: () => void;
};
```

**Perilaku** (spec § 8):

1. `enabled` = pemanggil menyatakan capability `quota` aktif **dan** `claudeSubscriptionEnabled` (hook membaca sakelar sendiri bila lebih sederhana; jangan menduplikasi state). Bila tidak enabled atau tanpa `claudeCliService`: `quota: null`, tidak ada panggilan.
2. Saat enabled: satu panggilan `getUsage()` saat mount/aktif; simpan `quota` di state lokal (proyeksi baca, bukan fakta).
3. `refresh()` memanggil `getUsage()`; abaikan hasil bila hook sudah unmount.
4. Timer 5 menit hanya saat `document.visibilityState === "visible"` dan jendela fokus; bersihkan di cleanup. Tidak ada polling saat tersembunyi.
5. Hasil `quota: null` dari service **tidak** menimpa nilai yang sudah ada di state.
6. Log `warn` (UI `logger.ts`) bila panggilan melempar; tanpa data akun.

**Verifikasi:** `pnpm typecheck`, `pnpm lint` (wajib untuk hooks: periksa `react/exhaustive-deps` dan `react/rules-of-hooks`; tangani diagnosis yang relevan, jangan menonaktifkan aturan).

**Log:**
- 2026-12-04, commit diisi setelah commit (lihat `git log`). Kode: `packages/ui/src/claude-subscription/useClaudeAccountUsage.ts` (`useClaudeAccountUsage(enabled)` → `{ quota, refresh }`), diekspor dari `index.ts`, satu baris di `CONTRACT.md`. Hook membaca `claudeSubscriptionEnabled` sendiri lewat `useSettings` (tanpa state baru). Aktif = `enabled` && sakelar && `claudeCliService` ada; tidak aktif → `quota: null` dan tanpa panggilan. Mount: satu `getUsage({ refresh: false })`; timer 5 menit (konstanta `CLAUDE_ACCOUNT_USAGE_POLL_MS`) hanya memanggil saat `visibilityState === "visible"` dan `document.hasFocus()`, dibersihkan di cleanup. `refresh()` memanggil `getUsage` (throttle service). Hasil setelah unmount diabaikan (`mountedRef`). `quota: null` dari service tidak menimpa state. Error → `logger.warn` tanpa data akun.
- `pnpm typecheck`: lulus (exit 0, dijalankan ulang setelah format). `pnpm lint`: exit 0, 0 error, 535 warning (jumlah sama dengan K1; tidak ada di file yang disentuh). Diagnosis hooks pada file baru: `oxlint` langsung pada `useClaudeAccountUsage.ts` → 0 warning, 0 error (`react/exhaustive-deps` dan `react/rules-of-hooks` aktif untuk `**/*.ts` di `.oxlintrc.json`; dependensi hanya `active`, `fetchUsage`, `claudeCliService`, `enabled`, tanpa objek `services`). `pnpm architecture:check --changed`: exit 1, hanya 1 pelanggaran `max-file-lines` `CanvasView.tsx` (864 > 800), sama seperti K1/K2; tidak diperbaiki.
- Penyimpangan: (1) oxfmt dijalankan pada file baru (format saja). (2) Polling "saat jendela fokus": timer tetap berjalan dan memeriksa `visibilityState`/`hasFocus()` pada tiap tick, tidak memasang listener focus/visibility; jadi tidak ada panggilan saat tersembunyi, tetapi tidak ada refresh instan saat jendela kembali terlihat (belum diatur spec).
- Belum diuji: perilaku runtime (mount, timer, unmount) belum dijalankan; verifikasi jendela dilakukan di K4 lewat `pnpm dev:desktop:queue`.
- Catatan untuk K4: pemanggilan `const { quota, refresh } = useClaudeAccountUsage(claudeQuotaEnabled)` di `V4ComposerToolbar.tsx`; `quota` sudah `null` bila capability/sakelar mati, jadi prop `claudeQuota` cukup `account.quota ?? usage?.claudeQuota ?? null` dengan gerbang `claudeQuotaEnabled`. `refresh` stabil (`useCallback`) dan aman dipanggil dari `onAccess` popover. Hook memanggil `getUsage` lewat `useBaseWorkspaceServices()`, jadi pemanggilan dari komponen tidak perlu service tambahan.

---

## K4 — Pasang di toolbar/popover

**Status:** done

**Bergantung:** K3 done.

**File:** `packages/ui/src/v4/composer/V4ComposerToolbar.tsx` (sekitar `<ChatContextUsage ... claudeQuota=...>`), `packages/ui/src/chat-input-toolbar/contextUsage.tsx` (`ChatContextUsage`, popover membuka lewat `handleContextOpenChange` yang memanggil `onAccess`).

**Langkah:**

1. Di `V4ComposerToolbar.tsx`: panggil `useClaudeAccountUsage(claudeQuotaEnabled)` dengan `claudeQuotaEnabled = externalEngineHas(effectiveConfig?.provider, "quota")` (gerbang yang sudah dipakai di sana; tetap agnostik, tanpa `provider === "claude-cli"`).
2. Prop `claudeQuota` ke `ChatContextUsage` = `account.quota ?? usage?.claudeQuota ?? null` bila `claudeQuotaEnabled`, selain itu `null`. (Spec § 9: akun = sumber utama, snapshot sesi hanya cadangan.)
3. Tambah prop opsional `claudeQuotaOnAccess?: () => void` ke `ChatContextUsage`; di `handleContextOpenChange` panggil bila popover membuka, tanpa mengganggu logika `onAccess` Coding Plan/Start Plan yang ada (jangan mengubah perilaku GLM). Berikan `account.refresh` dari toolbar.
4. Pastikan section tampil tanpa menunggu giliran (cabang `hasChatClaudeQuota(claudeQuota)` sudah ada; tidak perlu diubah selain data masuk lebih awal).
5. Perbarui komentar di sana yang menyebut kuota "sesi ini" agar sesuai spec baru; perbarui `docs/fungu/kuota-claude-akun.md` bagian Rencana implementasi bila ada penyimpangan.
6. `pnpm typecheck`, `pnpm lint` (periksa `react/exhaustive-deps`), `pnpm architecture:check --changed`. Laporkan hasil sebenarnya.

**Verifikasi jendela (bukan tugas agen ini):** diserahkan ke orkestrator/pengguna lewat `pnpm dev:desktop:queue` (skenario 1-7 spec).

**Log:**
- 2026-12-04, commit diisi setelah commit (lihat `git log`). Kode: `V4ComposerToolbar.tsx` memanggil `useClaudeAccountUsage(claudeQuotaEnabled)` dengan `claudeQuotaEnabled = externalEngineHas(effectiveConfig?.provider, "quota")` (tanpa literal id provider). Prop `claudeQuota` = `account.quota ?? usage?.claudeQuota ?? null` bila gerbang aktif, selain itu `null`; `claudeQuotaOnAccess={account.refresh}`. `contextUsage.tsx`: prop opsional `claudeQuotaOnAccess`, dipanggil di `handleContextOpenChange` saat `open`, sebelum blok `accessRefresh` Coding Plan/Start Plan yang tidak diubah; `claudeQuotaOnAccess` ditambahkan ke deps `useCallback`. Komentar "kuota sesi ini" diperbarui; spec tidak perlu diubah karena tidak ada penyimpangan dari rencana.
- `pnpm typecheck`: lulus (exit 0). `pnpm lint`: exit 0, 535 warning dan 0 error (sama dengan K3). Diagnosis `react/exhaustive-deps` / `react/rules-of-hooks` baru: tidak ada pada baris yang diubah (`V4ComposerToolbar.tsx` sekitar 923-926 dan 1358; `contextUsage.tsx` sekitar 285-340). Diagnosis yang muncul ada di baris lain yang tidak disentuh.
- `pnpm architecture:check --changed`: exit 1, hanya 1 pelanggaran, yaitu `max-file-lines` `CanvasView.tsx` (864 > 800), sama seperti K1-K3; tidak ada pelanggaran baru. Ukuran: `V4ComposerToolbar.tsx` 1520 -> 1523 baris, `contextUsage.tsx` 1135 -> 1141 baris. Keduanya sudah di atas 800 di HEAD dan header file memuat disable `max-lines`; kode baru ditaruh di file yang sudah ada karena tidak ada file kecil yang cocok.
- Penyimpangan: (1) `oxfmt` pada `contextUsage.tsx` mengubah sekitar 200 baris di luar perubahan; file dikembalikan ke HEAD dan keempat perubahan diterapkan manual tanpa formatter. `V4ComposerToolbar.tsx` diformat, dan diff-nya hanya memuat baris yang diubah. (2) Tidak ada penyimpangan lain dari langkah K4.
- Belum teruji di jendela (tidak dijalankan, sesuai aturan task): skenario 1-8 spec (popover menampilkan meter tanpa giliran, dua sesi sama, hover dalam 30 dtk tidak memunculkan proses `claude` baru, draft baru, timeout dengan nilai lama, GLM tanpa `/usage`, sakelar mati, format berubah), serta tema terang dan gelap. Perilaku runtime hook (mount, timer, unmount) juga belum dijalankan (catatan K3).
- Catatan untuk orkestrator: verifikasi jendela lewat `pnpm dev:desktop:queue` dari worktree ini; `refresh` dari hook stabil (`useCallback` dengan dependensi `active` dan `fetchUsage`).

---

## K5 — Jeda gagal di `getUsage`

**Status:** done

**Bergantung:** K2 done.

**Masalah:** throttle 30 dtk hanya berlaku bila ada nilai sukses. Saat `/usage` gagal/timeout/tidak terbaca, setiap hover memicu proses `claude` baru.

**File:** `packages/services/src/claude-cli/claudeCliService.ts`; spec aturan 3 di `docs/fungu/kuota-claude-akun.md`; satu baris di `packages/services/src/claude-cli/CONTRACT.md`.

**Perubahan:** `usageFailedAt` (dicatat di jalur `failed` dan `catch` `fetchUsage`; reset ke 0 saat sukses dan ENOENT). Konstanta `USAGE_FAILURE_BACKOFF_MS = 60_000`. `getUsage` tanpa `refresh` dan dalam 60 dtk setelah gagal mengembalikan `{ quota: usageQuota, stale: true }` tanpa spawn. Jalur sukses, single-flight, ENOENT, dan `refresh: true` tidak berubah.

**Verifikasi:** skrip sekali pakai di `$env:TEMP\k5-verify` (tidak di-commit). `createClaudeCliService({ command: process.execPath })` dengan preload `NODE_OPTIONS` yang menulis penanda tiap proses jalan. Hasil: panggilan pertama `runs: 1` (gagal, `quota: null`, `stale: true`); panggilan kedua beruntun `runs: 1`; dua panggilan paralel `runs: 1`; `refresh: true` `runs: 2`. `pnpm typecheck` exit 0; `pnpm lint` exit 0 (535 warning, 0 error, sama dengan K1-K4; tidak ada di `claudeCliService.ts`); `oxfmt --check` pada file yang diubah lulus.

**Log:**
- 2026-12-04, commit diisi setelah commit (lihat `git log`). Perubahan sesuai task. Spec aturan 3 dan tabel TTL diperbarui; `CONTRACT.md` modul diperbarui satu baris.
- Penyimpangan: (1) Jalur "gagal setelah ada nilai lama" (`stale: true` dengan `quota` non-null) belum diuji langsung, sama seperti K2; skrip hanya memicu gagal tanpa nilai lama. (2) Verifikasi memakai `command: process.execPath` dengan argumen tetap `-p /usage` (node gagal parse), sehingga jalur yang diuji adalah gagal-tanpa-nilai. (3) `pnpm architecture:check --changed` tidak dijalankan (tidak diwajibkan task K5).
- Catatan: `sameObj` pada panggilan paralel false karena jalur backoff mengembalikan objek baru per panggilan; tidak mengganggu single-flight (proses tetap satu).

## Uji jendela (2026-12-04, orkestrator)

Fungu Dev dijalankan dari worktree ini dengan profil terisolasi (`~/.fungu-isolated-home`, tanpa akun asli) lewat `pnpm dev:desktop:queue`, dikendalikan via CDP 9229, tema gelap.

- **Lolos (skenario 1 dan 4):** draft sesi baru (belum ada giliran) dengan model Haiku 5.5 dipilih → hover/klik lingkaran context langsung menampilkan "Claude subscription": 5-hour 51% used (resets 09:20), Weekly 6% used (resets Dec 10). `claude -p /usage` asli pada saat yang sama: 52% / 4-6%, jadi cocok. Log Host: `claude usage query outcome changed {"outcome":"ok"}` (satu kali), proses dijalankan oleh Host lokal.
- **Belum diuji di jendela:** skenario 2 (dua sesi sama angka), 3 (hover berulang tanpa proses baru; dibuktikan lewat skrip K2/K5, bukan di jendela), 5 (CLI dimatikan), 6 (model GLM tanpa section; kode GLM tidak berubah), 7 (sakelar mati), 8 (format berubah), tema terang.
- Catatan: waktu reset ditampilkan sebagai `09:20` (jam) untuk hari ini dan `Dec 10` untuk tanggal lain, memakai helper reset-time yang sama dengan meter GLM.

### Uji jendela lanjutan (2026-12-04)

Profil terisolasi, CDP, tema gelap, dev dari worktree `kuota-claude-probe-akun`.

- **Skenario 3 lolos:** poller proses `claude.exe` yang cmdline-nya memuat `/usage` selama 28 detik dengan 6 kali buka popover -> hanya 1 proses `/usage` (throttle + single-flight bekerja).
- **Skenario 2 (sebagian):** draft kedua ("New task") dengan Haiku 5.5 menampilkan kuota langsung (53% used, resets 09:20 / 6%, resets Dec 10) dari sumber Host yang sama; dua panel tidak dibuka bersamaan.
- **Skenario 6 lolos (provider non-Claude):** model opencode (DeepSeek V4.1 Flash Free, provider `opencode-acp`) dipilih -> section "Claude subscription" tidak tampil. Draft tanpa model juga tidak menampilkan section. Model GLM tidak tersedia di profil terisolasi; gerbangnya capability `quota`, sama untuk semua provider non-Claude.
- **Belum diuji:** skenario 5 (CLI dimatikan), 7 (sakelar langganan mati; Settings aplikasi tidak terbuka dari tombol gear kanvas), 8 (format `/usage` berubah), tema terang.
