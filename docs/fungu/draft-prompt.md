# Draf prompt

Status: **2026-12-31: draf hidup langsung di composer** (Keputusan 11–15). Menggantikan flow kartu
baca + Simpan draf + Jalankan (2026-12-09 s.d. 2026-12-18, lihat riwayat git berkas ini).

## Definisi

**Draf** = prompt untuk chat baru yang belum dikirim. Isi composer chat baru **adalah** draf itu;
tidak ada salinan kedua. Draf menjadi chat hanya ketika user mengirimnya. Sebelum itu Host, CLI,
mesin luar, dan kuota tidak tersentuh. Satu project bisa punya banyak draf.

## Alur

| Aksi | Hasil |
| --- | --- |
| `+` di project, **Chat baru** (HUD, menu, pintasan, palet) | Composer kosong untuk project itu. **Belum ada node.** |
| Mulai mengetik atau menambah lampiran | Node draf putus-putus muncul di project itu; semua perubahan tersimpan otomatis |
| Klik node draf (atau Enter/Space, atau baris draf di sidebar) | Panel chat terbuka, composer berisi teks, mention, dan lampiran draf itu. Node tetap draf dan ditandai aktif |
| Pindah ke chat/draf lain, `+` lagi, reload, tutup app | Draf lama tetap ada dengan isi terakhir |
| Teks **dan** lampiran dikosongkan | Node hilang. Mengetik lagi di composer yang sama memunculkan draf yang sama (id sama) |
| Kirim | Node draf **berubah menjadi** node chat di tempat yang sama, dengan animasi |
| Kirim gagal/ditolak | Node tetap draf dan isinya utuh |
| Klik kanan node → **Hapus** | Draf hilang, toast **Urungkan**. Bila sedang terbuka, composer ikut kosong; Urungkan mengembalikan node |

Tidak ada lagi: tombol **Simpan draf**, pintasan `Ctrl/Cmd+Shift+Enter`, kartu baca, menu **Baca**
dan **Jalankan**.

## Kepemilikan data

```text
 editor (Lexical) ──350 ms / flush──► persistV4ComposerDraft(root, draftId)
                                             │
 lampiran composer ──path──────────►  promptDraftStore  ◄── kanvas (baca, hapus, urungkan)
                                             │
                              kirim: sending(draftId) ─► linkSession(draftId, sessionId)
                                             │
                    task sessionId muncul di tree ─► settle: draf dihapus, tempatnya diwarisi chat
```

- `promptDraftStore` satu-satunya pemilik isi draf chat baru. `composerDraftStore` untuk scope root
  (`V4_DRAFT_SCOPE_ROOT` dengan `ComposerScope`) hanya **adaptor** yang membaca/menulis store itu.
  Scope sesi dan scope edit tidak berubah.
- **Draf aktif per scope**: peta `composerScopeKey → draftId`, persisten. `draftId` dipesan saat
  composer kosong dibuka dan baru menjadi record ketika ada isi. "Chat baru" memesan id baru; klik
  node menunjuk id yang ada.
- **Setiap penulis membawa `draftId` yang ditangkap saat composer dibuka**, tidak pernah membaca
  "yang aktif sekarang". Tanpa ini, simpan tertunda atau pembacaan lampiran yang selesai terlambat
  menimpa draf yang baru dibuka dengan isi draf sebelumnya.
- **Pindah draf/chat baru melakukan flush editor secara sinkron lebih dulu**, lalu mengganti yang aktif.
- Lampiran tetap rujukan path (`capturePromptDraftAttachments`), tanpa byte di localStorage. Lampiran
  yang tidak bisa diberi path tetap ada di composer selama sesi itu tetapi tidak ikut tersimpan;
  tidak ada toast. Membuka draf selalu mengganti lampiran composer, termasuk menjadi kosong.
- Draf boleh hanya berisi lampiran; judul node = nama berkas pertama.
- Mode/model/plan ikut tersimpan bersama draf (dibawa `V4ComposerDraft` yang sudah ada).
- Data lama: draf di `fungu-prompt-drafts` tetap terbaca; teks root composer versi lama diambil
  sekali menjadi draf, lalu kunci lamanya tidak dibaca lagi.
- Kunci localStorage: `fungu-prompt-drafts`, dan peta aktif di `fungu-active-prompt-drafts`.
  Jendela lain ikut lewat event `storage` tanpa menulis balik.
- Tidak ada perubahan DB, protokol, Host, CLI, atau mesin luar.

## Mengirim

1. Saat submit, draf ditandai `sending` (memori). Composer kosong secara optimistis, tetapi penulisan
   teks kosong dari transaksi submit **tidak** menghapus record.
2. Submit gagal: tanda dilepas, draf kembali biasa.
3. `promoteComposerDraft(sessionId)`: record menyimpan `sessionId`. Id aktif scope dilepas sehingga
   chat baru berikutnya mendapat id baru. Teks yang diketik sesudah submit milik sesi baru.
4. Saat task dengan sesi itu ada di tree (tree penuh, bukan hanya yang difokuskan), record dihapus dan
   chat mewarisi induk kanvas, posisi, dan ukuran `draft:<id>`. Berlaku juga setelah reload.
5. Selama `sending`, draf tidak bisa dibuka atau dihapus. Draf tertaut yang chat-nya tidak pernah
   muncul tetap bisa dihapus; membukanya membuka sesi tersebut.

"Chat baru di sini" pada kelompok: permintaan induk dipakai saat **draf** pertama muncul, lalu
diwarisi chat. Bila chat muncul tanpa pernah ada draf (kirim sebelum tersimpan), aturan lama berlaku.

## Animasi draf → chat

Lapisan yang sama dengan [animasi.md](animasi.md) §Kanvas (`canvas-motion.ts`), tanpa state React baru.

- Node chat **tidak** memakai animasi masuk dan node draf **tidak** memudar keluar; keduanya dibaca
  sebagai satu node yang berubah. Garis ke induk tidak berkedip.
- Urutan 720 ms: node mengerut sedikit (`scale` 0.94) sementara garis putus-putus menjadi solid dan
  warna project mengisi node, lalu memegas ke ukuran penuh sambil kembali ke warna chat biasa, dengan
  beberapa spora kecil beterbangan dari tepi atasnya. Teks judul tidak melompat.
- Bila urutan kolom berubah, node bergeser dari tempat drafnya, bukan muncul di tempat baru.
- Animasi ditahan di wujud draf sampai frame berjalan lancar (maks. 600 ms), karena panel chat dipasang
  pada saat yang sama dan membuat awal animasinya terlewat.
- Hanya untuk pengiriman yang terjadi saat kanvas terbuka; membuka kanvas/reload tidak memutarnya.
- `prefers-reduced-motion`: hanya crossfade 200 ms, tanpa skala dan spora.

## Bukan tujuan

- Menjadwalkan draf berjalan otomatis; draf untuk menyambung chat yang sudah ada; sinkron draf antar
  laptop.

## Penerimaan

1. `+` di project A: composer kosong, tidak ada node baru. Ketik: node draf muncul di bawah A.
2. `+` lagi di A, tulis teks lain: dua node, isi masing-masing benar.
3. Ketik di draf 1 lalu **segera** (< 350 ms) klik draf 2, dan sebaliknya: tidak ada isi yang tertukar
   atau hilang.
4. Klik draf dari chat yang sedang berjalan: composer berisi draf itu; chat tetap berjalan.
5. Reload: semua draf ada dengan isi terakhir. Composer bisa kembali kosong; klik node untuk membukanya lagi.
6. Kosongkan teks: node hilang; ketik lagi: node muncul lagi.
7. Draf bergambar: pindah lalu kembali, thumbnail muncul lagi. Draf tanpa lampiran tidak mewarisi
   lampiran draf sebelumnya.
8. Kirim: satu node berubah jadi chat di tempat yang sama dengan animasi, tidak pernah tampil ganda
   dan tidak pernah hilang sekejap. Draf di dalam kelompok tetap di kelompok itu.
9. Hapus draf yang sedang terbuka: composer kosong; Urungkan mengembalikan node dan isinya.
10. Menu klik kanan draf tidak berisi Baca/Jalankan; tombol Simpan draf tidak ada.
11. Tema terang dan gelap terbaca; Tab + Enter/Space membuka draf.

## Keputusan

1. Lampiran disimpan sebagai rujukan path; tidak ada byte di localStorage.
2. Draf per perangkat.
3. Tidak ada "jalankan langsung" dari kanvas; selalu kirim lewat composer.
4. Draf tanpa project boleh, menempel ke node **Tanpa proyek**.
5. Gambar dari draf dipulihkan sebagai thumbnail lewat `fileService.readMediaPreview` (batas 8 MiB);
   video tetap ikon (butuh URL streaming Host).
6. Keputusan 6–10 (kartu baca, 2026-12-09 s.d. 2026-12-18) dicabut oleh Keputusan 11.
11. **2026-12-31, permintaan user**: klik node draf langsung membuka composer dan tetap berstatus draf
    sampai dikirim. Kartu baca dihapus karena membaca dan mengedit kini di composer.
12. `+` tidak langsung membuat node; klik yang tidak jadi tidak boleh meninggalkan node kosong.
13. Simpan draf dihapus karena semuanya tersimpan otomatis.
14. Satu pemilik data dengan adaptor, bukan dua store yang disinkronkan.
15. Perubahan draf menjadi chat dianimasikan (permintaan user).
