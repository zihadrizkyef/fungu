# Design system Fungu

> **Status: fondasi, bukan final.** Token Fungu sudah dipakai penuh di Peta Proyek dan menu judul, tapi belum dipromosikan ke chat, Pengaturan, dan dialog upstream. Promosi itu ada di **T-180**. Dokumen ini adalah acuan saat menulis komponen Fungu, bukan klaim bahwa seluruh aplikasi sudah seragam.

## 1. Sumber kebenaran

| Yang dicari | Tempatnya | Catatan |
|---|---|---|
| Token asli (legacy) | `app/src/renderer/tema/dasar.css` | `--bg`, `--ink`, `--run`, `--dur`, `--font`, … hasil T-027 dari mockup `Fungu Node Tree.html` |
| Token produksi (satu sumber) | `packages/ui/src/fungu-theme.css` | **T-180**: seluruh token Fungu didefinisikan di `<html>`, lalu dipetakan ke token upstream `.theme-zai-*`; peta, chat, Pengaturan, dialog, dan kartu tool mewarisi nilai yang sama |
| Anatomi permukaan peta | `packages/ui/src/project-sidebar/workspace-map/map-theme.css` | Kelas `fungu-*` untuk kartu/pill/edge/toolbar; **tidak lagi** mendefinisikan warna sendiri (T-180) |
| Anatomi komponen lama | `app/src/renderer/kanvas/kanvas.css` | Sumber pill, badge, chip, pratinjau, dan edge |
| Acuan visual | `design/acuan/` | Mockup yang sudah disetujui user; aturan proyek: **mockup dulu, baru komponen** |
| Keputusan | `docs/KEPUTUSAN.md` | K-45 (tema ikut sistem), K-69 (bahasa), K-73 (UI milik Fungu), K-74 (kanvas legacy diport, bukan didesain ulang) |

Aturan penting dari K-74: **jangan mendesain ulang wajah Fungu**. Wajahnya sudah ada di kanvas legacy. Yang dikerjakan adalah mempromosikan nilainya ke permukaan lain lewat T-180.

## 2. Prinsip

1. **Ramah dan hangat, bukan "tech CLI".** Latar krem, teks cokelat tua, garis halus. Hindari gradien ungu/biru khas template AI, glassmorphism tanpa alasan, dan kartu tiga kolom dengan ikon di atasnya.
2. **Permukaan utama Fungu = `Operate` + `Explore`**, bukan `Decide/Learn`. Artinya: kepadatan dan kecepatan membaca status lebih penting daripada hero, tagline, atau papan statistik. Jangan pakai komposisi "hero + 3 kartu fitur" di kanvas maupun panel.
3. **Tema ikut sistem operasi** (K-45). Tidak ada tombol ganti tema. Di fork, upstream menaruh kelas `.dark` di `<html>`; palet gelap Fungu di-scope ke `.dark .fungu-map`, `.dark .fungu-map-frame`, `.dark .fungu-dialog-surface`. Mockup memakai `matchMedia('(prefers-color-scheme: dark)')`.
4. **Teks yang dilihat user pakai Bahasa Indonesia santai** (K-69). Nama token, kelas, dan komentar kode tetap Inggris.
5. **Token dulu, angka mentah kemudian.** Kalau suatu nilai sudah punya token, jangan tulis hex/lama langsung di komponen. Kalau belum ada, tambahkan token di satu tempat, bukan duplikat di tiga berkas.
6. **Warna bukan satu-satunya pembeda.** Status juga dibedakan bentuk (titik vs pill), teks, dan opasitas — supaya tetap terbaca saat warna direduksi atau di lingkungan kontras rendah.
7. **Gerak itu disiplin, bukan pertunjukan.** Lihat §6.

## 3. Token warna

### Permukaan dan teks

| Makna | Token fork | Token legacy | Terang | Gelap |
|---|---|---|---|---|
| Latar kanvas | `--fungu-bg` | `--bg` | `#faf7f2` | `#1e1e1e` |
| Titik grid | `--fungu-dot` | `--dot` | `#e3dbcd` | `#303030` |
| Panel / toolbar / menu | `--fungu-panel` | `--panel` | `#ffffff` | `#262626` |
| Panel sekunder, isian | `--fungu-panel2` | `--panel2` | `#fbf8f3` | `#2c2c2c` |
| Garis, border | `--fungu-line` | `--line` | `#ebe4d8` | `#3a3a3a` |
| Teks utama | `--fungu-ink` | `--ink` | `#2b2620` | `#e2e0dc` |
| Teks sekunder | `--fungu-soft` | `--soft` | `#7a7064` | `#a19d96` |
| Teks redup, petunjuk | `--fungu-faint` | `--faint` | `#b3a99b` | `#6d6a65` |
| Permukaan kartu | `--fungu-node` | `--node` | `#ffffff` | `#2a2a2d` |
| Garis edge | `--fungu-edge` | `--edge` | `#b8ad9d` | `#8a8782` |
| Latar hover | `--fungu-hover` | `--hover` | `#f4efe6` | `#333333` |
| Latar terpilih | `--fungu-sel` | `--sel` | `#efeafd` | `#3b3550` |
| Latar blok kode | — | `--kode` | `#f4efe6` | `#1f1f1f` |

### Status dan aksen

Nilainya **sama di terang dan gelap** supaya maknanya tidak berganti.

| Makna | Token fork | Token legacy | Nilai | Dipakai untuk |
|---|---|---|---|---|
| Jalan | `--fungu-run` | `--run` | `#34b27b` | status `jalan`, titik siap, meter kuota aman |
| Butuh kamu | `--fungu-ask` | `--ask` | `#e59a2e` | status butuh izin/pertanyaan, chat dibuka, bintang, fokus |
| Nunggu / idle | `--fungu-idle` | `--idle` | `#9a948b` | status `nunggu`, chat nganggur |
| Beres | `--fungu-done` | `--done` | `#5b9be0` | chat selesai, chip `✓ N` |
| Kendala | `--fungu-err` | `--err` | `#e2615a` | galat, aksi hapus, berkas hilang |
| Aksen | `--fungu-accent` | `--accent` | `#7c6cf0` | cincin pilih, filter aktif, tombol utama |
| Grup (netral) | `--fungu-group` | `WARNA_BAKU` | `#999999` | kartu akar/proyek/grup (T-189) |

### Peran utama: primary & secondary

Design system biasanya punya `primary` dan `secondary`. Sejak T-180 keduanya **benar-benar didefinisikan sebagai CSS custom property** di `fungu-theme.css` — tetap alias dari dua warna yang sudah ada, bukan warna baru:

| Peran | Alias | Nilai | Dipakai untuk |
|---|---|---|---|
| Primary — aksi | `--fungu-primary` | `#7c6cf0` (= `--fungu-accent`) | tombol utama, cincin pilih, filter aktif, tab aktif, isian terfokus |
| Secondary — identitas & perhatian | `--fungu-secondary` | `#e59a2e` (= `--fungu-ask`) | logo jamur, penanda "butuh kamu", Automations di menu judul, garis fokus, bintang |

Keduanya tidak berubah di tema gelap. **Warna status bukan primary/secondary** — `--fungu-run`, `--fungu-done`, `--fungu-err`, `--fungu-idle` tetap token semantik sendiri dan tidak boleh disubstitusi dengan primary/secondary. Amber memang dipakai bersama oleh secondary dan status "butuh kamu"; itu disengaja karena keduanya berarti "perlu perhatian", tapi jangan diperluas ke tujuan ketiga tanpa keputusan baru.

**Catatan amber:** di peta, amber = "butuh kamu" dan chat yang sedang dibuka. Di menu judul (T-229), amber = Automations. Kalau lapis 2 nanti memakai amber untuk tujuan ketiga, perlu aturan bersama dulu supaya tidak bentrok.

**Aturan warna (dari FORK.md + pola kanvas):**
- Pill teks dipakai untuk **semua** status, termasuk `beres` dan `ada kendala` (keputusan user di T-193, menggantikan catatan lama di FORK.md yang hanya memakai pill untuk status perlu ditindak). Chat `beres` redup `0,6` supaya tidak menyaingi chat aktif — itu pengganti "cukup titik warna". Draf tetap ditandai badge tersendiri, bukan pill status.
- Grup dan proyek memakai border netral. Ungu hanya untuk cincin saat dipilih; kalau tidak, peta penuh jadi ungu.
- `color-mix(in srgb, var(--c) X%, …)` dipakai untuk tint latar, hover ring, dan border halus. X yang lazim: 10 % (latar kartu), 12–14 % (chip/panel aktif), 16–22 % (hover), 25 % (nadi), 45 % (cincin pilih).

### Lapisan warna ala Material (diserap, tidak ditiru)

Material Design memisahkan **token primitif** (nilai mentah) → **token peran/semantik** (`surface`, `onSurface`, `primary`) → **token komponen**. Fungu memakai bentuk yang lebih sederhana: `--fungu-*` (peran) langsung memegang nilai, lalu komponen memakainya. Saat T-180 berjalan, pertahankan urutan ini:

```
nilai mentah (#faf7f2)  →  token peran (--fungu-bg)  →  kelas komponen (.fungu-card)
```

Jangan membalik urutannya. Material juga memakai *state layer* (lapisan transparan di atas warna dasar untuk hover/focus/pressed) — ini cocok dengan pola `color-mix()` Fungu dan lebih baik daripada mengganti warna dasar tiap state.

## 4. Tipografi

Font yang dipakai sekarang (legacy):

```css
--font: 'Segoe UI Variable Text', 'Segoe UI', system-ui, -apple-system, sans-serif;
--font-mono: 'Cascadia Mono', 'JetBrains Mono', ui-monospace, monospace;
```

Material menyarankan satu keluarga dengan peran (display/headline/title/body/label) dan sedikit ukuran. Fungu belum punya peran bernama, jadi ini **ukuran yang benar-benar terpakai** di `map-theme.css` — pakai yang paling dekat, jangan mengarang angka baru:

| Ukuran | Dipakai untuk |
|---|---|
| 10 px | waktu, petunjuk sangat kecil |
| 10,5 px | ringkasan akar, detail kartu, kbd, metadata menu |
| 11 px | path panel, legenda, keterangan popover |
| 11,5 px | caption pratinjau, isian panel, teks palet |
| 12 px | baris panel, isian rename, tombol popover |
| 12,5 px | item menu, tombol, chip, judul kartu task |
| 13 px | nama kartu, judul panel, judul palette |
| 14 px | nama akar, dasar body legacy |
| 15 px | judul toolbar |
| 18 px | judul keadaan kosong |

Aturan:
- Berat 700 untuk nama/judul dan angka penting; 600 untuk chip dan label; 400 untuk keterangan.
- Angka memakai `font-variant-numeric: tabular-nums` (kuota, hitungan, waktu).
- Nama panjang dipotong di tengah + tooltip, atau turun baris dan kartu ikut tumbuh — jangan melebar tanpa batas (K-43, T-192).

## 5. Radius, spasi, bayangan

Belum ada token bernama untuk ini — ini nilai yang terpakai. Saat menulis komponen baru, pakai nilai yang sudah ada di daftar.

| Kategori | Nilai terpakai |
|---|---|
| Radius | 4 (kbd), 5 (rename), 6 (ikon, toggle), 7 (item menu, kontrol), 8 (chip, panel, embedded), 9 (bar pilih), 10 (kartu, menu, kontrol), 12 (empty card, popover), 14 (root legacy, node popover), 99 (pill) |
| Spasi | 2, 3, 4, 6, 8, 10, 12, 14, 16 px — kelipatan 2, bukan skala 4/8dp penuh ala Material |
| Bayangan hover | `0 3px 8px color-mix(in srgb, var(--fungu-ink) 6%, transparent)` |
| Bayangan menu | `0 10px 28px rgb(0 0 0 / 18%)` |
| Bayangan kartu kosong | `0 10px 30px rgb(43 38 32 / 7%)` (gelap: hitam 50 %) |
| Bayangan popover node | `0 16px 40px rgb(43 38 32 / 16%)` (gelap: hitam 50 %) |

Material memakai skala bentuk dan elevasi berjenjang (bayangan di terang, permukaan lebih terang di gelap). Fungu memakai bayangan tipis dan tint hangat, jadi **jangan menambah level elevasi baru** hanya karena "kelihatan lebih dalam".

## 6. Gerak (motion)

### Nilai sekarang

| Token | Nilai | Dipakai untuk |
|---|---|---|
| `--fungu-dur` | `0.4s` | pindah posisi/ukuran kartu, panel geser, popover node, munculnya kartu |
| `--dur` (legacy) | `420ms` | transisi latar dan teks body |
| `--fungu-ease` | `cubic-bezier(0.65, 0, 0.35, 1)` | ease-in-out untuk pergerakan di layar |
| kustom | `0.12s ease-out` | menu kartu (T-229) |
| kustom | `0.15s` | opasitas ikon aksi, tooltip |
| kustom | `0.18s var(--fungu-ease)` | hover chip dan pil |
| kustom | `0.6s` | judul chat baru muncul (`fungu-title-reveal`) |
| kustom | `1.6s infinite` | nadi "butuh kamu" (`fungu-nadi`) |

### Aturan mengambil keputusan

Dari *emil-design-eng* — jawab berurutan sebelum menulis animasi:

1. **Perlu animasi?** Aksi yang dipakai ratusan kali sehari (palet Ctrl+K, keyboard shortcut, buka/tutup menu) → **tanpa animasi**. Gerakan pada aksi berulang terasa lambat dan memutus hubungan dengan tangan user.
2. **Tujuannya apa?** Valid: kontinuitas ruang, indikasi keadaan, umpan balik tekan, mencegah perubahan mendadak. Tidak valid: "biar kelihatan keren" apalagi kalau sering dilihat.
3. **Easing apa?** Masuk/keluar → `ease-out`. Pergerakan di layar → ease-in-out (`--fungu-ease`). Perubahan warna → `ease`. **Jangan `ease-in`** untuk UI — awalnya lambat dan terasa lesu.
4. **Berapa lama?** Tekan tombol 100–160 ms; tooltip/popover kecil 125–200 ms; dropdown 150–250 ms; modal/drawer 200–500 ms. Kebanyakan animasi UI sebaiknya < 300 ms; `--fungu-dur` 0,4 s khusus untuk pergerakan kartu/panel yang memang lebih besar.

Rincian yang gampang terlewat (sumber sama):
- Kasih umpan balik tekan: `transform: scale(0.97)` di `:active` untuk tombol yang bisa ditekan.
- **Jangan animasi dari `scale(0)`** — mulai dari `scale(0.95)` + `opacity: 0`.
- Popover tumbuh dari titik pemicu (`transform-origin: var(--transform-origin)`), **kecuali modal** yang tetap dari tengah.
- Memakai *transition* lebih baik daripada *keyframes* untuk elemen yang bisa berubah cepat: transition bisa dibelokkan di tengah jalan, keyframes mulai dari nol lagi.
- Gerakkan hanya `transform` dan `opacity` bila bisa. Jangan menganimasi `width`, `height`, `padding`, atau `margin` di elemen ramai — memicu layout dan paint tiap frame.
- **Kecuali drag dan scroll-zoom: ikuti mouse langsung, tanpa transisi** (K-09). Di peta: `.fungu-canvas[data-dragging="true"] .fungu-card, .fungu-edge { transition: none }`.
- `prefers-reduced-motion: reduce` mematikan gerakan posisi dan animasi. Untuk "butuh kamu", nyalakan cincin statis supaya status tetap terbaca.

Material Design sependapat soal `prefers-reduced-motion` dan memakai kurva "emphasized"/"standard" dengan durasi pendek untuk UI. Kurva Fungu sudah lebih lambat dan lembut; **jangan menukarnya dengan kurva Material** — cukup pinjam disiplin durasinya untuk mikro-interaksi.

## 7. Contoh pakai (potongan)

```css
.mykartu {
  border: 2px solid var(--c);
  border-radius: 10px;
  background: color-mix(in srgb, var(--c) 10%, var(--fungu-node));
  transition:
    left var(--fungu-dur) var(--fungu-ease),
    box-shadow 0.25s;
}
.mykartu:hover {
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--c) 22%, transparent);
}
@media (prefers-reduced-motion: reduce) {
  .mykartu { transition: none; }
}
```

Checklist sebelum menambah komponen Fungu:
- [ ] Mockup di `design/acuan/` sudah ditunjukkan ke user (aturan AGENTS.md).
- [ ] Memakai token `--fungu-*`, bukan hex baru.
- [ ] Teksnya Bahasa Indonesia santai (K-69).
- [ ] Terang dan gelap sama-sama kebaca; kontras teks ≥ 4,5:1 (≥ 3:1 untuk teks besar dan kontrol).
- [ ] Target klik cukup besar (± 30 px di peta, ≥ 44 px untuk layar sentuh).
- [ ] Ada `:hover`, `:focus-visible`, `:active`, dan keadaan `disabled`.
- [ ] Gerak punya tujuan, `< 300 ms` untuk mikro-interaksi, dan mati saat `prefers-reduced-motion`.
- [ ] Tidak menambah dependensi atau pustaka ikon baru.

## 8. Cakupan hari ini

| Permukaan | Status |
|---|---|
| Peta Proyek (kartu, edge, toolbar, menu, palet Ctrl+K, dialog, popover) | ✅ Token Fungu penuh, diwarisi dari `fungu-theme.css` |
| Title bar & menu judul | ✅ Gaya Fungu (T-198, T-229); token `plugin-node`/`idle-task` kini dipetakan ke amber/ungu Fungu |
| Chat, Pengaturan, dialog upstream, kartu tool, halaman sambutan | ✅ Sejak **T-180** mengikuti token Fungu lewat `html.theme-zai-*` di `fungu-theme.css` |
| Layar chat + Chat baru (header, balon, baris tool, draf) | ✅ Bentuk Fungu sejak **T-250** (`v4/fungu-chat.css`, mockup `Fungu Redesign - Layar Chat/Chat Baru.html`); tanpa token baru |
| Komposer + kartu izin/pertanyaan | ✅ Bentuk Fungu sejak **T-251** (`v4/fungu-composer.css`, mockup `Fungu Redesign - Komposer/Kartu Izin.html`); tanpa token baru — pill amber memakai kunci `map.status.attention` |
| Panel tinjau (tab samping, Git review, ringkasan perubahan) + Automations | ✅ Bentuk Fungu sejak **T-252** (`app-shell/fungu-review.css`, `settings/fungu-automations-skin.css`, mockup `Fungu Redesign - Panel Tinjau/Automations.html`); tanpa token baru |
| Kerangka panel halaman konfigurasi | ✅ **T-252**: `settings/fungu-panel-frame.css` — pasang `data-fungu-panel-page` di kolom halaman dan `data-fungu-panel-card` di kelompok isian (dipakai Automations edit; disiapkan untuk Pengaturan T-253) |
| Pengaturan: kerangka + Umum/Tampilan + Proyek & Arsip | ✅ Bentuk Fungu sejak **T-253** (`settings/fungu-settings-skin.css` di atas kerangka panel T-252, mockup `Fungu Redesign - Pengaturan/Proyek dan Arsip.html`); tema dikunci ikut sistem (`funguTheme()` di `useTheme.ts`, K-45); tanpa token baru |
| Pengaturan: Model & provider + Server MCP (+ daftar Skill/Plugin/Hook) | ✅ Bentuk Fungu sejak **T-254** (`settings/fungu-provider-mcp-skin.css`, mockup `Fungu Redesign - Model dan Provider/Server MCP.html`); titik status `StatusDot`/MCP memakai token `success/warning/destructive` (= `--fungu-run/ask/err`); tanpa token baru |

## 9. Utang yang sudah diketahui

1. **Selesai di T-180:** fork sekarang punya satu sumber token, `packages/ui/src/fungu-theme.css`. `app/src/renderer/tema/dasar.css` tetap ada hanya untuk paket `fungulegacy` (branch legacy) dan bukan dipakai aplikasi fork.
2. Belum ada token bernama untuk radius, spasi, bayangan, dan skala tipografi. Tabel di §4–§5 hanya mendokumentasikan nilai yang terpakai; `--fungu-radius` dan `--fungu-dur` sudah ada, yang lain menyusul.
3. Belum ada uji kontras otomatis dan belum ada pustaka komponen Fungu yang dipakai lintas permukaan.
4. Warna merek provider (mis. `#d97757` Claude, `#4099ff` Z.ai) dan palet data (Mermaid/Shiki/grafik) sengaja dibiarkan — bukan token tema.
5. `design-md` (spesifikasi token ala Google/DTCG) dan `popular-web-designs` tidak dipakai di sini: keluaran yang diminta adalah acuan tim, bukan berkas token mesin atau tiruan merek lain.

## 10. Rujukan

- Aturan proyek: `AGENTS.md`, `docs/FORK.md` § warna, `docs/KEPUTUSAN.md` K-45/K-69/K-73/K-74, `design/README.md`.
- Proses desain: skill `claude-design` (surface-first, anti-slop, verifikasi artefak).
- Detail interaksi dan gerak: skill `emil-design-eng` (framework keputusan animasi, easing, state tekan, reduced motion).
- Prinsip umum: Material Design 3 — hierarki token primitif→peran→komponen, *state layer*, skala tipe per peran, grid spasi, target sentuh, kontras, dan `prefers-reduced-motion`. Nilai warna dan kurva Fungu tetap milik Fungu.
