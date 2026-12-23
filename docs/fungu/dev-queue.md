# Antrean Fungu Dev (`dev:desktop:queue`)

Status: aktif. Kode: `scripts/dev-desktop-queue.mjs` + `scripts/dev-queue-lock.mjs`.
Terkait: [identitas dan isolasi](../fungu/identitas-dan-isolasi.md), aturan agen di [AGENTS.md](../../AGENTS.md#fungu-dev-satu-instance-agen-mengantri).

## Tujuan

Hanya satu Fungu Dev boleh hidup dalam satu waktu: port Vite 5174 `strictPort`, profil Electron `%APPDATA%\Fungu Dev`, dan data root `~/.fungu-dev` tetap. Instance kedua gagal di Vite lalu `concurrently -k` mematikan seluruh dev, dan data root bersama membuat sesi/proyek saling mengotori.

## Perintah

| Perintah | Arti |
| --- | --- |
| `pnpm dev:desktop:queue` | Antre (default sampai 2 jam), lalu jalankan Fungu Dev dari worktree pemanggil. |
| `pnpm dev:desktop:status` | Baca-saja: siapa pemegang lock, sejak kapan, dan siapa yang memakai port 5174. |
| `pnpm dev:desktop:stop` | Hentikan Fungu Dev pemegang lock beserta pohon prosesnya, tunggu port bebas, lalu hapus lock. |
| `node scripts/dev-desktop-queue.mjs --check` | Probe sekali (tidak menunggu): exit 0 = tersedia, exit 1 = sedang dipakai. |
| `pnpm dev:desktop:stop -- --force` | Hanya bila port 5174 dipakai **tanpa lock** dan prosesnya terverifikasi dev Fungu; tanpa `--force` skrip menolak. |

## Lock

`~/.fungu-dev/dev-instance.lock` (bisa dialihkan lewat `FUNGU_DEV_LOCK_FILE`), isi:

```json
{ "pid": 1234, "worktree": "D:/.../Fungu", "startedAt": "2026-12-07T...", "host": "..." }
```

- Dibuat dengan `flag: "wx"`, jadi hanya satu proses yang bisa menang.
- Dianggap **basi** bila isinya rusak, PID pemilik sudah mati, atau umur lock melewati 12 jam.
- Reclaim lock basi memakai pembandingan `pid` + `startedAt` sebelum menghapus, supaya penunggu yang kalah race tidak menghapus lock baru milik pemenang.
- Lock dilepas otomatis saat wrapper keluar (`child close`, error spawn, `process.on("exit")`) atau lewat `dev:desktop:stop`.

## Batas antre

`FUNGU_DEV_QUEUE_WAIT_MS` (milidetik): kosong = 2 jam, `0` = tunggu selamanya. Saat batas habis, skrip keluar dengan pesan siapa pemegang lock dan perintah `pnpm dev:desktop:stop`.

Lock yang masih hidup **tidak** dibunuh otomatis oleh penunggu. Keputusan ini disengaja: dev yang masih dipakai agen lain tidak boleh mati di tengah uji. Karena itu penutupan dev adalah kewajiban pemakainya (lihat kontrak agen).

## Kontrak agen

1. Uji jendela nyata hanya lewat `pnpm dev:desktop:queue` dari worktree pemilik perubahan.
2. Setelah uji selesai (berhasil maupun gagal), jalankan `pnpm dev:desktop:stop` dari worktree yang sama sebelum melapor selesai atau lanjut task lain.
3. Saat menunggu, jangan menjalankan `pnpm dev:desktop` langsung, jangan menghapus lock manual, dan jangan membuat profil/data terpisah per agen.
4. `--stop` hanya mematikan PID yang terverifikasi: command line-nya `dev-desktop-queue.mjs`, dan path worktree di lock ada di sana **atau** prosesnya sudah hidup sebelum lock ditulis. Syarat kedua diperlukan karena `pnpm dev:desktop:queue` memakai path relatif; PID yang dipakai ulang proses lain selalu lahir setelah lock. Bila verifikasi gagal atau lock milik host lain, skrip menolak dan menampilkan PID pemegang port untuk ditangani manual.

## Pemecahan masalah

| Gejala | Langkah |
| --- | --- |
| Antrean diam | `pnpm dev:desktop:status`, lalu `pnpm dev:desktop:stop` dari worktree pemilik. |
| Lock menunjuk PID mati | `pnpm dev:desktop:stop` menghapus lock basi; queue berikutnya juga mengambil alih otomatis. |
| Port 5174 dipakai tanpa lock (dev manual) | Tutup jendela/hentikan task dev itu. Bila yakin prosesnya dev Fungu, `pnpm dev:desktop:stop -- --force`. |
| Lock milik host lain | Hentikan dari host tersebut; skrip menolak membunuh proses host lain. |
