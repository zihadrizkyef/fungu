# Auto-claim banner Coding Plan

## Ringkasan

Banner marketing dengan aksi `claim_zcode_plan` (mis. banner "Weekend Build") diklaim otomatis
tanpa klik manual. Klaim tetap berjalan saat jendela Fungu ditutup ke tray (desktop): selama
aplikasi hidup di tray, banner klaim yang datang dari server diklaim di background dan dialog
hasilnya diantrikan sampai jendela dibuka lagi.

Fitur ini milik Fungu dan hidup di `MarketingTouchProvider` (`packages/ui`), di atas alur
marketing-touch upstream. Tidak ada perubahan pada protokol atau layanan server.

## Pemilik state

Semua state tetap milik controller marketing-touch upstream (`createMarketingTouchController`) —
auto-claim tidak menambah state baru dan tidak memiliki jalur tulis kedua:

- `store.banner` / `store.pending` / `store.dialog`: satu-satunya sumber kebenaran banner dan klaim.
- Ref `autoClaimedCampaignsRef` di komponen `MarketingAutoClaim`: hanya memori "kampanye ini sudah
  dicoba" (penjaga anti-loop), bukan state bisnis; hidup selama komponen ter-mount.

```text
Server ──marketing/touch──▶ poller (interval 10 mnt prod / 30 dtk dev)
                              │  refresh() + showPending()
                              ▼
                    controller.store.banner ──▶ MarketingAutoClaim (root, selalu ter-mount)
                              │  banner klaim + login + !pending + campaign_id belum dicoba
                              ▼
                    controller.clickBanner()  ── jalur identik klik manual ──▶ klaim
                              │
                  sukses: penanda banner "Voucher claimed" diisi (tanpa dialog)
                  gagal : state.error, kampanye sama tidak dicoba ulang
```

## Aturan perilaku

1. **Apa yang diklaim**: banner renderable (`isMarketingBannerRenderable`) dengan tombol utama
   (bukan `close`) bertipe `claim_zcode_plan`. Hanya tombol utama yang dipertimbangkan.
2. **Sekali per kampanye**: auto-claim mencatat `campaign_id` yang sudah dicoba dan tidak
   mengulanginya selama runtime hidup, baik klaim sukses maupun gagal. Kunci ini harus
   `campaign_id` — bukan referensi `banner.release` — karena setelah klaim gagal (mis. kuota
   klaim sudah habis) server mengirim ulang kampanye dengan `campaign_id` yang sama, sedangkan
   setiap `prepare()` menghasilkan `release` baru; memakai `release` membuat auto-claim dan
   dialog kegagalannya berulang tiap polling. Klik manual pada banner tetap tersedia bila user
   ingin mencoba lagi, dan kampanye dengan `campaign_id` baru tetap diklaim otomatis.
3. **Wajib login**: tanpa sesi user tidak ada klik otomatis (mencegah dialog login muncul sendiri
   di background). Setelah login, banner berikutnya diklaim otomatis.
4. **Jalur klik manual**: auto-claim memanggil `controller.clickBanner()`, jadi verifikasi
   (`prepareRequestVerificationClaim`), dialog hasil, dan report `confirm` identik dengan klik
   manual. Tidak ada jalur klaim kedua.
5. **Background di desktop**: pada desktop, poller marketing-touch tetap berjalan saat
   `document.visibilityState === "hidden"` (jendela di-hide ke tray oleh close-to-tray, renderer
   tetap hidup). Di web tetap mengikuti perilaku upstream: polling berhenti saat tab hidden.
6. **Penanda saat hidden**: klaim sukses mengisi penanda banner "Voucher claimed"
   ([voucher-claimed-banner.md](voucher-claimed-banner.md)); banner itu terlihat begitu jendela
   dibuka lagi. Dialog hasil server tidak dibuka untuk klaim sukses. Dialog **kegagalan** klaim
   di background tetap diantrikan `canOpenMarketingPopup` dan muncul saat jendela dibuka.
7. **Ditempat di root**: `MarketingAutoClaim` dirender di level `MarketingTouchProvider` (root
   React), bukan di slot sidebar `SidebarBottomActivity`, agar tidak bergantung pada UI mana yang
   sedang ter-mount.

## Skenario penerimaan

- Banner klaim muncul saat jendela aktif → terklaim otomatis sekali, tanpa klik.
- Jendela ditutup ke tray, banner klaim datang dari poller background → terklaim otomatis; banner
  "Voucher claimed" tampil saat jendela dibuka.
- Klaim gagal (mis. kuota habis) → tidak dicoba ulang pada kampanye yang sama; dialog kegagalan
  tampil sekali saat jendela dibuka.
- Kampanye yang gagal dikirim ulang server dengan `campaign_id` sama pada polling berikutnya (dan
  banner hasil `prepare()` punya `release` baru) → auto-claim tetap tidak berjalan, jadi dialog
  kegagalan tidak muncul berulang.
- Belum login → tidak ada klik otomatis dan tidak ada dialog login liar.
- Banner non-klaim (navigasi/open_url) → tidak diklik otomatis; hanya tombol Claim.
