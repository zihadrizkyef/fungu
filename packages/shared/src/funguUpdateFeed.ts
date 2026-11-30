/**
 * Fungu: feed auto-update milik fork ini.
 *
 * Dipakai hanya saat flavor `fungu` (lihat docs/fungu/pembaruan-otomatis.md). Alamat ini
 * dibakar saat build dan tidak bisa ditimpa env/argv pada build terpasang, agar sumber
 * installer tidak bisa dibajak lewat argumen startup.
 *
 * `latest.yml` dihasilkan electron-builder dan menunjuk installer relatif terhadap direktori
 * manifest (GitHub Release), jadi provider harus me-resolve berkas relatif ke direktori manifest.
 */
export const FUNGU_UPDATE_MANIFEST_URL =
  "https://github.com/zihadrizkyef/fungu/releases/latest/download/latest.yml";
