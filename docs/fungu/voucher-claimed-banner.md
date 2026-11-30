# Banner "Voucher claimed" setelah klaim Coding Plan

## Ringkasan

Fungu mengklaim banner Coding Plan (`claim_zcode_plan`) secara otomatis lewat
[auto-claim](auto-claim-langganan.md). Setelah klaim sukses, sebelumnya hasilnya hanya tampil
sebagai dialog hasil dari server (`success_popup`); bila server tidak menyertakan popup, tidak ada
umpan balik sama sekali. Fitur ini menggantinya dengan **banner penanda "Voucher claimed"** di slot
banner sidebar kiri-bawah yang bisa user tutup sendiri (klik di mana saja pada banner).

Karena klaim sudah otomatis, dialog hasil tidak dibuka lagi: user tidak perlu menutup dialog yang
menghalangi, dan klaim yang terjadi saat jendela tersembunyi (tray) tetap punya bukti yang terlihat
saat jendela dibuka kembali.

## Pemilik state

Satu-satunya pemilik state tetap controller marketing-touch upstream
(`createMarketingTouchController`). Fitur ini hanya menambah satu field pada store yang sama:

- `store.claimNotice: { id } | null` — penanda klaim sukses yang belum ditutup user.
- Tidak ada state kedua di komponen; banner membaca field ini dan menutupnya lewat
  `controller.dismissClaimNotice()`.

```text
Server ──marketing/touch──▶ poller ──▶ store.banner (claim_zcode_plan)
                                          │  auto-claim: controller.clickBanner()
                                          ▼
                              claim sukses ──▶ store.claimNotice diisi
                              (success_popup server TIDAK dibuka)
                                          │
                              SidebarBottomActivity ──▶ banner "Voucher claimed"
                                          │  klik di mana saja
                                          ▼
                              controller.dismissClaimNotice() ──▶ store.claimNotice = null
```

## Aturan perilaku

1. **Pemicu**: `run()` sukses untuk `claim_zcode_plan` — baik dari auto-claim maupun klik manual
   pada banner/popup. Selain klaim (navigasi, copy, open_url) perilaku sukses tidak berubah.
2. **Tanpa dialog hasil**: `success_popup` milik banner klaim tidak dibuka lagi. Dialog hasil
   (`CloudContentDialog`) tetap dipakai untuk resource `popup` non-klaim dan untuk popup sukses
   dari aksi non-klaim, sesuai perilaku upstream.
3. **Sekali tampil, sampai ditutup**: `claimNotice` tidak dihapus oleh polling `refresh()`, tidak
   berubah karena banner marketing baru datang, dan hanya hilang saat user menutup banner atau
   controller di-dispose (renderer mati). Tidak dipersist ke localStorage.
4. **Klik = tutup**: seluruh kartu banner adalah tombol; tidak ada aksi lain. Ikon × hanya penanda
   visual (bukan tombol bersarang), sehingga tidak ada dua jalur tutup.
5. **Slot yang sama**: banner tampil di slot aktivitas sidebar kiri-bawah
   (`SidebarBottomActivity`) dengan prioritas di atas banner marketing dan global notice. Banner
   marketing klaim yang baru hilang tidak muncul bersamaan karena controller menghapusnya saat
   klaim selesai.
6. **Klaim background**: karena renderer tetap hidup di tray, klaim yang sukses saat jendela
   tersembunyi mengisi `claimNotice`; banner terlihat saat jendela dibuka lagi tanpa perlu
   membuka dialog.
7. **i18n**: teks memakai key `manualClaimPlan.claim.notice.*` di kelima locale (en-US base,
   zh-CN, ja-JP, ko-KR, ru-RU). Judul "Voucher claimed" / terjemahannya.

## Skenario penerimaan

- Banner klaim datang → auto-claim sukses → banner "Voucher claimed" tampil; tidak ada dialog.
- User klik banner → banner hilang; polling berikutnya tidak memunculkannya lagi.
- Klaim sukses saat jendela di-hide ke tray → saat jendela dibuka, banner "Voucher claimed" tampil.
- Klaim gagal → tetap memakai dialog kegagalan yang ada; tidak ada banner "Voucher claimed".
- Popup non-klaim dan aksi navigasi/copy → perilaku dialog/toast tidak berubah.

## Verifikasi

- `pnpm typecheck` dan `pnpm lint`.
- Uji jendela nyata: klaim banner Coding Plan (auto-claim) → banner tampil di slot sidebar
  kiri-bawah, klik menutupnya, dan polling berikutnya tidak memunculkannya lagi.
