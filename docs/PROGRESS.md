# Catatan progres

Ini catatan serah-terima antar sesi. **Entri terbaru selalu di paling atas.** Di awal sesi, cukup baca 3 entri teratas.

File ini hanya menyimpan **paling banyak 8 entri**. Kalau lebih, pindahkan entri terbawah ke **paling atas** [PROGRESS-ARSIP.md](PROGRESS-ARSIP.md). Arsip hanya dibuka kalau perlu riwayat (cari dengan grep, jangan baca seluruhnya).

Format tiap entri:

```
## <tanggal> · S-<tanggal>-<agent>-<topik>
**Task:** T-xxx, T-yyy (status akhirnya)
**Yang dikerjakan:** poin singkat, sebutkan file yang berubah
**Keputusan baru:** K-xx (atau "–")
**Belum selesai / lanjut dari:** apa yang tersisa dan di mana berhentinya
**Catatan untuk sesi berikutnya:** jebakan, hal yang perlu ditanyakan ke user, dll.
```

## 2026-11-16 · S-2026-11-16-claude-skin-ui
**Task:** T-180 (done)
**Yang dikerjakan:** `packages/ui/src/fungu-theme.css` baru sebagai satu sumber token Fungu di `<html>` + pemetaan ke token upstream pada `html.theme-zai-light/dark` (spesifisitas 0,1,1, unlayered); di-import dari `styles.css` tanpa mengubah blok `.theme-zai-*`, pipa `useTheme.ts` tetap utuh. `.button-gradient` jadi ungu Fungu. `map-theme.css` mewarisi palet, jadi peta, dialog, dan palet Ctrl+K tidak lagi punya palet sendiri. Kartu tool status dan hero halaman sambutan memakai token/warna Fungu; bingkai jendela Windows `#1e1e1e`/`#faf7f2`. `docs/DESIGN-SYSTEM.md` diperbarui (primary/secondary jadi CSS property nyata, cakupan semua halaman, utang token ganda ditutup) dan FORK.md dapat 7 baris patch.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** lapis 2 (bentuk/animasi header chat, komposer, balon pesan), palet Mermaid/Shiki/grafik, dan hex merek provider — dibuat task baru setelah lapis 1 disetujui user.
**Catatan untuk sesi berikutnya:** warna merek provider (`#d97757` Claude, `#4099ff` Z.ai) sengaja tidak diubah; itu identitas fitur, bukan token tema. `pnpm test:engineering` menyisakan 12 gagal di `telemetryFieldContract.test.ts` karena `git init` kena `\\.\nul` — masalah lingkungan lama (T-187), bukan regresi. Uji jendela memakai instance dev terisolasi yang sudah jalan (profil `fungu-dev-isolated`, CDP 9239), jangan 9229/akun asli. Setelah uji, tema profil dikembalikan ke `zai-dark`.

## 2026-11-16 · S-2026-11-16-claude-mockup-ds
**Task:** T-231 (done)
**Yang dikerjakan:** mockup `design/acuan/Fungu Design System.html` — jendela Fungu sesuai token yang sudah ada: title bar kaca, pil toolbar melayang, kanvas dot + edge lengkung, kartu akar/proyek dengan lima status (jalan/butuh kamu/nunggu/beres/kendala), panel "Semua chat", legenda, dan kontrol kanvas. Di bawah jendela ada panel referensi token: warna + peran primary/secondary, tipografi, radius, bayangan, durasi gerak, keadaan komponen, dan keadaan kosong. Tema ikut `prefers-color-scheme`; tombol Sistem/Terang/Gelap hanya pratinjau mockup. Kartu bisa dipilih, chip bisa ditekan, reduced motion mematikan animasi. Sekalian memperbaiki `docs/DESIGN-SYSTEM.md`: aturan pill status disesuaikan dengan keputusan T-193 (semua status memakai pill, chat beres redup), dan ditambah alias `--fungu-primary` (#7c6cf0, aksi) + `--fungu-secondary` (#e59a2e, identitas/perhatian). Mockup terdaftar di `design/README.md`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** token alias primary/secondary baru ada di dokumen dan mockup; belum dipakai di komponen produksi. T-180 tetap terbuka untuk promosi token ke chat/Pengaturan/dialog.
**Catatan untuk sesi berikutnya:** primary = ungu `--fungu-accent` (aksi/seleksi), secondary = amber `--fungu-ask` (logo, perhatian). Amber juga dipakai status "butuh kamu" — disengaja, tapi jangan dipakai untuk tujuan ketiga. Verifikasi mockup: Chrome headless `?theme=light` dan `?theme=dark`, DOM `data-theme` benar, nol galat konsol. Karena preferensi OS mesin ini gelap, tangkapan tanpa parameter tema selalu tampil gelap.

## 2026-11-16 · S-2026-11-16-claude-design-system
**Task:** T-230 (done)
**Yang dikerjakan:** dokumen `docs/DESIGN-SYSTEM.md` baru: sumber kebenaran token (`app/src/renderer/tema/dasar.css` + `packages/ui/src/project-sidebar/workspace-map/map-theme.css`), prinsip (permukaan `Operate`/`Explore`, tema ikut sistem K-45, Bahasa Indonesia K-69, K-73/K-74), tabel token terang/gelap dan status, skala tipografi/radius/spasi/bayangan yang benar-benar terpakai, aturan gerak (framework emil-design-eng: frekuensi → tujuan → easing → durasi; `--fungu-dur` 0,4 s untuk kartu, mikro-interaksi < 300 ms, drag tanpa transisi K-09, `prefers-reduced-motion`), checklist komponen, cakupan permukaan, dan utang. Rujukan: skill `claude-design` (surface-first, anti-slop) dan Material Design 3 (tier token primitif→peran→komponen, state layer, kontras 4,5:1/3:1, target sentuh) — diadaptasi, bukan ditiru. Terdaftar di `docs/README.md` dan `design/README.md`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** T-180 tetap terbuka untuk mempromosikan token ini ke chat, Pengaturan, dialog, dan kartu tool; lapis 2 (shell) menyusul setelahnya.
**Catatan untuk sesi berikutnya:** token masih didefinisikan dua kali (`--bg` di legacy vs `--fungu-bg` di fork) dengan nilai sama. Saat T-180 berjalan, pilih satu pipa — jangan menambah yang ketiga. Situs m3.material.io berbasis JS sehingga WebFetch hanya mengembalikan judul; prinsip Material diambil dari pengetahuan umum, bukan hasil scraping.

## 2026-11-16 · S-2026-11-16-zcode-menu-judul
**Task:** T-229 (done; user menguji sendiri)
**Yang dikerjakan:** menu di balik logo Fungu jadi gaya kartu (mockup `design/acuan/Fungu Menu Judul Kartu.html`). `FunguTitleBar.tsx`: lebar 348 px, tiap item = kotak ikon 34 px berwarna (Automations amber, Plugin ungu, Pengaturan netral), judul `text-ui-base` + keterangan `text-ui-sm`, centang memantul untuk halaman aktif; animasi pakai Web Animations (tanpa keyframes global): ripple 460 ms dari titik klik, baris mengecil saat ditekan, menu buka 170 ms / tutup 110 ms (tunggu animasi sebelum unmount), chevron berputar; `prefers-reduced-motion` mematikan semuanya. Kunci locale `map.nav.automationsDesc/pluginsDesc/settingsDesc` di kedua berkas locale. Mockup eksplorasi: `Fungu Menu Judul 3 Opsi.html`, `... v2.html`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** warna kartu sempat tertukar (Automations ungu, Plugin amber) dan diperbaiki setelah user menandai; jangan tertukar lagi — amber = Automations, ungu = Plugin. Footer versi di mockup tidak ikut karena komponen tidak punya sumber versi aplikasi. Uji jendela diserahkan ke user.

## 2026-11-16 · S-2026-11-16-zcode-provider-claude
**Task:** T-228 (done; kode di-commit 53cc9a8a, user menguji di aplikasi sendiri)
**Yang dikerjakan:**
- Mockup `design/acuan/Fungu Provider Claude.html`: "Langganan Claude" sebagai entri nav provider, 4 state (siap/perlu login/aplikasi hilang/mati), centang model, terang/gelap. Dua putaran setelah komentar user: tombol Login pindah ke dalam baris Login, chip effort diganti checkbox pilih model composer.
- `packages/ui/src/settings/claude-subscription/useClaudeSubscription.ts` (baru): sakelar + status `claude` + daftar model + pilihan model tersimpan. `ClaudeProviderDetail.tsx` (baru): panel detail (sakelar di header, tombol Login di baris Login, daftar model bercentang). `ClaudeSubscriptionSetting.tsx` (kartu topSlot T-207) dihapus.
- `model-provider-section`: tipe nav `claude`, kunci `claude:langganan`, ikon oranye + titik status, opsi `claudeItem` di hook nav, `Detail.tsx` melewati tipe claude. `ModelProviderSection` membangun entri dan merender panel; `topSlot` dilepas dari `SectionLayout` (kembali ke bentuk upstream).
- `AppSettings.claudeVisibleModels?: string[]` (protocol + skema baca/patch). Composer menyaring model Claude lewat `buildClaudeCliModelSelectGroup(..., visibleModels)`; grup tidak muncul bila semua centang dilepas.
- 6 tes `claudeCliModelGroup` hijau (2 baru). `tsc -b packages/shared packages/services packages/ui`, oxlint, dan `architecture:check` lolos.
- FORK.md: 5 baris berkas patch T-228.
**Keputusan baru:** –
**Belum selesai / lanjut dari:**
- Ikon "C" oranye masih placeholder; ganti dengan logo Claude resmi kalau nanti diputuskan.
**Catatan untuk sesi berikutnya:**
- `claudeSubscriptionEnabled`/`claudeVisibleModels` adalah field Fungu di `AppSettings` (upstream); keduanya tercatat di FORK.md.
- Pilihan model menyimpan daftar eksplisit setelah centang pertama. Model yang hilang dari CLI tidak membatalkan pilihan; penyaringan memakai daftar CLI saat ini.
- Baris T-228 sempat hilang dari `docs/TASKS.md` saat sesi T-180/T-232 menulis ulang papan; dicatat ulang sebagai `done` di `TASKS-ARSIP.md`.

---

## 2026-11-16 · S-2026-11-16-claude-runtime
**Task:** T-209 (doing: runner selesai, integrasi ke zcode-cli dan uji aplikasi belum)
**Yang dikerjakan:**
- `packages/shared/src/claude-cli/chat.ts` (baru): argumen `claude` (stream-json, `--resume`/`--model`/`--effort`, tanpa `--bare`), baris pesan user dan `interrupt`, pembersihan env, potongan teks/thinking, penanda `result`. Diekspor lewat `index.ts`.
- `packages/services/src/claude-cli/claudeCliChat.ts` (baru): kelas `ChatClaude`. Satu proses per chat, peristiwa ke pemanggil, hentikan giliran (interrupt; bunuh pohon bila tidak dijawab dalam 5 dtk), tutup.
- Tes: 24 hijau (12 shared, 12 services). Terdaftar di `scripts/engineering-test-files.json`. `tsc -b packages/ui --force`, oxlint, oxfmt, dan `architecture:check` lolos.
- Uji nyata ke `claude` 2.1.325 (skrip sementara, sudah dihapus): argumen dan stdin diterima CLI, proses tetap hidup setelah giliran, `tutup` mematikan proses. Balasan gagal dengan "OAuth session expired" karena login user kedaluwarsa, jadi teks nyata belum terlihat.
- FORK.md: 7 baris berkas patch.
**Keputusan baru:** K-85 (env chat dibersihkan; kunci API dibuang agar tetap langganan)
**Belum selesai / lanjut dari:**
- Integrasi ke `zcode-cli` (K-83, `input-facade.ts` `sendInput`, cabang `claude-cli`): peristiwa `ChatClaude` harus jadi event sesi (TurnStarted, ModelStreaming, AssistantMessage, TurnComplete) supaya proyeksi v4, session store, dan UI memakainya. Belum dikerjakan.
- Interrupt belum diuji ke CLI nyata. Respons `result` setelah `interrupt` belum tercatat.
- Model dan effort dipasang saat proses dibuat. Ganti di tengah sesi = T-212.
- Tampilan di aplikasi berjalan belum diuji. Grup model Claude di composer tetap dikunci (T-208).
**Catatan untuk sesi berikutnya:**
- User perlu menjalankan `claude auth login` di terminal sendiri. Saat ini `claude auth status` menunjukkan `loggedIn: false`.
- Galat login datang sebagai `result` dengan `subtype: success` dan `is_error: true`. `bacaHasilGiliranChat` membacanya sebagai gagal (`sukses: false`).
- Izin alat belum punya jalur jawaban: `--permission-prompt-tool` belum dipasang (T-211).

---

## 2026-11-16 · S-2026-11-16-claude-daftarmodel
**Task:** T-208 (done untuk logika dan tes; verifikasi aplikasi belum selesai)
**Yang dikerjakan:**
- Fixture nyata `initialize-2.1.325.ndjson` dari `claude` 2.1.325 (stdin stream-json, id `fungu-daftar-model`). Diredaksi: akun, pid, path pengguna; `commands` dipotong 3, `agents` 2.
- `packages/shared/src/claude-cli/daftarModel.ts`: parser murni balasan `initialize` (`uraiDaftarModelClaude`), alias cadangan, `daftarModelClaudeView`. Tipe `ModelClaudeCli` dan `DaftarModelClaudeView` di `contract.ts`.
- `packages/services/src/claude-cli/claudeCliDaftarModel.ts`: proses `claude` dan batas waktu. `getDaftarModel(segarkan?)` di `claudeCliService` dengan cache per versi binary.
- `packages/ui/src/claude-model-group/` (modul managed baru, `architecture:adopt`): hook `useClaudeCliModelGroup`. Grup tampil hanya saat sakelar nyala.
- `V4ComposerToolbar.tsx`: grup ditambahkan ke daftar model. Item Claude dikunci sampai T-209.
- Mockup `design/acuan/Fungu Model Claude Langganan.html`.
**Keputusan baru:** – (item Claude dikunci sampai T-209 karena pilihannya belum bisa dijalankan. Catat di KEPUTUSAN.md jika user ingin bisa dipilih lebih cepat.)
**Belum selesai / lanjut dari:** verifikasi di aplikasi berjalan. `dev-desktop-isolated.ps1` gagal dua kali: pertama port 5174 dipakai vite sisa (dihentikan, PID dari repo ini), kedua `tsup` host tidak selesai build sehingga Electron menunggu lalu keluar. Tampilan composer terang dan gelap belum dilihat. Screenshot mockup timeout, hanya dicek teksnya.
**Catatan untuk sesi berikutnya:**
- Tes: 81 hijau (9 berkas claude-cli). `tsc -b packages/ui --force` lolos.
- Ambil `claude` untuk fixture: id `request_id` harus `fungu-daftar-model`, kalau tidak balasan tidak dikenali.
- Proses `claude` di `getDaftarModel` mewarisi env dari host desktop. Cek `CLAUDE_CODE_*` di T-209.
- Balasan `initialize` memuat email dan organisasi. Jangan salin mentah ke log.

---

## 2026-11-16 · S-2026-11-16-claude-sakelar
**Task:** T-207 (done; model Claude di composer ditunda ke T-208)
**Yang dikerjakan:**
- Mockup `design/acuan/Fungu Langganan Claude.html` (empat kondisi, terang dan gelap, dicek lewat headless Chrome).
- Sakelar `claudeSubscriptionEnabled` di `AppSettings` (protocol dan validasi baca serta patch).
- Layanan RPC `IClaudeCliService` (kanal `claude-cli-service`) didaftarkan di Host lokal. Opsi `claudeCliService` di klien dan `main.tsx`.
- Kartu `claude-subscription-setting` di atas daftar provider Model: sakelar, status binary dan login, Login, Salin tautan, Batal, Cek ulang. Teks di en-US dan zh-CN.
- `tampilkanStatusClaudeCli` (murni, shared). Tes: 14 baru, 58 hijau (4 berkas claude-cli lama ikut jalan).
- `architecture-policy.yaml`: modul baru lewat adopt. `claude-cli-service` menambah `rpc`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** grup "Claude (langganan)" di composer (T-208) harus memeriksa `claudeSubscriptionEnabled`. Verifikasi di aplikasi berjalan: sakelar, status, Cek ulang, dan tema terang/gelap sudah diuji. Tombol Login, Salin tautan, dan Batal sudah diuji dengan config CLI kosong (`CLAUDE_CONFIG_DIR`), login CLI utama tidak tersentuh.
**Catatan untuk sesi berikutnya:**
- Ambil `claudeCliService` lewat `useServices()`. Nilainya undefined di web dan remote.
- `getView()` menjalankan `claude` tiga kali (batas 10 dtk). Panggil saat sakelar nyala atau saat Cek ulang.
- Tipe view ada di `@zcode/shared/claude-cli`. UI tidak boleh mengimpor `@zcode/services` (aturan `ui-implementation-import`).
- `tsc -b packages/desktop --force` punya 155 galat yang sudah ada sebelum T-207 (rootDir, `@zcode/ui/styles.css`, `zcodePluginSandbox`). Tidak ada di berkas yang diubah.

---




