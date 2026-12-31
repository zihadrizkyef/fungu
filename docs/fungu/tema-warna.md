# Tema warna Fungu: palet hangat amber-krem pengganti identitas warna ZCode

> 2026-12-27: kolom **Dark** di dokumen ini digantikan palet Hutan di [gaya-racikan.md](gaya-racikan.md),
> termasuk `--color-primary` yang kini memakai warna brand di tema gelap. Tema terang tetap berlaku.

## Tujuan

- Fungu tidak lagi tampil dengan warna khas ZCode (abu-abu dingin + brand sky, atau hitam/putih monokrom). Identitas warnanya kini hangat: amber, krem, dan coklat gelap, diambil dari ikon jamur Fungu yang pertama (ikonnya diganti 2026-12-31, palet ini tidak berubah).
- Satu sumber kebenaran token tetap `packages/ui/src/styles.css`; dokumen ini menetapkan nilai dan batasnya. DESIGN.md merujuk dokumen ini untuk bagian warna.

## Palet Fungu

Sumber warna: ikon jamur Fungu (commit `c8ea827b`) — topi amber `#e59a2e`, garis amber gelap `#b86f0c`, badge coklat gelap `#2b2620`, batang krem `#faf7f2`.

| Peran | Token | Light (zai-light / default terang) | Dark (zai-dark) |
| --- | --- | --- | --- |
| Brand | `--color-brand` | `#b86f0c` (amber gelap ikon) | `#e59a2e` (amber topi jamur) |
| Resize handle | `--color-resize-handle` | `#b86f0c` | `#e59a2e` |
| Background | `--color-background` | `#faf7f2` (krem ikon) | `#1e1a16` (gelap hangat) |
| Background win-alt (title bar Windows) | `--color-background-win-alt` | `#f1ece5` | `#2b2620` (warna badge ikon) |
| Accent surface | `--color-accent` | `#f7ecd4` | `#2e2414` |
| Unread (admission) | `--color-workspace-admission-unread` | `#b86f0c` | `#e59a2e` |
| Terminal selection | `--color-terminal-selection` | amber 22% | amber 26% |

Selain token di atas: seluruh skala `--color-neutral-*` dioverride di blok `@theme` dengan skala **stone** Tailwind (warm gray, 50 `#fafaf9` … 950 `#0c0a09`), sehingga border, hover, teks, dan semua campuran `color-mix` ikut hangat di keempat scope tema. Permukaan netral yang hardcode di scope zai (tab, menu, tooltip, tag, header, panel, sidebar, card, input) diganti nilai hangat yang setara terangnya (`#f0f0f0` → `#f1eee9`, `#e6e6e6` → `#e7e3dc`, `#202020` → `#241f1a`, `#2b2b2b` → `#2b2620`, `#363636` → `#352e26`).

## Batas perubahan

- Diganti: nilai token brand/accent/background di empat scope (`:root` bawaan, `.dark`, `.theme-zai-light`, `.theme-zai-dark`), skala neutral, selection terminal, aksen link yang memakai class sky hardcoded (`McpServerList`, `McpSettingsSection`, `ComputerUseSection`), dot unread grouped task (`bg-brand`), palet hero login/open-workspace (`openWorkspacePageThemeHero.tsx`), fallback `--color-brand` untuk plugin webview (`pluginUiStyleVariables.ts`).
- Tidak diganti:
  - Nama di kode: class `theme-zai-*`, type `Theme`, opsi settings (aturan fork — nama upstream tetap).
  - Warna fungsional/kategorikal: ANSI terminal, git/diff, success/warning/destructive, node graph (file/skill/session/plugin/…), badge jenis komponen settings, banner tier Coding Plan, palet feedback/subagent, Highspeed (violet), voice input sky, badge tier berbayar plugin.
  - Tombol `--color-primary` tetap hitam (terang) / putih (gelap); brand tetap dipakai hemat sesuai DESIGN.md.

## Implementasi

- `packages/ui/src/styles.css` — override skala neutral di `@theme` + swap hex di 4 scope, dengan komentar `Fungu:` penunjuk ke dokumen ini.
- `packages/ui/src/project-sidebar/grouped/task-row.tsx` — dot unread memakai `bg-brand` karena brand kini amber stabil di semua tema (alasan lama "brand monokrom" tidak berlaku lagi).
- `packages/ui/src/openWorkspacePageThemeHero.tsx` — gradasi hero per tema diganti palet hangat.
- `DESIGN.md` — deskripsi brand, resize handle, unread, dan identitas hangat dirujuk ke dokumen ini.

## Skenario uji

1. Tema gelap (default): background utama `#1e1a16`, title bar Windows `#2b2620`, tombol kirim/fokus ring amber `#e59a2e`; seleksi teks di terminal berwarna amber transparan, bukan biru.
2. Tema terang: background krem `#faf7f2`, brand/link amber gelap `#b86f0c`; tidak ada lagi permukaan abu-abu dingin yang tampak kebiruan di samping krem.
3. Halaman login/open workspace: gradasi hero krem-amber di tema terang, coklat-amber di tema gelap, mengikuti tema yang dipilih.
4. Titik unread di daftar tugas (normal dan grouped) sama warnanya (amber), karena keduanya kini mengikuti token brand.
5. Warna fungsional tidak berubah: diff hijau/merah, ANSI terminal, node graph, badge SSH/WSL/Docker tetap seperti sebelumnya.
