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
| K2 | `getUsage` di `IClaudeCliService` (spawn, single-flight, throttle) | todo | K1 |
| K3 | Hook `useClaudeAccountUsage` | todo | K2 |
| K4 | Pasang di toolbar/popover (+ hover refresh, cadangan snapshot) | todo | K3 |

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

**Status:** todo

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

**Log:** -

---

## K3 — Hook `useClaudeAccountUsage`

**Status:** todo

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

**Log:** -

---

## K4 — Pasang di toolbar/popover

**Status:** todo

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

**Log:** -
