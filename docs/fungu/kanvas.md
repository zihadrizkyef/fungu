# Kanvas: panel kiri Fungu sebagai kanvas gaya Obsidian

> **Status (2026-12-01): P1 selesai, sebagian P2/P3, dan kanvas jadi lapisan utama jendela.**
> Sejak 2026-12-06 kanvas bukan lagi isi panel sidebar: Shell merendernya sebagai lapisan dasar
> (`absolute`) dan **tidak menampilkan side panel kiri** di layar utama Fungu. Title bar memakai
> avatar menu profil bawaan ZCode + teks "Fungu"; toggle sidebar dan panah back/forward dihapus.
> HUD mengambang tetap menjadi chrome kanvas: Chat baru dan Cari (2026-12-23); pengaturan ada
> di tombol gear pojok kiri bawah kanvas. **Tambah project dihapus dari kanvas 2026-12-13** (tombol
> HUD dan item menu latar), karena membuat project bukan aksi kanvas; jalurnya tetap ada di daftar
> sidebar dan dialog Fokus. Menu ganti tampilan di HUD **dihapus 2026-12-04**, dan nilai
> tampilan `Canvas` di sidebar **dihapus 2026-12-06** karena kanvas adalah tampilan utama Fungu.
> Sudah dicoba di Fungu Dev.
> Dua keputusan utama sudah dipilih user: kanvas di panel kiri lebar, dan isinya hanya chat yang
> difokuskan. Sudah ada: view `Canvas`, node/garis dari tree fokus, klik chat membuka chat,
> seleksi project + redup, seret node, **resize node dengan mouse** (seret tepi/sudut,
> 2026-12-02), pan/zoom/fit, `Rapikan` (reset posisi),
> tombol **+** di node project untuk chat baru (opsi A, 2026-12-01), **klik kanan node chat**
> untuk menu **Selesaikan chat** + **Urungkan**, **Ganti nama**, dan **Arsipkan chat**
> (2026-12-02; tombol `⋯` dihapus 2026-12-03), ikon
> **worktree** pada node chat yang berjalan di worktree (2026-12-02), serta posisi/kamera
> tersimpan per workspace. Bedanya dengan tombol **Chat baru** di HUD: HUD
> membuat chat tanpa proyek, sedangkan **+** di node langsung mengikat chat ke project node itu.
> Belum ada: rename inline, salin ID, klik dua kali latar, Ctrl+K, culling, dan
> keputusan mobile remote (P4).
> Prototipe interaktif: [design/kanvas-sidebar.html](../../design/kanvas-sidebar.html)
> Basis: Fungu v4.0.0 (ZCode v4). Sidebar sekarang adalah daftar **Fokus**
> ([docs/project-focus.md](../project-focus.md)); kanvas Fungu lama di branch arsip **tidak** dipulihkan
> karena model datanya berbeda.

## Tujuan

- Panel kiri bisa menampilkan project dan chat sebagai **node di kanvas**: node project, node chat,
  dan garis berpanah dari project ke chat-nya.
- Klik node chat membuka chat di area kanan. Klik node project menyorot chat-nya. Klik dua kali
  project hanya memilihnya.
- Terasa seperti Obsidian Canvas: latar titik, node berwarna dengan garis tepi, garis melengkung,
  geser latar, zoom, dan node bisa diseret.
- Semua data tetap milik upstream (project, task, fokus, aktivitas). Tidak ada perubahan DB,
  protokol, Host, atau CLI.

## Bukan tujuan

- Mengganti area chat, composer, atau halaman pengaturan.
- Memport kode kanvas Fungu lama (`app/src/renderer/kanvas/`) atau model `node`/`sesi` lama.
- Menghapus kode tampilan daftar upstream (Per project, Per grup, Terbaru, Belum dibaca). **Kanvas
  adalah satu-satunya tampilan yang dipakai di Fungu sejak 2026-12-04**; kode tampilan daftar tetap
  ada untuk sinkron upstream, tetapi tidak diekspos dari kanvas (menu tampilan HUD dihapus).

## Keputusan

1. **Tempat (disetujui user 2026-11-30; diubah user 2026-12-04 dan 2026-12-06):** kanvas adalah
   **lapisan utama jendela**, bukan lagi isi panel sidebar. Shell merendernya sebagai permukaan dasar
   (`absolute`) sehingga kanvas tetap tampil walau sidebar ditutup. Panel chat menjadi **kartu
   mengambang di kanan**: lebar awal **30% lebar jendela**, bisa ditarik dari tepi kirinya (min 360 px,
   maks 70% jendela), lebarnya disimpan, dan kartunya diberi **margin 12 px di atas, kanan, dan bawah**.
   Tepi atas kartu dimulai di bawah toolbar app (`--fungu-app-toolbar-height`, 40 px + margin),
   jadi tidak tertutup tombol jendela. **Tidak ada side panel kiri** di layar utama Fungu; sidebar tidak dirender,
   dan title bar memakai avatar menu profil bawaan ZCode + teks "Fungu" (tanpa toggle sidebar atau
   panah back/forward). HUD tetap menjadi chrome utama kanvas. Di jendela sempit, klik project akan
   memfokuskan (fit) subtree project.
2. **Isi (disetujui user 2026-11-30; diperketat 2026-12-13):** kanvas menampilkan **daftar fokus**:
   project hanya bila difokuskan, chat hanya bila difokuskan **dan** project-nya difokuskan (chat
   tanpa project mengikuti aturan fokus chat). Node **Tanpa proyek** menjadi tempat chat tanpa
   project yang difokuskan. Ini menjaga arti tombol **Selesai** (keluar fokus) tetap sama.
   **Kanvas lebih ketat daripada sidebar**: sidebar masih menampilkan chat yang sedang dibuka
   beserta project pemiliknya (`docs/project-focus.md` aturan 1–2), sedangkan kanvas menyembunyikan
   keduanya bila project-nya tidak difokuskan — sebelumnya chat terbuka menahan node project
   tidak-fokus tetap tergambar. Chat yang project-nya sudah dihapus tidak bisa difokuskan, jadi
   tetap tampil di node **Tanpa proyek** seperti sebelumnya.
3. **Tanpa akar sintetis (diubah user 2026-12-08):** tidak ada node akar **"Semua proyek"**.
   Setiap node project (dan node **Tanpa proyek**) langsung menjadi akar kolom chat-nya.
4. **Tata letak (default):** otomatis saat pertama dibuka (project → chat). Setelah user
   menyeret atau me-resize node, posisi/ukuran itu yang dipakai; tombol **Rapikan tata letak**
   mengembalikan posisi dan ukuran ke otomatis.
5. **Warna (default):** otomatis menurut jenis dan status — belum ada pemilih warna manual seperti
   palet Obsidian. Project zaitun, chat amber; status tampil sebagai titik/border.
6. **Garis:** hanya relasi struktur: induk → anak (kelompok, project, chat; lihat
   [pohon-kanvas.md](pohon-kanvas.md)). Tidak ada garis antar-chat.

## Pemetaan data

| Kanvas | Sumber upstream | Catatan |
| --- | --- | --- |
| Node project | `VirtualProject` dari `useProjectDirectory()` | Kunci `projectKey` = `[hostId, projectId]`. Nama, pin, folder, status online. |
| Node chat | `ProjectTask` yang lolos `applyCanvasProjectFocus` | Kunci `taskFocusKey` = `[hostId, workspaceKey, taskId]`. Judul, status, unread, draf. |
| Isi kanvas | `preferences.focusedProjects` / `focusedTasks` | Project harus difokuskan; chat yang sedang dibuka tidak menarik project tidak-fokus ke kanvas (`applyCanvasProjectFocus` di `focus.ts`). |
| Jumlah di node project | Jumlah chat yang tampil di kanvas | Bukan jumlah seluruh chat project. |
| Status node | Sinyal aktivitas yang sudah dipakai sidebar | `running` (berjalan), `attention` (butuh kamu), `draft`, `idle`, unread. Tidak ada status baru. |
| "Selesai" | `setTaskFocused(false)` | Node hilang dari kanvas + toast **Urungkan**. Bukan arsip. |
| Project remote | `VirtualProject.hostId` / `directory.hosts` | Node tetap satu; beri badge perangkat dan buka lewat jalur remote yang sudah ada. |
| Arsip/beres | `task.archived` dan aturan fokus | Tidak digambar (sama seperti sidebar). |
| "Arsipkan chat" | `mutateProjectTask({ kind: "archive" })` | Jalur yang sama dengan baris sidebar (`useProjectTaskActions`); node hilang dan sesi pindah ke tampilan Arsip. |
| Penanda worktree | `ProjectTask.worktreeRoot` | Node chat yang berjalan di worktree menampilkan ikon `GitBranch`; tooltip dan `aria-label` memakai `formatWorktreeLabel` / `taskList.managedWorktreeLabel`. Sumbernya sama dengan baris sidebar dan header sesi. |

**Yang disimpan Fungu (bukan upstream):** posisi node yang diseret, **ukuran node yang di-resize**,
dan kamera. Tempatnya `localStorage`, satu state per **scope panel proyek (Host)**,
misalnya `fungu:project-sidebar:canvas:v2:local` atau `fungu:project-sidebar:canvas:v2:host:<hostId>`,
berisi `{ positions, sizes, camera, branchCameras }` (`collapsed` dari versi lama diabaikan). Scope-nya bukan workspace aktif: tombol **+**
membuka tab workspace folder proyek, dan kunci per path membuat kanvas memuat state lain lalu
fit/restore kamera — terlihat sebagai viewport bergeser setiap kali **+** diklik (bug 2026-12-02).
Kunci lama `fungu:project-sidebar:canvas:v1:<workspacePath>` dibaca sekali untuk memindahkan
posisi/ukuran; kamera lamanya dibuang karena justru sumber pergeseran itu.
Kunci posisi/ukuran memakai `projectKey`/`taskFocusKey`, bukan id mentah, supaya aman untuk remote.
Tidak ada kolom baru di tabel upstream.

## Interaksi

### Tombol di node project dan kelompok (2026-12-30)

Masalah: user yang ingin membuat chat sering mengklik panah "Masuk ke cabang". Panah itu selalu terlihat di
ujung kanan, sedangkan `+` baru muncul saat hover dan menutupi akhir nama. Dipilih user dari
[mockup](../../design/kanvas-tombol-tambah.html) (opsi A):

```
[ Nama project     3  ⛶ ]─(+)──▶ chat
                      │    └ luar node, selalu terlihat: chat baru
                      └ dalam node, saat hover/terpilih/fokus: masuk ke cabang
```

- Di luar node = menambah isi; di dalam node = tindakan pada node itu. Kelompok tidak punya `+`.
- Ikon masuk cabang bukan panah lagi, supaya tidak terbaca sebagai "lanjutkan/buat cabang". Menu klik kanan memakai
  ikon yang sama.
- `+` tidak boleh transparan dan diberi celah 3 px sewarna kanvas: tali yang tembus di baliknya membuat
  gambar `+` sulit dibaca (keluhan user 2026-12-30 pada 4.6.0).
- Jumlah chat hanya penanda, bukan tombol, dan tidak tampil bila 0.
- Kolom chat berjarak 52 px dari project supaya `+` dan panah garis muat pada zoom 50% ke atas.

| Aksi | Perilaku |
| --- | --- |
| Klik node chat | Buka chat di area kanan; node itu menjadi satu-satunya penanda sesi aktif. Chat terakhir di workspace lain tetap tersimpan di store tetapi tidak ikut menyala; bila chat room tanpa sesi (draf), tidak ada node chat yang menyala; yang menyala node draf yang isinya ada di composer. |
| Klik node project/kelompok | Sorot node itu saja; node, garis, dan chat lain tidak diredupkan (2026-12-23, [kanvas-nyaman.md](kanvas-nyaman.md) Tahap 2). Klik lagi melepas. |
| Klik tombol **+** di node project | Buat chat baru **langsung di project itu**: draf teks terbuka di area kanan dengan chip project sudah terisi, tanpa memilih project lagi. Sejak 2026-12-30 tombol **selalu terlihat** dan **padat** (lebih terang saat hover/terpilih/fokus) di **luar tepi kanan** node, di pangkal garis ke chat; pada chip project kosong tetap di dalam chip. Node **Tanpa proyek** punya tombol yang sama. 2026-12-06: setelah **+** tidak ada node chat yang solid—chat yang tadi dibuka berhenti menyala begitu chat room menampilkan draf kosong, karena pilihan chat tidak lagi disimpan terpisah dari sesi aktif. 2026-12-28: composer **langsung fokus** setelah **+**, baik panel chat semula tertutup maupun sudah terbuka (termasuk di draf yang sama); mengetik tidak butuh klik lagi. HP/layar sentuh sempit tetap tidak difokuskan otomatis. |
| Klik dua kali project | Memilih node itu saja. Lipat/buka isi dihapus 2026-12-30 atas permintaan user: isi selalu tampil; untuk menyempitkan tampilan pakai **Masuk ke cabang** atau **Lepas fokus**. |
| Klik dua kali latar | Catatan baru di titik itu, langsung mengetik ([kanvas-nyaman.md](kanvas-nyaman.md) Tahap 2). |
| Klik kanan node project | Buka menu project di titik kursor, berpemisah: **Chat baru**, **Catatan baru**, **Kelompok baru** | **Masuk ke cabang**, **Pindahkan ke…** | **Tandai nanti** / **Fokuskan lagi** (seluruh klaster project redup, lihat [chat-nanti.md](chat-nanti.md)), **Lepas fokus** | **Hapus project**. **Lepas fokus** Memanggil `setProjectFocused(project, false)` lewat jalur yang sama dengan kotak centang dialog Fokus: node project dan chat-nya hilang dari kanvas, sedangkan preferensi centang chat tetap disimpan. Node **Tanpa proyek** tidak punya project untuk dilepas, jadi memakai menu latar. 2026-12-04. **Hapus project** (2026-12-13, paling bawah, merah) menghapus lunak lewat `service.deleteProject` setelah konfirmasi — dipakai untuk membuang project duplikat; lihat [proyek-ganda.md](proyek-ganda.md). |
| Klik kanan latar kanvas | Buka menu kanvas di titik kursor: **Catatan baru di sini**, **Chat baru di sini**, **Kelompok baru di sini**, pemisah, **Fokus...** (membuka dialog Fokus), **Rapikan** (di dalam cabang hanya cabang itu, ada Urungkan), **Muat semua** (2026-12-23). Menu juga dibuka dari klik kanan node Tanpa proyek. Klik kanan pada tombol/HUD/toolbar tidak membuka menu ini. 2026-12-04; **Fokus** diberi elipsis 2026-12-08 karena membuka dialog. 2026-12-11: semua item menu kanvas (chat, project, draf, catatan, latar) wajib punya icon lucide ukuran `size-3.5`; item tanpa icon dianggap tidak konsisten. **Tambah project dihapus 2026-12-13** — membuat project tetap dari daftar sidebar atau dialog Fokus. |
| Klik kanan node chat | Buka menu aksi node chat di titik kursor: **Selesaikan chat** (paling atas, keluar fokus, ada Urungkan), **Ganti nama** (juga F2; judul diedit di node, lihat [kanvas-nyaman.md](kanvas-nyaman.md) Tahap 3), **Arsipkan chat** (keluar dari kanvas). Menu juga bisa dibuka dari keyboard lewat tombol Menu/Shift+F10 saat node fokus (diposisikan di sudut node). Menutup saat klik luar, pan/zoom, atau Esc. Selama menu terbuka node itu tampil terpilih (solid) sebagai penanda target; begitu menu dipilih atau ditutup, tampilan kembali semula karena penanda terpilih hanya milik sesi aktif di panel kanan (klik kanan tidak mengubah pilihan, 2026-12-04). Membuka chat tetap lewat klik node, jadi tidak ada item "Buka chat". 2026-12-04: node project punya menu `Lepas fokus`, latar kanvas punya menu `Fokus...` + `Tambah project` (lihat baris di atas; `Tambah project` dihapus 2026-12-13). 2026-12-03: tombol `⋯` di node chat dihapus, diganti klik kanan. |
| Menu node chat: **Tandai nanti** / **Fokuskan lagi** | Item tepat di bawah **Selesai chat**. Mengubah tanda Nanti saja (node tetap di kanvas dan diredupkan, lihat [chat-nanti.md](chat-nanti.md)); tidak mengubah daftar fokus. 2026-12-04. |
| Seret node | Pindahkan menempel ke grid: pojok kiri atas node selalu jatuh di titik latar (jarak 22 px pada zoom 100%, sama di semua zoom), sejak 2026-12-23; turunan ikut bergeser sejauh yang sama sehingga jarak antar-node tetap. Posisi otomatis dan posisi lama baru menempel saat diseret; ukuran (resize) tetap bebas. Garis mengikuti; posisi disimpan. Turunan node ikut bergeser, dan melepasnya di atas kelompok/project memindahkan induknya ([pohon-kanvas.md](pohon-kanvas.md)). |
| Seret tepi/sudut node | Ubah ukuran node bebas (lebar/tinggi). Kursor berubah menjadi `ew-resize`/`ns-resize`/`nwse-resize`/`nesw-resize` saat hover di tepi atau sudut. Tepi barat/utara menggeser posisi agar tepi seberang tetap; ukuran disimpan. Batas 120×36 sampai 640×360. |
| Seret latar | Geser kamera. |
| Klik latar (bukan node) | Melepas sorotan node. Panel chat **tetap terbuka**, juga saat latar digeser: pengguna sering hanya ingin melihat kanvas. Sebelum 2026-12-23 klik latar menyembunyikan panel chat; dihapus atas permintaan pengguna. |
| Roda / Ctrl+roda | Geser / zoom di bawah kursor (pinch trackpad mengirim Ctrl+roda di Chromium). |
| Kontrol zoom kanan bawah area yang terlihat | Perkecil, persen, perbesar, muat semua. Sejak 2026-12-23 ([kanvas-nyaman.md](kanvas-nyaman.md) Tahap 2) menempel di kanan bawah area yang tidak tertutup kartu chat (`--fungu-canvas-safe-right`) dan tidak menghilang saat kanvas digeser. **Rapikan** pindah ke menu klik kanan latar. |
| HUD atas kiri | **Chat baru** dan **Cari** (Ctrl+K), berlabel. Sejak 2026-12-23 tombol Fokus dan **Buat kelompok** tidak lagi di HUD (Fokus ada di menu klik kanan latar), dan HUD tidak lagi menghilang saat kanvas digeser/di-zoom. Tombol **proyek baru** (`fungu-canvas-new-project`) **dihapus 2026-12-13**: membuat project lewat daftar sidebar/dialog Fokus, bukan dari HUD kanvas. Menu tampilan (Kanvas/Per project/Per grup/Terbaru/Belum dibaca) **dihapus 2026-12-04**: kanvas satu-satunya tampilan yang dipakai. |
| Gear pojok kiri bawah | Menu pengaturan: Pengaturan, Automations, Plugin Marketplace. Menggantikan footer akun yang disembunyikan di mode kanvas. |
| Tombol **X** di kartu chat | Menutup panel chat (kolom kanan beserta side pane yang sedang terbuka) sehingga kanvas tampil penuh. Animasi menggeser kartu lewat `transform` (260 ms, kurva simetris, `useChatPanelSlideAnimation`); lebar kolom tidak berubah selama tersembunyi supaya geser keluar menempuh jarak dan kecepatan yang sama dengan geser masuk (bug 2026-12-13: kelas lebar dilepas saat sembunyi sehingga kolom menyusut seketika dan animasi sembunyi terlihat melompat). Setelah ditutup tidak ada node yang tersorot: penanda chat aktif berhenti ditampilkan dan pilihan node project/chat dilepas. Kolom tetap ter-mount supaya isi chat/draf tidak hilang; membuka atau membuat chat lagi (klik node, **+**, **Chat baru**, atau membuka side pane) menampilkan panel kembali. Berganti workspace juga menampilkan panel kembali. Tombolnya bagian dari baris header (`trailingActions` di `WorkspaceHeader`), bukan lapisan absolute di atas header: header memakai `[app-region:drag]` dan Chromium hanya mengukir area `no-drag` untuk keturunan elemen drag, sehingga tombol sibling di atasnya tidak menerima klik mouse asli (klik sintetis CDP lolos). 2026-12-09. |
| `+` pada project | Chat baru di project itu, memakai `onCreateTask` yang sudah ada. |
| `⋯` pada node chat | **Dihapus 2026-12-03**: aksi yang sama sekarang ada di menu klik kanan node chat (lihat baris "Klik kanan node chat"). |
| F2 / Enter / Esc | Ganti nama node / buka node / lepas pilihan. |

Semua aksi pengelolaan memakai jalur yang sudah ada (navigasi chat, dialog Buat project, rename,
fokus, arsip). Kanvas tidak menambah jalur tulis data baru.

Rencana pencarian langsung dari kanvas (Ctrl+K untuk project dan chat, mengetik huruf membuka palet): lihat [cari-langsung-kanvas.md](cari-langsung-kanvas.md).

## Tampilan

> 2026-12-27: warna, sudut, dan gaya node terpilih di bagian ini digantikan
> [gaya-racikan.md](gaya-racikan.md#kanvas).

- Latar kanvas: `#191510` (gelap) / `#f4efe6` (terang) dengan titik 22 px yang ikut pan/zoom.
- Node: sudut 7 px, border 2 px warna jenis, isi 12–16% warna yang sama.
  Ukuran awal: project 170-300×40 mengikuti nama (chip project kosong tinggi 26, lihat
  [pohon-kanvas.md](pohon-kanvas.md) §Tata letak), chat 236×44; judul chat maksimal 2 baris pada ukuran
  awal dan mengisi tinggi node setelah diperbesar. Ukuran node bisa diubah user lewat handel tepi
  (120–640 px lebar, 36–360 px tinggi); konten yang tidak muat dipotong, bukan meluber.
  Judul yang lebih panjang dipotong dengan **elipsis** pada jumlah baris yang muat di tinggi node
  (`-webkit-line-clamp` dihitung dari tinggi node); teks lengkap tetap tersedia lewat tooltip
  native `title` saat kursor di atas node.
- **2026-12-28:** tampilan chat aktif diganti cincin, pendar, dan tali ke kartu chat
  ([gaya-racikan.md](gaya-racikan.md#chat-aktif)); aturan kapan `is-active` berlaku di bawah tetap.
- Node terpilih **dan** chat yang sedang terbuka di workspace aktif menjadi **kartu solid brand**:
  border dan isi memakai `--fungu-canvas-brand-strong`, teks/penanda/tombol `+` ikut
  `--fungu-canvas-brand-ink`. Aturan penanda (2026-12-02): node solid merepresentasikan sesi yang
  sedang aktif di chat room. `is-active` hanya untuk `activeTaskId` milik `activeWorkspaceKey`
  (workspace jendela ini), jadi chat terakhir di workspace lain tidak ikut menyala; bila chat room
  menampilkan draf/tanpa sesi, tidak ada node chat yang menyala; node draf yang isinya sedang di composer menyala seperti chat aktif (termasuk tali ke kartu), tetap putus-putus ([draft-prompt.md](draft-prompt.md)). Node chat tidak punya state
  "terpilih" terpisah: `selectedKey` hanya untuk node project, sedangkan node chat memakai
  `activeTaskId` (2026-12-06, sebelumnya `selectedKey` tidak ikut dilepas saat draf dibuka sehingga
  chat lama tetap solid). Node project yang di-klik tetap
  memakai gaya solid ini sebagai mode sorot (bukan penanda sesi). Sebelumnya semua workspace ikut
  menyala karena membaca `activeTaskId` tiap workspace, sehingga terlihat seperti beberapa node
  terpilih. Ini
  menggantikan outline brand di luar border — dua garis sejajar terbaca ramai dan tidak cukup
  berbeda dari node biasa. Dipilih user 2026-12-01 (opsi E di
  [design/canvas-selected-node-v2.html](../../design/canvas-selected-node-v2.html)); fokus keyboard
  tetap memakai outline agar aksesibilitas tidak hilang.
- Garis: bezier 1,6 px abu hangat + panah kecil di ujung; memilih node tidak meredupkan garis.
- Status: titik merah = butuh kamu, border putus-putus = draf, titik amber kecil di pojok = belum
  dibaca. Node berjalan tidak lagi memakai titik amber berdenyut ("radar", dihapus atas permintaan
  user 2026-12-03); penandanya cahaya berputar di border (di bawah).
- Node bekerja: hanya node **chat** yang berjalan; node project tidak memakai penanda kerja (dipilih
  user 2026-12-03). Penandanya satu pita cahaya amber berpendar yang mengitari border kartu dengan
  **laju tetap**, satu putaran tiap 2 dtk (opsi 4 di
  [design/kanvas-border-berjalan-v2.html](../../design/kanvas-border-berjalan-v2.html)). Pita digambar
  sebagai SVG `<rect pathLength="100">` di dalam kartu, sehingga lajunya sama di setiap sisi
  berapa pun ukuran kartu; versi conic-gradient sebelumnya berputar per sudut dan terlihat
  melesat-melambat. Border dasar kartu berjalan diredupkan supaya pita menonjol. Di kartu
  terpilih/aktif (solid amber) pita memakai emas terang `#ffd479` dengan pendar lebar agar tidak
  menyatu dengan isi kartu (varian 5 di
  [design/kanvas-border-berjalan-selected.html](../../design/kanvas-border-berjalan-selected.html)).
  Tebal garis dan pendar dikompensasi zoom kamera (`--fungu-canvas-k`). Kartu berjalan memakai
  `overflow: visible`: `overflow-clip-margin` berbasis `calc()` dibaca 0 px oleh Electron 44
  sehingga pendar terpotong dan cahaya hanya terlihat di dalam kartu. Tidak ada ikon tambahan di
  kartu.
- Riwayat 2026-12-03: cahaya berputar → karakter kotak 15 keadaan acak → karakter kotak yang keluar
  menyusuri tepi kartu ([v2](../../design/kanvas-indikator-kerja-v2.html),
  [v3](../../design/kanvas-indikator-kerja-v3.html)) → ditolak (terlalu ramai, risiko menimpa kartu
  lain) → 3 opsi border ([kanvas-border-berjalan.html](../../design/kanvas-border-berjalan.html)) →
  komet dipilih tapi lajunya harus rata → opsi 4 laju rata + pendar → warna selected (emas +
  bloom lebar) dipilih dari 5 varian.
- Chat yang berjalan di worktree menampilkan ikon cabang (`GitBranch`) di depan judul, memakai warna
  node chat; tooltip ikon berisi `<repo> · <bucket>` dari `formatWorktreeLabel`. Ikon ikut warna
  `--fungu-canvas-brand-ink` saat node terpilih/aktif. Tidak ada badge baru di node project.
- Ringkasan status di node project (misalnya "2 berjalan") bisa ditambahkan di P3 bila tidak
  terlalu ramai.
- Warna mengikuti token Fungu ([tema-warna.md](tema-warna.md)); tidak menambah palet baru di luar
  kanvas. Tema terang dan gelap sama-sama didukung.
- `prefers-reduced-motion` menyembunyikan pita berjalan (border kartu jadi amber diam) dan mematikan transisi.

## Kanvas lapisan utama tanpa side panel (2026-12-06)

Permintaan user: "canvas view ini akan jadi view utama kita. sehingga sepertinya aneh kalo canvas
masuk ke sidebar... aku juga pengin kartu chat mengambang diberi margin di kanan, atas, dan
bawah. terutama bagian atas harus berada di bawah desktop top overlay."

- **Pemilik tata letak:** Shell (`WorkspaceShellLayout`). Sidebar tetap pemilik data kanvas (tree
  fokus, preferensi, kamera) dan merender isi kanvas, tetapi hasilnya dipindahkan ke lapisan utama
  Shell lewat React portal (`createPortal`) ke host `absolute` milik Shell. Jadi secara DOM kanvas
  bukan lagi anak sidebar; satu pemilik data, tanpa hook fokus ganda.
- **Sinyal mode:** Shell menentukan sendiri kapan kanvas jadi lapisan utama
  (`workspaceMainView === "chat"` dan bukan mobile remote) dan mengirim `canvasSurfaceMode` serta
  `canvasSurfaceHost` ke sidebar. Sidebar tidak lagi melaporkan mode lewat
  `onCanvasShellModeChange`, dan tidak lagi menyembunyikan navigasi/judul/footer saat kanvas aktif.
- **Tidak ada side panel kiri (2026-12-06, lanjutan):** di layar utama Fungu `ProjectSidebar`
  tetap ter-mount (pemilik data + isi kanvas) tetapi panelnya tidak ditampilkan. Tombol toggle
  sidebar dan panah back/forward dihapus dari `DesktopTopOverlay`.
- **Title bar:** pojok kiri atas memakai avatar profil yang membuka menu profil bawaan ZCode
  (`WorkspaceProfileMenu`, dipakai juga oleh footer sidebar): bahasa, tema, mode antarmuka, zoom,
  usage, upgrade, referral, dan keluar. Di sebelahnya ada teks **Fungu**, lalu badge Dev dan status
  pembaruan. Menu profil dipakai satu implementasi oleh footer dan title bar.
- **Tinggi toolbar & drag jendela (2026-12-06):** satu variabel
  `--fungu-app-toolbar-height` (40 px, tinggi toolbar aplikasi desktop pada umumnya) menentukan tinggi
  bar atas, batas atas kanvas, panel sidebar, dan kartu chat; nilai 64 px lama dibuang. Bar atas
  sebelumnya seluruhnya `[app-region:no-drag]` sehingga tidak ada titik untuk menyeret jendela
  selain header kartu chat. Shell kini merender strip drag selebar jendela setinggi toolbar
  (`[app-region:drag]`), sedangkan brand, menu profil, aksi header, dan tombol jendela tetap
  `[app-region:no-drag]` di atasnya. Ikon **minimize** dan **close** memakai glif caption bawaan
  aplikasi desktop (garis 1 px), bukan ikon Lucide default.
- **Aksi header pindah ke toolbar app:** tombol bantuan, terminal, side pane, aksi editor, dan
  kontrol jendela tidak lagi dirender di header kartu chat. Saat kartu mengambang, Shell merender
  `WorkspaceHeaderActionSection` di overlay kanan atas (`absolute right-0 top-0`, tinggi
  `--fungu-app-toolbar-height`) dan header kartu memakai `hideActions`. State editor dikendalikan
  Shell supaya judul header tetap sinkron.
- **Dua kartu mengambang (2026-12-06, diubah 2026-12-23):** saat side pane dibuka, lebar kolom
  `#content` **tidak berubah**; lebar kartu chat dibagi dua, chat di kiri dan side pane di kanan
  (50/50, jarak 12 px). Setiap kali dibuka pembagiannya kembali 50/50; pembatas di antaranya masih
  bisa diseret (min 120 px per kartu). Buka/tutup side pane diingat per chat, jadi membuka chat lain
  yang side pane-nya tertutup langsung menampilkan kartu chat selebar penuh. Auto-collapse side pane
  karena chat sempit tidak berlaku untuk kartu mengambang. Bingkai/radius/shadow dipasang per panel
  (bukan di group). Tombol toggle panel serta kontrol jendela tidak digambar ulang di kartu side pane
  (`hideHeaderActions`), karena sudah ada di toolbar app.
- **Animasi buka/tutup side pane:** hanya `flex-grow` panel yang dianimasikan (260 ms, kurva drawer
  `cubic-bezier(0.32, 0.72, 0, 1)`); lebar kolom tetap. `prefers-reduced-motion` melewati animasi.
- **Panel chat:** kolom `#content` menjadi kartu
  `absolute right-0 bottom-0 top-[var(--fungu-app-toolbar-height)]` (top 0 untuk web tanpa
  `DesktopTopOverlay`) dengan `p-3`, jadi margin 12 px rata di atas/kanan/bawah. Kartu
  dimulai di bawah top overlay desktop sehingga tombol jendela tidak menutupinya. Isinya tidak
  berubah: header sesi, percakapan, composer, terminal, dan side pane.
- **Margin kanan hanya 12 px (2026-12-07):** `gap-3` antar kartu di group hanya dipasang saat
  side pane benar-benar tampil. Saat side pane tertutup, panelnya tetap menjadi anak flex berlebar 0,
  sehingga gap sebelumnya meninggalkan pita 12 px kosong di kanan kartu chat dan margin kanan
  menjadi 24 px (atas/bawah tetap 12 px).
- **Resize kartu:** handel tipis di tepi kiri kartu (pointer + keyboard ←/→); lebar disimpan di
  `localStorage` `fungu:workspace-shell:chat-float-width-px`. Batas: min 360 px, maks 70% jendela,
  dan selalu menyisakan ≥280 px kanvas di kiri.
- **Area kanvas yang terlihat (2026-12-07):** Shell mengekspos CSS var `--fungu-canvas-safe-right`
  berisi lebar kolom kartu saat mengambang (sama dengan atau tanpa side pane, `0px` bila
  tidak mengambang). Pesan kosong "Nothing in focus…", petunjuk bawah, dan kontrol zoom di kanvas memakai var ini
  supaya tetap terlihat walau kartu chat ditarik lebar.
- **Tampilan "Canvas" dihapus dari sidebar:** `ProjectSidebarView` tidak lagi punya nilai `canvas`,
  item radio "Canvas" di dropdown header daftar dihapus, dan preferensi tersimpan `canvas` dimigrasi
  ke `projects`.
- **Bukan sasaran:** pengaturan, automations, plugin store, mobile remote, dan kode tampilan daftar
  upstream tidak berubah.

Penerimaan:

1. Kanvas menutupi jendela sebagai lapisan utama; tidak ada panel kiri yang tampil.
2. Pojok kiri atas: avatar membuka menu profil bawaan ZCode (bahasa/tema/mode/zoom/usage/upgrade/
   referral/keluar), diikuti teks "Fungu"; tidak ada tombol toggle sidebar atau panah back/forward.
3. Tombol bantuan, terminal, side pane, dan kontrol jendela ada di toolbar kanan atas jendela,
   bukan di dalam kartu chat; membuka side pane tidak memindahkan tombol itu ke kartu baru.
4. Bar atas setinggi 40 px dan bisa dipakai menyeret jendela dari area kosongnya; tombol dan menu
   di bar tetap dapat diklik.
5. Saat side pane dibuka, lebar kartu chat dibagi dua (chat kiri, side pane kanan) tanpa menambah
   lebar total. Membuka chat lain yang side pane-nya tertutup menampilkan kartu chat selebar semula.
   Me-resize jendela tidak menutup side pane.
6. Panel chat mengambang punya margin 12 px di atas/kanan/bawah dan tepi atasnya di bawah
   toolbar app.
7. Menyeret tepi kiri panel chat mengubah lebarnya, tidak di bawah 360 px / di atas 70% jendela,
   dan lebarnya bertahan setelah reload.
8. Klik node chat / node project, pan, zoom, fit, drag node, dan HUD kanvas tetap bekerja.
9. Tidak ada item "Canvas" di menu tampilan sidebar; preferensi lama `canvas` membuka daftar
   `projects`.
10. Mobile remote, automations, plugin store, dan halaman pengaturan tidak berubah.
11. Pesan kosong "Nothing in focus…" dan petunjuk bawah kanvas tetap terlihat (tidak tertutup
    kartu chat) walaupun kartu chat ditarik lebar atau side pane dibuka.



1. **P1 — kanvas baca (selesai 2026-11-30).** `"canvas"` di `ProjectSidebarView` + menu tampilan,
   default untuk instalasi baru. Node/garis dari tree fokus, tata letak otomatis, pan/zoom/fit,
   klik chat membuka chat, highlight node aktif, kamera tersimpan.
2. **P2 — tata letak (selesai 2026-12-02, kecuali culling/fit subtree).** Seret node + simpan
   posisi, **resize node lewat tepi/sudut** + simpan ukuran, dan `Rapikan` (yang
   juga mengembalikan ukuran) sudah ada. Culling viewport dan fit ke subtree di panel sempit belum.
3. **P3 — kelola (sebagian selesai 2026-12-03).** **Klik kanan node chat** membuka menu
   `Selesaikan chat` (paling atas), `Ganti nama`, dan `Arsipkan chat` (tombol `⋯` dihapus
   2026-12-03).
   **Ganti nama** (2026-12-02) membuka dialog rename yang sama dengan baris sidebar dan memanggil
   `mutateProjectTask({ kind: "rename" })` lewat `useProjectTaskActions`, jadi node langsung
   berganti judul setelah `refresh()`. Item `Buka chat` dihapus (2026-12-02) karena klik node sudah
   membuka chat. Selesaikan memanggil
   `setTaskFocused(task, false)` lewat jalur yang sama dengan baris sidebar, menghilangkan node,
   dan menampilkan toast `Urungkan` selama 7 detik yang memanggil `setTaskFocused(task, true)`.
   Chat yang sedang dibuka ikut hilang karena `useTaskFocus` menekan chat aktif yang baru
   diselesaikan. **Arsipkan chat** (2026-12-02) memanggil `mutateProjectTask({ kind: "archive" })`
   lewat `useProjectTaskActions` yang sama dengan baris sidebar, lalu `refresh()` sehingga node
   hilang; chat aktif ikut dibersihkan oleh hook itu. **Penanda worktree** (2026-12-02) membaca
   `task.worktreeRoot` yang sudah ada di `ProjectTask` dan tidak menambah query lain. Belum:
   rename inline, chat baru dari node, salin ID, klik dua kali latar, navigasi keyboard lanjutan.
   **Menu latar dan project** (2026-12-04): klik kanan latar memberi `Fokus` dan `Tambah project`;
   klik kanan node project memberi `Lepas fokus` dan (sejak 2026-12-13) `Hapus project`, yang
   menghapus project dengan konfirmasi untuk membuang project duplikat ([proyek-ganda.md](proyek-ganda.md)). `Tambah project` di dialog Fokus memakai
   `onCreateProject` yang sama. Dialog Fokus menutup dulu sebelum dialog Buat project terbuka,
   supaya tidak ada dua modal bertumpuk. **Tambah project dihapus dari kanvas 2026-12-13**: tombol
   HUD `+` dan item menu latar dibuang beserta prop `onCreateProject` di `CanvasView`, `CanvasHud`,
   dan `useCanvasTaskMenu`; membuat project tetap tersedia di daftar sidebar dan dialog Fokus.
4. **P4 — pencarian & poles.** Ctrl+K menyorot/memfokuskan node dari palet yang sudah ada, animasi
   status, audit a11y, keputusan mobile remote (kemungkinan tetap daftar).

Tempat kode: subfolder `packages/ui/src/project-sidebar/canvas/` di dalam modul `project-sidebar`
yang sudah ada (satu modul, berkas < 800 baris, tanpa dependensi baru). Perubahan di berkas upstream
dibatasi pada: tipe/pilihan view, satu cabang render di `ProjectSidebar`, satu baris di menu
tampilan, dan callback lebar panel di Shell. Tidak ada modul baru dan tidak ada service baru.

Bukti uji dev 2026-11-30: view Canvas aktif dengan sidebar 700 px; 4 node project + 3 node chat
sesuai daftar fokus; klik chat membuka chat dan node aktif ditandai; klik project meredupkan yang
lain; klik dua kali project menyembunyikan chat-nya; seret node, pan, zoom, fit, dan `Rapikan`
bekerja; posisi dan kamera bertahan setelah reload. `pnpm typecheck`, `pnpm lint`, dan
`architecture:check --changed` lulus.

Resize node (2026-12-02) belum dicoba di jendela Fungu Dev karena instance dev berhenti di layar
login (tidak ada sesi); yang sudah dijalankan: `pnpm typecheck`, `pnpm lint` (0 error, tanpa
diagnostik di folder kanvas), dan `architecture:check --changed`. Perlu satu putaran uji manual:
hover tepi/sudut → kursor resize, seret → ukuran berubah dan bertahan setelah reload, `Rapikan`
mengembalikan ukuran.

Penanda worktree (2026-12-02) belum dicoba di jendela Fungu Dev karena port dev 5174 sedang dipakai
proyek lain di mesin ini. Yang sudah dijalankan: `pnpm typecheck`, `pnpm lint` (0 error, tanpa
diagnostik di folder kanvas), dan `architecture:check --changed`. Perlu satu putaran uji manual:
buka chat worktree → ikon cabang tampil dengan tooltip `repo · bucket`; chat biasa tanpa ikon.

Satu penanda sesi (2026-12-02): `is-active` dibatasi ke `activeTaskId` milik `activeWorkspaceKey`,
bukan semua workspace. Uji di Fungu Dev (worktree 79e9, data `~/.fungu-dev`): fokuskan tiga project,
buka chat Fungu lalu chat Ngobrol → hanya chat terakhir yang solid (dua workspace tetap menyimpan
`activeTaskId`-nya); saat chat room menampilkan draf tanpa sesi, tidak ada node chat yang menyala, hanya node draf yang sedang terbuka (bila sudah ada);
klik node project tetap menyorot project dan meredupkan yang lain. `pnpm typecheck` dan `pnpm lint`
lulus (0 error).

## Penerimaan

Catatan 2026-12-04: tanda Nanti (`docs/fungu/chat-nanti.md`) menambah keadaan ketiga pada node chat
(redup 50%); tidak mengubah butir penerimaan di bawah.

1. Kanvas menjadi tampilan default; isinya sama dengan daftar fokus (project fokus, chat fokus
   yang project-nya difokuskan, chat tanpa project yang difokuskan); project tanpa chat fokus tetap
   tampil kosong; chat yang sedang dibuka di project tidak-fokus **tidak** tergambar.
2. Klik node chat membuka chat yang benar; node aktif ditandai; kamera tidak berubah saat chat
   dibuka/ditutup, termasuk saat tombol **+** membuat chat dan membuka tab workspace proyek.
3. Seret node mengubah posisi dan bertahan setelah reload; seret tepi/sudut mengubah ukuran
   (kursor resize saat hover), bertahan setelah reload, dan `Rapikan` mengembalikan posisi+ukuran
   ke tata letak otomatis.
4. Tidak ada tombol lipat; isi project/kelompok selalu tampil, termasuk yang pernah dilipat di versi lama.
5. `Selesai` menghilangkan node + Urungkan mengembalikannya; aturan fokus di `docs/project-focus.md`
   tidak berubah.
6. Chat fokus yang di-unfocus lewat dialog Fokus hilang dari kanvas (termasuk bila sedang dibuka);
   melepas fokus project juga menghilangkan seluruh klaster project-nya, termasuk chat yang sedang
   dibuka di project itu.
7. Zoom/pan/fit bekerja dengan mouse dan trackpad; tema terang dan gelap benar.
8. Project remote tampil dengan badge perangkat dan membuka chat remote lewat jalur yang ada.
9. Chat worktree menampilkan ikon cabang dengan tooltip `repo · bucket`; chat biasa tidak.
10. Tidak ada perubahan DB, protokol, atau Host; `pnpm typecheck`, `pnpm lint`, dan architecture
   check lulus; skenario E2E/browser di atas dijalankan.

## Yang belum ada di prototipe

- Palet cari Ctrl+K, dialog Fokus, dialog Buat project, dan chat sungguhan hanya disimulasikan
  (tombolnya menampilkan catatan atau data contoh). Semua node contoh dianggap ada di daftar fokus.
- Kanvas hanya satu workspace; remote/multi-host belum digambar.
- Mobile remote dan mode panel sangat sempit belum diputuskan (lihat catatan di bawah).

## Keputusan kecil yang masih terbuka

1. **Warna:** default otomatis per jenis/status; pemilih warna manual bisa ditambah nanti.
2. **Mobile remote:** default tetap memakai daftar (kanvas untuk desktop/web utama); kanvas dengan
   pinch bisa ditambahkan di P4.
