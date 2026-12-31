# Pohon kanvas: kelompok bertingkat dan masuk ke cabang

Status: 2026-12-23 rancangan dan mockup [design/pohon-kanvas.html](../../design/pohon-kanvas.html)
disetujui user; **P1 dan P2 diimplementasikan** dan diuji di Fungu Dev. P3 belum dikerjakan.

## Masalah

User belum bisa mengganti Obsidian dengan Fungu karena dua hal:

1. Kedalaman kanvas terkunci dua tingkat (project → chat/draf/catatan). Tidak ada node untuk
   mengelompokkan task, catatan, atau project.
2. Project main-main tetap terlihat saat sedang mengerjakan project serius. Daftar fokus
   ([project-focus.md](../project-focus.md)) hanya satu untuk semua konteks, project/chat baru masuk
   otomatis tetapi harus dilepas satu per satu, **Nanti** hanya meredupkan, dan catatan bebas selalu
   tampil.

## Solusi

Satu mekanisme untuk keduanya:

- **Kelompok**: node bernama yang bisa berisi kelompok lain, project, chat, draf, dan catatan,
  sedalam yang user mau.
- **Masuk ke cabang**: kanvas hanya menggambar satu node beserta turunannya. Semua di luar cabang
  **tidak digambar**, bukan diredupkan.

"Kerja" dan "Main-main" cukup menjadi dua kelompok teratas; tidak ada konsep ruang/profil terpisah.

## Aturan pohon

1. Yang bisa punya anak: **kelompok** dan **project**. Chat, draf, dan catatan selalu daun.
2. Induk hanya susunan tampilan. Memindahkan chat tidak mengubah project, folder, atau worktree-nya.
   Chat yang diletakkan di luar project aslinya menampilkan nama project itu di node.
3. Induk bawaan (bila user belum memindahkan): chat dan draf → project-nya atau **Tanpa proyek**;
   project dan kelompok → akar.
4. Node tidak bisa dipindah ke dirinya sendiri atau ke turunannya.
5. Menghapus kelompok **tidak menghapus isinya**: anak naik ke induk kelompok itu. Ada **Urungkan**.
6. Daftar fokus tetap menentukan apa yang ada di kanvas. Project yang tidak difokuskan hilang beserta
   turunannya; susunannya tersimpan dan kembali saat difokuskan lagi. Chat yang project-nya tidak
   difokuskan tetap tersembunyi walau diletakkan di kelompok lain.
7. Induk yang datanya sudah tidak ada (project dihapus) diabaikan: anaknya tampil di akar supaya
   tidak hilang diam-diam.
8. Kelompok menampilkan jumlah chat seluruh turunannya. Isinya selalu tampil.

## Aturan cabang

1. Cabang yang bisa dimasuki: kelompok dan project. Node cabang itu sendiri tetap digambar.
2. Breadcrumb `Semua › Kerja › Klien A` ada di bawah HUD.
   Klik satu bagian untuk naik ke sana.
3. Cabang terakhir diingat setelah aplikasi ditutup. Kamera diingat per cabang.
4. Yang dibuat saat berada di cabang masuk ke cabang itu: kelompok, catatan, chat, dan project baru.
   Chat baru dari HUD memakai project terdekat di atas cabang; bila tidak ada, chat tanpa project
   tetapi induknya cabang itu.
   Untuk chat yang lahir dari [draf prompt](draft-prompt.md), aturan ini (dan "Chat baru di sini")
   berlaku saat drafnya pertama muncul; chat hasil kirim mewarisi induk, posisi, dan ukuran draf.
5. Chat di luar cabang yang **butuh user** hanya muncul sebagai penanda angka di samping breadcrumb.
   Chat yang berjalan atau belum dibaca tidak dihitung karena tidak menunggu tindakan.
6. Membuka chat luar cabang (penanda atau Ctrl+K) membuka chat di panel kanan tanpa mengubah cabang.
   Memilih project atau catatan luar cabang dari Ctrl+K berpindah ke cabang induknya.
7. Bila cabang aktif hilang (kelompok dihapus, project dilepas dari fokus), kanvas naik ke leluhur
   terdekat yang masih tampil.

## Tampilan gabungan

Status: disetujui user, diimplementasikan, dan diuji di Fungu Dev 2026-12-28. Kasusnya: dua project yang sedang dikerjakan ada di dua cabang berbeda,
dan user ingin hanya keduanya yang tampil, tanpa memindahkannya ke kelompok baru.

1. Centang beberapa node → **Tampilkan ini saja** di bar pilihan. Kanvas hanya menggambar node itu dan
   turunannya; induknya tidak digambar. Satu kelompok/project yang dicentang = masuk cabang biasa.
2. **Induk asli tidak berubah.** Tampilan gabungan hanya cara melihat.
3. Breadcrumb: `Semua › A × + B ×`. **×** melepas satu node dari tampilan, tombol **+** menambah
   kelompok/project lain. **+** juga ada di cabang biasa dan mengubahnya menjadi tampilan gabungan. Tersisa
   satu kelompok/project = cabang biasa; tersisa satu chat/draf/catatan = cabang induknya.
4. Node yang induknya juga ada di tampilan digambar di dalam induknya saja. Node yang sedang tidak ada
   (project lepas fokus) dilewati dan muncul lagi saat kembali. Bila semuanya tidak ada, tampil Semua.
5. Tiap node pilihan menjadi satu blok, disusun rapat dari atas ke bawah menurut urutan centang. Isi blok
   mempertahankan susunannya. Menyeret node pilihan hanya menggeser bloknya di tampilan gabungan
   (kunci posisi `combined|<kunci>`), posisinya di Semua tetap. Menyeret isi blok berlaku di semua tampilan.
   Memilih **Tampilkan ini saja** lagi selalu mulai dari susunan rapat.
6. Chat, project, kelompok, dan catatan baru yang tidak punya induk di dalam tampilan ikut ditambahkan ke
   tampilan itu; induknya tetap induk bawaan (akar, atau project chat itu).
7. Mengelompokkan node pilihan menggantinya dengan kelompok barunya; menghapus kelompok pilihan
   menggantinya dengan isinya. **Urungkan** mengembalikan tampilannya juga.
8. Naik atau keluar dari tampilan gabungan selalu ke **Semua**. Diingat setelah aplikasi ditutup, seperti cabang.

Disimpan sebagai satu nilai `branch` berbentuk `combined:["<kunci>",…]`; pembacanya `canvas-combined.ts`.

## Keluar cabang dengan tahan Esc

1. Tahan `Esc` 600 ms = keluar cabang, sama dengan `Alt+←` dan tombol panah di awal breadcrumb. Tombol itu
   menampilkan cincin yang terisi selama ditahan. Tekan singkat tidak keluar cabang.
2. Bila panel chat terbuka, tahan `Esc` menutup panel lebih dulu ([esc-panel-chat.md](esc-panel-chat.md));
   tahan sekali lagi untuk keluar cabang. Satu tahanan hanya melakukan satu aksi.
3. Menu, dialog, bar pilihan, editor nama/catatan, dan seretan memakai `Esc` lebih dulu.

## Interaksi

| Aksi | Perilaku |
| --- | --- |
| Tombol `⛶` di dalam node kelompok/project (saat hover atau terpilih), atau `Alt+→` | Masuk ke cabang. |
| Klik breadcrumb atau panah di awalnya, `Alt+←`, atau tahan `Esc` | Naik. |
| Seret node ke atas kelompok/project | Target disorot; lepas = pindah induk, dengan **Urungkan**. |
| Seret node ke tempat kosong | Mengubah posisi saja; turunannya ikut bergeser. |
| Klik kanan → **Pindahkan ke…** | Daftar tujuan yang bisa dicari; jalur tanpa seret. |
| Klik kanan latar/kelompok/project → **Kelompok baru** | Kelompok baru, nama langsung diedit. |
| `Tab` saat kelompok/project **terpilih** | Kelompok anak baru. |
| `Enter` saat kelompok **terpilih** | Kelompok saudara baru. |
| `F2` atau klik dua kali nama kelompok | Ganti nama. `Esc` membatalkan; kelompok baru tanpa nama dibuang. |

`Tab` hanya diambil alih bila node sudah dipilih. Tanpa pilihan, `Tab` tetap memindahkan fokus keyboard.
`Alt+←` tidak berlaku saat kursor ada di kotak teks, supaya tidak mengganggu pengetikan di chat.
Lipat/buka dihapus 2026-12-30 ([kanvas.md](kanvas.md) §Interaksi). `Enter` pada node lain tetap berarti buka/edit.

## Transisi cabang

Keluhan user 2026-12-23: masuk cabang terasa berkedip dan keluar cabang tidak enak, karena isi kanvas dan
kamera berganti dalam satu frame. Perpindahan sekarang satu gerakan kamera yang menyambung.

1. **Jangkar**: node cabang yang dimasuki/ditinggalkan mulai dari titik layar yang sama, lalu kamera
   meluncur ke tujuan. Bila cabang yang ditinggalkan tersembunyi (di luar tampilan), leluhur terdekat yang
   tampil menjadi jangkar. Tanpa jangkar (pindah ke cabang yang tidak berhubungan) hanya ada fade.
2. **Masuk** 280 ms, **keluar** 240 ms, melambat di akhir tanpa pantulan. Node yang hilang memudar 120 ms;
   node yang baru tampil muncul 160 ms.
3. Setelah keluar, cabang yang ditinggalkan disorot sekitar 1 detik.
4. Roda dan geser langsung mengambil alih dari posisi yang sedang terlihat. Klik tanpa geser hanya menahan
   sebentar, lalu kamera menyelesaikan perjalanannya. Perubahan kamera lain membelokkan gerakan.
5. `prefers-reduced-motion`: kamera langsung pindah dan isi kanvas fade 150 ms.

Pemiliknya `canvas-branch-transition.ts`. State kamera langsung berisi tujuan; gerakan hanya lapisan Web
Animations di atasnya, jadi node tidak dirender ulang per frame dan yang tersimpan selalu kamera tujuan.

```text
setBranch (store) ─▶ salin tampilan lama ─▶ React menggambar cabang baru ─▶ commit kamera tujuan
                                              └─▶ sebelum paint: animasi jangkar → tujuan + fade
```

## Mengelompokkan tanpa hafalan

Status: 2026-12-23. Klik kanan → Kelompok baru → Pindahkan ke… terlalu banyak langkah, dan gestur
`Ctrl`/`Shift` ([mockup pertama](../../design/kelompok-gestur-kanvas.html)) harus dihafal dulu. User
memilih [versi tanpa hafalan](../../design/kelompok-tanpa-hafalan.html): **pilihannya muncul di layar
saat dibutuhkan**, cukup dengan mouse.

| Aksi | Perilaku |
| --- | --- |
| Menyeret node | Dua zona muncul di bawah kanvas: **Jadikan kelompok baru** dan **Keluarkan dari …**. |
| Melepas chat/draf/catatan di atas chat/draf/catatan lain | Keduanya jadi kelompok baru di tempat node yang dijatuhi. |
| Mengarahkan mouse ke node | Centang muncul di tepi atasnya. Setelah satu dicentang, klik node lain menambah/mengurangi pilihan. |
| Ada yang dicentang | Bar **Tampilkan ini saja · Kelompokkan · Pindahkan ke… · Batal pilih**. Menyeret salah satunya membawa semuanya. |
| Alat **Buat kelompok** | Seret kotak mengelilingi node. Klik atau kotak kosong = kelompok kosong. Tombol HUD-nya dilepas 2026-12-23 ([kanvas-nyaman.md](kanvas-nyaman.md) Tahap 2); penggantinya **Kelompok** di bar bawah. |

Aturan:

1. Label di kursor menyebutkan hasilnya sebelum dilepas dan memakai rencana yang sama dengan aksinya
   (`planCanvasDrop`).
2. Kelompok baru lahir di induk terdekat yang memuat semua isinya, dengan nama langsung diedit. `Esc`
   membatalkan pengelompokan; nama kosong memakai "Kelompok baru".
3. **Keluarkan** menaikkan node satu tingkat. Satu **Urungkan** membatalkan seluruh aksi.
4. Bila induk dan turunannya sama-sama dipilih, hanya induknya yang dipindah.
5. Kelompok/project yang dilepas di atas chat hanya berubah posisi, supaya menggeser node besar tidak
   membuat kelompok tanpa sengaja.
6. Pilihan adalah state layar (`canvas-picks.ts`): tidak disimpan, terpisah dari node yang disorot, dan
   dilepas oleh `Esc` atau klik latar.

Jalan cepat opsional, tidak perlu diketahui untuk memakai semua fitur di atas: `Shift`+klik dan
`Shift`+seret latar memilih; `Ctrl`+seret latar mengelompokkan; `Ctrl`+seret node ke latar
mengeluarkannya; `Ctrl`+klik node mengirim pilihan ke sana (macOS: `Cmd`).

Diuji di Fungu Dev 2026-12-23 dengan input mouse: semua aksi di tabel dan jalan cepat `Ctrl`, `Esc` saat
memberi nama, **Urungkan** (induk dan posisi), seret banyak node, kelompok baru di dalam cabang, serta
`Esc` yang melepas pilihan sebelum menutup panel chat.

## Tata letak

- Pohon mendatar: tiap tingkat satu kolom ke kanan. Node tanpa posisi tersimpan diletakkan relatif
  terhadap posisi akhir induknya.
- Lebar project dan kelompok mengikuti namanya sendiri (170-300 px); tinggi kelompok 38, project 40.
  Jarak ke kolom anak 40 dari kelompok dan 32 dari project; antarsaudara 12, antarchat/draf 6,
  antarblok akar 26.
- **Chip** ([kanvas-nyaman.md](kanvas-nyaman.md) Tahap 4): project tanpa isi di dalam kelompok, tanpa
  ukuran tersimpan, dan bukan cabang aktif. Tinggi 26, mulai 7 px di bawah kelompok, jarak 6,
  maksimal 3 per baris dan 340 px (nama yang lebih panjang berakhir "…"). Anak lain mulai di kanan
  blok chip dan saudara di bawahnya mulai setelah blok itu. Chip berposisi tersimpan memakai
  posisinya tetapi tetap memesan slotnya.
- Chip tidak punya garis. Garis kelompok ke anak di kanan blok chip lurus sampai melewati blok
  sebelum membelok; anak yang diseret ke tempat lain memakai garis biasa.
- Menyeret node berinduk banyak menggeser posisi tersimpan turunannya dengan jarak yang sama.
- Pindah induk menghapus posisi tersimpan node itu supaya ia masuk ke susunan induk barunya.
- **Perubahan aturan catatan:** catatan yang punya induk ikut pohon dan ikut **Rapikan**. Catatan bebas
  tetap tidak dipindahkan. Posisi catatan yang ada sekarang dipertahankan sampai user menekan Rapikan.
- Kelompok tampil sebagai blok netral tanpa border dengan nama lebih besar, supaya terbaca sebagai
  judul bagian dan berbeda dari project (zaitun), chat (amber), dan catatan (kertas kuning).
- Menu kelompok punya baris warna (bawaan + merah, jingga, hijau, biru, ungu). Warna hanya menyepuh blok
  lembutnya, tetap tanpa border; gaya terpilih menang. Bisa di-**Urungkan**.

## Pemilik state dan penyimpanan

localStorage per perangkat (keputusan user 2026-12-23: belum perlu sinkron). Satu store baru
`packages/ui/src/project-sidebar/canvas/canvas-tree-store.ts`, satu-satunya penulis, kunci
`fungu-canvas-tree`, dengan sinkron antarjendela lewat event `storage` seperti store catatan.

```ts
interface CanvasGroup {
  id: string;
  scope: string; // Host, sama dengan storageScope tata letak
  name: string;
  color?: "red" | "orange" | "green" | "blue" | "purple"; // tidak ada/tak dikenal = bawaan
  createdAt: number;
}

interface CanvasTreeScope {
  parents: Record<string, string | null>; // kunci node → kunci induk; tidak ada = induk bawaan
  branch: string | null; // cabang aktif atau `combined:[…]`; null = Semua
}
```

- Kunci node memakai yang sudah ada (`projectKey`, `taskFocusKey`, `draft:<id>`, `note:<id>`) ditambah
  `group:<id>`.
- `CanvasNote.projectId` menjadi induk bawaan catatan, sama seperti project asli chat dan draf. Semua
  pemindahan hanya menulis `parents`, jadi data catatan lama tidak perlu dimigrasi.
- `branch` hanya dibaca saat jendela dibuka. Jendela lain tidak ikut berpindah cabang.
- Posisi dan ukuran tetap di `canvas-storage.ts`; kamera di sana menjadi per cabang.
- Tidak ada perubahan DB, protokol, Host, CLI, atau daftar fokus.

```text
readTree (Host) ─▶ applyCanvasProjectFocus ─┐
draf, catatan ──────────────────────────────┤
canvas-tree-store (kelompok, induk) ────────┼─▶ susun pohon ─▶ potong ke cabang ─▶ tata letak ─▶ kanvas
canvas-storage (posisi, kamera) ────────────┘                       └─▶ hitung "butuh kamu" di luar cabang
```

## Rencana

1. **P1 — pohon.** Store, kelompok, pindah induk (seret dan menu), tata letak bertingkat, lipat.
2. **P2 — cabang.** Masuk/naik, breadcrumb, isi baru masuk cabang, penanda luar cabang, Ctrl+K.
   Dua keluhan user terjawab di akhir tahap ini.
3. **P3 — catatan panjang.** Node yang membuka file `.md` di panel kanan. Spec terpisah.

## Bukan tujuan

- Sinkron antarperangkat, atau mengirim susunan pohon ke agen.
- Garis bebas antarnode, tag, dan kelompok di daftar sidebar atau mobile remote.

## Penerimaan

1. Kelompok di dalam kelompok minimal lima tingkat bisa dibuat dan bertahan setelah reload.
2. Project, chat, draf, dan catatan bisa dipindah ke kelompok lewat seret dan lewat **Pindahkan ke…**;
   **Urungkan** mengembalikan induk dan posisi. Project asli chat tidak berubah.
3. Node tidak bisa dipindah ke turunannya sendiri.
4. Menghapus kelompok menaikkan isinya satu tingkat; tidak ada chat, project, atau catatan yang hilang.
5. Di dalam cabang "Kerja", tidak ada node "Main-main" yang digambar, termasuk catatan dan chat yang
   sedang dibuka. Setelah reload, kanvas tetap di "Kerja".
6. Chat, project, kelompok, dan catatan baru yang dibuat di cabang muncul di cabang itu.
7. Penanda luar cabang hanya menghitung chat yang butuh user; mengkliknya tidak mengubah cabang.
8. Melepas fokus project lalu memfokuskannya lagi mengembalikan susunan turunannya.
9. Tanpa kelompok dan tanpa pemindahan, isi kanvas sama dengan sekarang.
10. Kelima aksi (masuk, naik, buat anak, buat saudara, ganti nama) bisa dilakukan dengan keyboard.
11. Saat masuk dan keluar cabang, node jangkar tidak meloncat; menggeser atau zoom di tengah gerakan
    langsung mengikuti tangan; pindah cabang beruntun berakhir di kamera yang benar.
12. Dua project dari cabang berbeda bisa ditampilkan berdua; induk dan posisinya di Semua tidak berubah,
    dan tampilan itu bertahan setelah reload.
13. Tahan `Esc` keluar satu cabang; dengan panel chat terbuka, tahanan pertama hanya menutup panel.
14. Tema terang dan gelap benar; `pnpm typecheck`, `pnpm lint`, dan `architecture:check --changed` lulus.
