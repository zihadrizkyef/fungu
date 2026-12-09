# Rencana kerja: Qwen Code CLI lewat ACP

> Papan progres lintas sesi untuk [qwen-cli.md](qwen-cli.md). File ini **satu-satunya sumber status**. Setiap agen membaca file ini, spec-nya, dan [mesin-luar-agnostik.md](mesin-luar-agnostik.md) dulu, mengerjakan **satu task**, lalu memperbarui status dan Log di sini.
>
> Task ditulis agar bisa dikerjakan model kecil. Bila langkah tidak cocok dengan kode (nama file/fungsi berbeda), **berhenti dan tandai `blocked`**, jangan menebak.

## Aturan untuk agen

1. Pilih task teratas berstatus `todo` yang semua dependensinya `done`. Ubah status jadi `in-progress (tgl, sesi/laptop)`, commit kecil, `git push`, supaya agen lain tidak mengambil task yang sama.
2. Kerjakan **hanya** cakupan task. Temuan lain → **Catatan terbuka**.
3. Kode bersama (`external-engine/`, `acp-engine/`, UI `external-engine/`) tidak boleh menyebut `qwen`/`opencode`/`claude` atau bercabang per providerId. Perbedaan lewat descriptor/capability.
4. Q2–Q3 tidak boleh mengubah perilaku opencode/Claude; jangan mengubah ekspektasi tes yang ada.
5. Persiapan per worktree: `pnpm install` bila perlu, lalu `node scripts/check-workspace-freshness.mjs`.
6. Sebelum commit kode: `pnpm typecheck`, `pnpm lint`, `pnpm architecture:check --changed`, plus tes yang disebut task. Tes bootstrap: `pnpm --filter @zcode/bootstrap exec vitest run tests/<file>`. Jangan jalankan tes `*-real-*` kecuali task memintanya.
7. AGENTS.md berlaku: tanpa unit test App baru, logger yang benar, komentar Bahasa Indonesia, jangan ganti nama `@zcode/*`.
8. Uji yang butuh akun Qwen memakai profil terisolasi (HOME/USERPROFILE palsu), **bukan** akun asli user. Uji jendela lewat `pnpm dev:desktop:queue`, tutup dengan `pnpm dev:desktop:stop`.
9. Selesai: status `done`, isi Log (tanggal, commit, penyimpangan, catatan untuk task berikutnya), commit, `git push` ke `main`.
10. Buntu: status `blocked`, alasan di Log, commit + push, berhenti.

## Ringkasan status

| ID | Task | Status | Bergantung | Risiko |
| --- | --- | --- | --- | --- |
| Q0 | Probe protokol ACP `qwen --acp` | todo | - | rendah |
| Q1 | Kunci spec dari temuan Q0 | todo | Q0 | rendah |
| Q2 | Angkat klien ACP murni dari `shared/opencode` ke `shared/acp` | todo | Q1 | sedang |
| Q3 | Angkat sesi ACP runtime ke `acp-engine/` (opencode jadi descriptor) | todo | Q2 | tinggi |
| Q4 | `shared/qwen-cli`: contract, policy, model value | todo | Q1 | rendah |
| Q5 | `shared/qwen-cli/node`: cari binary + spawn (Windows shim) | todo | Q4 | sedang |
| Q6 | `qwen-cli-service` di Host + sumber kesiapan | todo | Q5 | sedang |
| Q7 | Runtime: daftarkan engine `qwen-cli` di atas `acp-engine` | todo | Q3, Q5 | sedang |
| Q8 | Pemetaan tool Qwen → tool Fungu | todo | Q7 | sedang |
| Q9 | Izin + mode | todo | Q7 | sedang |
| Q10 | Resume + catch-up + label agen | todo | Q7 | rendah |
| Q11 | AppSettings `qwenCliEnabled` / `qwenVisibleModels` | todo | Q4 | rendah |
| Q12 | UI: descriptor registry + grup model composer | todo | Q6, Q11 | sedang |
| Q13 | UI: kartu pengaturan Qwen | todo | Q11 | rendah |
| Q14 | Uji penerimaan penuh + README | todo | Q8–Q10, Q12, Q13 | sedang |

Bisa paralel setelah Q1: jalur **Q2→Q3** dan jalur **Q4→Q5→Q6**, plus Q11. Setelah Q7: Q8, Q9, Q10 paralel (file berbeda). Q12 dan Q13 paralel.

## Q0 — Probe protokol ACP `qwen --acp`

**Tujuan:** fakta protokol, bukan kode produk. Tiru [T0 opencode](opencode-tasks.md#t0--probe-ulang-protokol-opencode-v243).

Langkah:

1. `qwen --version`; cek flag ACP (`qwen --help`: `--acp` atau `--experimental-acp`). Catat versi.
2. Tulis skrip probe di scratchpad (bukan di repo) yang spawn `qwen --acp` dengan HOME/USERPROFILE terisolasi yang sudah login, kirim JSON-RPC lewat stdio: `initialize`, `session/new` (cwd folder uji), `session/prompt` ("baca README lalu jalankan `dir`"), `session/cancel`, `session/load`.
3. Catat di bagian **Temuan Q0** di bawah: `agentCapabilities` (`loadSession`, prompt capabilities), `authMethods`, bentuk daftar model/mode (`configOptions`, `models`, `modes`), semua jenis `session/update` (termasuk `session_info_update`?), bentuk `session/request_permission` dan opsi jawabannya, nama tool (`kind`, `title`, `rawInput`), galat saat belum login / kuota habis, perilaku di Windows (shim `.cmd`).
4. Bandingkan dengan temuan T0 opencode: tandai yang **sama** dan yang **beda**. Perbedaan ini menentukan field descriptor di Q3.

**Selesai bila:** Temuan Q0 terisi; tidak ada perubahan kode.

## Q1 — Kunci spec dari temuan Q0

Perbarui [qwen-cli.md](qwen-cli.md): flag ACP, tabel Capability final, nama tool final, mode, resume. Tulis daftar **titik beda opencode vs Qwen** sebagai input Q3 (mis. cara set model: `session/set_config_option` vs `session/set_model`; cara izin dikonfigurasi: `OPENCODE_CONFIG_CONTENT` vs argumen/setting Qwen). Dokumen saja.

## Q2 — Angkat klien ACP murni ke `shared/acp`

**Tujuan:** tanpa perubahan perilaku. `packages/shared/src/opencode/acp.ts` (JSON-RPC stdio, tipe pesan ACP) dipindah menjadi modul baru `packages/shared/src/acp/` (`index.ts`, `contract.ts`, `module.ts`, `CONTRACT.md`, `contract.example.ts`; tiru bentuk `shared/opencode`).

- Bagian yang menyebut opencode (nama env, konfigurasi izin, normalisasi model) **tetap** di `shared/opencode`.
- `shared/opencode` me-re-export simbol yang dipindah supaya importir lama tetap jalan; lalu ganti importir ke `@zcode/shared/acp` dan hapus re-export.
- Daftarkan modul di `architecture-policy.yaml` dan `exports` `packages/shared/package.json` (cek pola entri `opencode`).

**Selesai bila:** typecheck, lint, architecture check lolos; tes `tests/opencode-acp-runtime.test.ts`, `opencode-subagent-*.test.ts`, `opencode-model-persistence.test.ts` lolos tanpa diubah.

## Q3 — Angkat sesi ACP runtime ke `acp-engine/`

**Tujuan:** tanpa perubahan perilaku opencode. Buat `apps/zcode-cli/packages/bootstrap/src/acp-engine/` berisi sesi + controller + stream ACP generik yang hari ini ada di `opencode-acp-runtime/opencodeSession.ts`, `controller.ts`, `opencodeStream.ts`.

- Definisikan `AcpEngineDescriptor` (isi final dari daftar beda di Q1), kira-kira: `providerId`, `agentLabel`, `spawn(cwd, env)`, `selectModel(conn, sessionId, modelId)`, `mapTool(update) → { tool, input, readOnly }`, `permissionConfig(mode)`, capability.
- `opencode-acp-runtime/` menyusut menjadi descriptor opencode + `opencodeTools.ts`, `opencodePermission.ts`, `opencodeSubagent.ts` (subagent tetap khusus opencode, dipanggil lewat hook descriptor opsional).
- Tidak ada `if (providerId === ...)` di `acp-engine/`.
- Pecah bila diff >600 baris: Q3a (stream), Q3b (sesi+controller). Tambahkan baris ke tabel bila dipecah.

**Selesai bila:** semua tes bootstrap opencode lolos tanpa diubah; `grep -rn "opencode" apps/zcode-cli/packages/bootstrap/src/acp-engine` kosong; uji jendela singkat opencode (satu prompt + satu tool + izin) di Fungu Dev.

## Q4 — `shared/qwen-cli` (bagian murni)

Modul `packages/shared/src/qwen-cli/` (tiru `shared/opencode`, bagian murni saja): `QWEN_CLI_PROVIDER_ID = "qwen-cli"`, helper nilai model, policy izin/mode murni dari temuan Q0. Daftarkan di policy arsitektur + `package.json` exports. Typecheck, lint, architecture check.

## Q5 — `shared/qwen-cli/node`: binary + spawn

Tiru `packages/shared/src/opencode/node.ts`: cari `qwen` di PATH (Windows: `qwen.cmd` → resolve ke `node .../cli.js` seperti shim opencode), `spawnQwenAcp(cwd, env)` dengan flag dari Q0, baca versi. Bila logika shim identik dengan opencode, angkat ke helper bersama di `shared/acp/node.ts` (bukan disalin). Tes engineering untuk resolver shim bila ada tes serupa untuk opencode.

## Q6 — `qwen-cli-service` di Host

Tiru `packages/services/src/opencode/`: `IQwenCliService` (status terpasang, versi, daftar model). Daftarkan di `packages/desktop/src/host/index.ts` di samping `createOpencodeService` dan tambahkan sebagai `ExternalEngineReadinessSource` di `zcodeAgentService.ts`. Log lewat `createServiceLogger`.

## Q7 — Runtime: engine `qwen-cli`

Folder `apps/zcode-cli/packages/bootstrap/src/qwen-cli-runtime/`: descriptor ACP untuk Qwen (spawn dari Q5, pilih model, label `Qwen`) dan pendaftaran di registry engine (cek `app/create-app.ts`, cara opencode didaftarkan). Mapping tool sementara: semua tool → baris tool generik (Q8 merapikan). Tes bootstrap `tests/qwen-cli-runtime.test.ts` dengan ACP palsu (tiru `opencode-acp-runtime.test.ts`): prompt → teks stream → TurnComplete.

## Q8 — Pemetaan tool

`qwen-cli-runtime/qwenTools.ts`: nama tool Qwen (dari Q0) → tool Fungu (`Read`, `Bash`, `Edit`, `Write`, `Glob`, `Grep`, `WebFetch`, …) + `readOnly`. Tiru `opencodeTools.ts`. Tes per tool di `qwen-cli-runtime.test.ts`.

## Q9 — Izin + mode

`qwen-cli-runtime/qwenPermission.ts`: `session/request_permission` → kartu izin lewat interaction bridge bersama; mode Fungu → mode Qwen. Tes: izinkan sekali, izinkan selalu, tolak, mode plan.

## Q10 — Resume + catch-up

Pastikan `session/load` (bila `loadSession`) memakai session entry bersama; bila tidak didukung, sesi baru + `formatCatchUpEntries`. `agentLabel` = `Qwen`. Tes: resume id tersimpan dan dipakai; catch-up dari giliran Claude berlabel benar.

## Q11 — AppSettings

`packages/shared/src/validationAppSettings.ts`: `qwenCliEnabled`, `qwenVisibleModels` (di kedua schema, tiru `opencodeFreeEnabled` baris ~589 dan ~696). Cek `settingsSyncService.ts` dan `settingService.ts` untuk daftar field yang perlu ditambah.

## Q12 — UI registry + composer

- `packages/ui/src/external-engine/registry.ts`: descriptor `QWEN_CLI_PROVIDER_ID` dengan capability dari Q1.
- Modul `packages/ui/src/qwen-cli-engine/` (tiru `opencode-engine/`): `useQwenComposerModels` (daftar model dari service + `qwenVisibleModels`), sumber kesiapan untuk `combineExternalEngineReadiness`.
- Sambungkan grup di pemilih model tanpa cabang providerId (lihat cara `SessionPane.tsx`/`V4ComposerToolbar.tsx` memakai grup opencode; bila masih ada cabang per mesin, angkat ke registry dulu dan catat di Log).
- i18n semua bahasa yang ada. `pnpm lint` (cek `react/exhaustive-deps`). Uji jendela tema terang + gelap.

## Q13 — UI kartu pengaturan

`QwenCliCard.tsx` (tiru `OpencodeFreeCard.tsx`): sakelar, status terpasang/versi, petunjuk login di terminal (`qwen` lalu `/auth`), pilihan model terlihat. Ikuti `DESIGN.md`. Uji jendela.

## Q14 — Uji penerimaan + README

Jalankan 8 skenario di [qwen-cli.md](qwen-cli.md#skenario-penerimaan) di Fungu Dev dengan profil terisolasi; catat hasil per skenario di Log. Tambah baris Qwen ke tabel Capability di `mesin-luar-agnostik.md` dan ke tabel "Fitur tambahan Fungu" di `README.md` dan `README.en.md`.

## Temuan Q0

_(diisi oleh Q0)_

## Catatan terbuka

- Qwen OAuth gratis punya batas harian; jika Q0 menemukan sinyal kuota yang terbaca, pertimbangkan capability `quota` sebagai fitur lanjutan (spec terpisah).

## Log

| Tanggal | Task | Commit | Catatan |
| --- | --- | --- | --- |
