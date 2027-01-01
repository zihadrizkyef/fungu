# Pembaruan otomatis Fungu

Status: 2026-11-30 · Keputusan hosting: GitHub Releases publik `zihadrizkyef/fungu`.

## Latar

ZCode punya chip "update tersedia" di title bar (`UpdateStatusButton`) dan mesin
`electron-updater` lengkap di `packages/desktop/src/main/autoUpdater.ts`. Fungu mewarisi
semuanya, tetapi sengaja mematikan auto-update untuk flavor `fungu`
(`index.ts`: `enabled: ZCODE_PRODUCT_FLAVOR === "production" && ZCODE_AUTO_UPDATE_ENABLED`),
karena feed ZCode hanya mendistribusikan installer ZCode. Kalau dinyalakan tanpa feed sendiri,
Fungu akan menawarkan installer ZCode ke pengguna Fungu.

Tujuan: Fungu memasang update-nya sendiri dari installer Fungu terbaru, dengan chip yang sama
seperti ZCode.

## Keputusan

1. **Host installer: GitHub Releases di repo publik `zihadrizkyef/fungu`.** Gratis, berversi,
   unduhan tanpa login (updater tidak mengirim token ke host berkas), dan rollback = hapus rilis.
2. **Tanpa sertifikat code-signing.** Installer Fungu belum ditandatangani, jadi cek Authenticode
   di jalur update dilewati **hanya untuk flavor `fungu`**. Integritas berkas tetap diverifikasi
   SHA-512 dari `latest.yml` yang diambil lewat HTTPS.
3. **Feed dibakar saat build**, bukan bisa diubah lewat env/argv saat runtime. Build terpasang
   tidak menerima URL feed dari luar agar sumber download tidak bisa dibajak argumen startup.
4. Chip/UI tidak diubah; yang berubah hanya sumber feed dan gating.
5. Entri manual "Check for updates" (menu Help, dropdown Help di title bar, tray) ikut tampil untuk
   flavor `fungu`. Gating UI sebelumnya hanya `production`, sehingga entri manual tidak pernah
   muncul di Fungu. Gating ada di `shouldShowDesktopUpdateEntry` (`packages/ui/src/lib/desktopUpdateMenu.ts`),
   `desktopApplicationMenu.ts`, `desktopTray.ts`, dan `desktopCommandHandlers.ts`. Preview tetap tidak.

## Alur

```text
build rilis (FUNGU_PRODUCT_IDENTITY=1, ZCODE_ENV=production, ZCODE_AUTO_UPDATE=1)
  └─ electron-builder → dist/Fungu-<versi>-win-x64.exe (+ .blockmap, latest.yml)
  └─ scripts/fungu-release.mjs → gh release create v<versi> + unggah 3 berkas itu

app terpasang (flavor fungu)
  └─ initAutoUpdater(enabled: true, updateManifestUrl: FUNGU_UPDATE_MANIFEST_URL)
      └─ cek saat startup, lalu tiap 15 menit (2 menit bila chip update sudah tampil)
          HTTP GET https://github.com/zihadrizkyef/fungu/releases/latest/download/latest.yml
          └─ YAML: version + files[].url (relatif) + sha512
              └─ file di-resolve relatif ke direktori manifest (bukan origin)
                  └─ versi lebih baru → state update-available → chip tampil
                      └─ klik → unduh (delta via .blockmap) → update-downloaded
                          └─ klik pasang → (Authenticode dilewati untuk fungu) → quitAndInstall
```

Kanal rilis: selalu `stable`. Parameter `platform`/`channel` yang ditambahkan provider diabaikan
GitHub, dan `receivePreviewUpdates` tidak berpengaruh untuk Fungu.

## Aset per rilis

| Berkas | Isi |
| --- | --- |
| `Fungu-<versi>-win-x64.exe` | Installer NSIS |
| `Fungu-<versi>-win-x64.exe.blockmap` | Delta download |
| `latest.yml` | `version`, `files[].url` (nama berkas relatif), `sha512`, `size`, `releaseDate` |

`latest.yml` sudah dihasilkan otomatis oleh electron-builder (lihat `packages/desktop/dist/latest.yml`).

URL manifest yang dibakar di aplikasi:
`https://github.com/zihadrizkyef/fungu/releases/latest/download/latest.yml`
(`packages/shared/src/funguUpdateFeed.ts`).

## Perubahan kode

| Berkas | Perubahan |
| --- | --- |
| `packages/shared/src/funguUpdateFeed.ts` (baru) | Konstanta `FUNGU_UPDATE_MANIFEST_URL`. |
| `packages/shared/src/index.ts` | Ekspor konstanta di atas. |
| `packages/desktop/src/main/manifestUpdateProvider.ts` | Opsi `resolveFilesRelativeToManifestDirectory` (base = direktori manifest, bukan origin) dan `includeAuthorizationToken` (jangan kirim JWT ZCode ke GitHub). |
| `packages/desktop/src/main/autoUpdater.ts` | Opsi `updateManifestUrl` + `skipWindowsUpdateSignatureVerification`; pakai URL manifest juga untuk build terpasang; lewati `verifyUpdateCodeSignature` dan cek Authenticode pra-install untuk flavor Fungu. |
| `packages/desktop/src/main/index.ts` | Flavor `fungu` ikut memulai updater, dengan feed Fungu dan bypass signature. |
| `scripts/fungu-install.mjs` | Build menyertakan `ZCODE_AUTO_UPDATE=1`. |
| `scripts/fungu-release.mjs` (baru) + `package.json` | `pnpm fungu:release`: build, validasi `latest.yml` vs versi, buat GitHub Release + unggah aset. |

## Keamanan

- Berkas update diunduh dari HTTPS GitHub dan diverifikasi SHA-512 terhadap `latest.yml` sebelum dipasang.
- Yang hilang untuk Fungu: bukti penerbit Authenticode. Konsekuensinya hanya relevan bila akun/repo
  GitHub disusupi; untuk fork pribadi dinilai dapat diterima.
- ZCode (`production`/`preview`) tetap memakai verifikasi Authenticode penuh.
- Build terpasang Fungu **tidak** menerima `ZCODE_UPDATE_FEED_URL` / `--zcode-update-feed-url`;
  feed hanya dari konstanta build. Override feed tetap tersedia untuk mode dev (`ZCODE_AUTO_UPDATE_DEV=1`).

## Versi

Versi aplikasi diambil dari `package.json` root (`build-metadata.mjs` → `extraMetadata.version`).
Setiap rilis menaikkan versi menurut semantic versioning `X.Y.Z`, dihitung dari pesan commit sejak
tag rilis terakhir (`scripts/fungu-version.mjs`):

| Angka | Naik bila | Penanda pesan commit |
| --- | --- | --- |
| X (major) | data atau pengaturan lama tidak kompatibel, termasuk pindah basis upstream yang begitu | `Fungu!: …` atau baris `BREAKING CHANGE: …` |
| Y (minor) | ada fitur baru atau perubahan perilaku | `Fungu: …` (dan pesan lain yang tidak bertanda) |
| Z (patch) | hanya perbaikan bug | `fix: …` atau `Fungu fix: …` |

`chore:`, `docs:`, `test:`, `style:`, `ci:`, `build:`, dan commit merge tidak menaikkan Y. Jangan
memakai prerelease (`4.0.1-fungu.1`) karena semver menganggapnya lebih rendah dari `4.0.0`. Rilis
`4.0.1`–`4.0.40` dibuat sebelum aturan ini dan hanya menaikkan Z.

## Cara rilis

### Rilis lewat GitHub Actions ("publish rilis terbaru")

Ini jalur bawaan: agen yang diminta "publish rilis terbaru" memakainya.

Workflow `.github/workflows/fungu-release.yml` ("Rilis Fungu") merilis tanpa laptop, di runner
`windows-2022` milik GitHub (gratis untuk repo publik). Dipicu manual: tab Actions → Rilis Fungu →
Run workflow, atau dari mesin mana pun yang punya `gh` (mis. VPS Linux):

```bash
gh workflow run fungu-release.yml -R zihadrizkyef/fungu                  # rilis
gh workflow run fungu-release.yml -R zihadrizkyef/fungu -f dry_run=true  # build + validasi saja
gh run watch -R zihadrizkyef/fungu                                       # pantau
```

- Workflow menjalankan skrip §Rilis sekali klik, jadi aturan versi, commit, push, dan aset sama.
  Commit versi dibuat oleh `github-actions[bot]`.
- Yang dirilis adalah `origin/main`. Token bawaan job (`contents: write`) cukup; tidak ada secret tambahan.
- Jangan menjalankannya bersamaan dengan rilis dari laptop: pengunci rilis hanya berlaku per mesin.
- Token `gh` di mesin pemicu perlu izin Actions (tulis) untuk repo ini.

### Publish dari laptop (hanya bila diminta)

Satu perintah, tanpa jendela terminal:

```bash
pnpm fungu:publish            # mulai di latar, tunggu, lalu cetak hasilnya
pnpm fungu:publish --status   # cek rilis yang berjalan atau hasil terakhir
pnpm fungu:publish --dry-run  # build + validasi tanpa jendela, tanpa menyentuh main dan GitHub
```

```text
pnpm fungu:publish (sesi agen)
  └─ WMI Win32_Process.Create, konsol SW_HIDE → scripts/fungu-publish.mjs --worker
       ├─ fungu-rilis-sekali-klik.ps1 → output lengkap ke Fungu-worktrees\_rilis.log
       └─ Fungu-worktrees\_rilis-status.json (running + heartbeat → success / failed)
```

- Langkah rilisnya sama dengan §Rilis sekali klik, termasuk menaikkan versi, commit, dan push.
- Proses rilis bukan anak sesi agen, jadi tetap berjalan bila sesi ditutup atau perintah penunggunya
  mati. Menjalankan perintah yang sama saat rilis berjalan hanya ikut menunggu, tidak memulai rilis kedua.
- Bila tidak ada commit baru sejak rilis terakhir, tidak ada yang dirilis.
- Bila gagal, 40 baris terakhir log dicetak dan exit code 1.

### Manual, langkah demi langkah

```bash
# 1. naikkan versi root (package.json + package-lock.json), lalu commit + push
pnpm fungu:release --version auto   # atau angka eksplisit, mis. 4.1.0
git commit -am "chore: Fungu <versi>" && git push

# 2. build + buat release v<versi> + unggah exe/blockmap/latest.yml
pnpm fungu:release
pnpm fungu:release --dry-run  # build + validasi saja, tanpa menyentuh GitHub
```

### Rilis sekali klik

Klik 2x `rilis-fungu.cmd` di root repo. Skrip (`scripts/fungu-rilis-sekali-klik.ps1`) membuat atau
memakai worktree khusus `Documents\Claude\Fungu-worktrees\_rilis`, menyamakannya dengan
`origin/main`, menjalankan `pnpm install`, lalu:

1. Bila `v<versi>` di `package.json` sudah ada di GitHub Releases, versi dinaikkan menurut §Versi, di-commit
   (`chore: Fungu <versi>`), dan di-push ke `main`.
2. `pnpm fungu:release` membangun dan menerbitkan rilis.

Perubahan lokal yang belum di-commit di folder kerja tidak ikut terbuild. Log ada di
`Fungu-worktrees\_rilis.log`. Jalur ini memang menampilkan jendela karena diklik pengguna. Agen tidak
memakainya dan tidak menjalankan `.ps1`-nya langsung: build yang menjadi anak sesi agen bisa mati di
tengah jalan (exit `0xC0000142`) saat sesi berganti. Dari laptop, agen memakai `pnpm fungu:publish`.

Skrip menolak rilis bila worktree kotor atau HEAD belum sama dengan `origin/main` (tag dibuat di
HEAD origin). Butuh `gh` login dan Node/tar sesuai catatan di
[docs/fungu/identitas-dan-isolasi.md](identitas-dan-isolasi.md) (tar.exe Windows harus di depan PATH).

`gh` dipanggil dengan `--repo <owner>/<repo>` yang diambil dari remote `origin`. Ini wajib karena
repo punya remote kedua `upstream` (zai-org/ZCode); tanpa `--repo`, `gh` memilih upstream dan rilis
mendarat di repo ZCode (gejalanya: berhenti dengan `"workflow" scope may be required`).

## Verifikasi

1. `pnpm typecheck`, `pnpm lint`, `pnpm test:engineering packages/desktop/test/manifestUpdateProvider.test.ts`.
2. Rilis pertama (mis. `v4.0.1`), pasang build lama `4.0.0`.
3. Buka Fungu terpasang → dalam ±2 menit chip update muncul dengan versi `4.0.1`.
4. Klik → unduh → pasang → aplikasi restart dan melaporkan `4.0.1`.
5. Pastikan `latest.yml` bisa diakses publik: `curl -L https://github.com/zihadrizkyef/fungu/releases/latest/download/latest.yml`.

## Risiko / batasan

- SmartScreen tetap memperingatkan saat install manual pertama (installer belum ditandatangani).
- `releases/latest/download/...` menunjuk rilis terbaru non-draft; jangan membuat rilis aset lain
  (mis. dokumen) yang menutupi tag aplikasi, karena `latest` bisa menunjuk rilis itu.
- Auto-update hanya Windows x64 sampai target lain benar-benar dirilis (macOS butuh DMG+zip,
  Linux mengikuti format paket).
