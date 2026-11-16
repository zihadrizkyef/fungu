/**
 * Login Claude lewat binary resmi (T-206, K-03): menjalankan `claude auth login` milik user.
 * CLI sendiri membuka browser dan menyimpan loginnya. Fungu tidak membaca, menyimpan, atau
 * menampilkan token; yang dibaca hanya tautan sign-in dari keluaran, untuk tombol "Salin tautan".
 */
import { execFile, spawn } from "node:child_process";
import { tautanLoginClaude, type HasilLoginClaude } from "@zcode/shared/claude-cli";
import { bacaStatusLoginClaude, type OpsiDeteksi } from "./claudeCliDeteksi.js";

/** Batas menunggu user menyelesaikan login di browser (ms). */
export const BATAS_LOGIN_MS = 5 * 60_000;
/** Batas menunggu tautan muncul sebelum `mulai` mengembalikan hasil (ms). */
export const BATAS_TAUTAN_MS = 8_000;
/** Selang memeriksa status login selama menunggu (ms). */
export const SELANG_CEK_MS = 2_000;
/** Jumlah keluaran maksimum yang disimpan untuk mencari tautan (karakter). */
const BATAS_KELUARAN = 16_384;

/** Bagian proses anak yang dipakai login. Test memberi versi palsu. */
export interface ProsesLogin {
  pid?: number;
  kill?(sinyal?: NodeJS.Signals): boolean;
  stdout: { on(kejadian: "data", fn: (potongan: Buffer | string) => void): unknown };
  stderr: { on(kejadian: "data", fn: (potongan: Buffer | string) => void): unknown };
  on(kejadian: "error", fn: (galat: Error) => void): unknown;
  on(kejadian: "close", fn: (kode: number | null) => void): unknown;
}

export type FungsiBukaLogin = (perintah: string, args: string[]) => ProsesLogin;

const bukaAsli: FungsiBukaLogin = (perintah, args) =>
  spawn(perintah, args, { stdio: "pipe", windowsHide: true });

/** Bunuh proses beserta anak-anaknya. Windows: `taskkill /T /F` (kill biasa tidak menyentuh anak). */
export const bunuhPohonClaude = (proses: ProsesLogin): void => {
  if (process.platform === "win32" && proses.pid !== undefined) {
    execFile(
      "taskkill",
      ["/pid", String(proses.pid), "/T", "/F"],
      { windowsHide: true },
      (galat) => {
        // taskkill gagal (mis. proses sudah mati): coba kill biasa.
        if (galat) proses.kill?.();
      },
    );
    return;
  }
  proses.kill?.("SIGTERM");
};

export interface OpsiLogin extends OpsiDeteksi {
  perintah?: string;
  buka?: FungsiBukaLogin;
  bunuh?: (proses: ProsesLogin) => void;
  /** Apakah login sudah aktif. Default: `claude auth status`. */
  cekSudahLogin?: () => Promise<boolean>;
  selangMs?: number;
  batasMs?: number;
  batasTautanMs?: number;
}

export interface HasilMulaiLogin {
  /** Tautan sign-in bila sudah tercetak; `null` bila belum (browser mungkin terbuka sendiri). */
  tautan: string | null;
  /** Selesai saat login berhasil, gagal, atau dibatalkan. */
  hasil: Promise<HasilLoginClaude>;
}

interface JalanLogin {
  proses: ProsesLogin;
  tautan: string | null;
  keluaran: string;
  akhiri(hasil: HasilLoginClaude): void;
  hasil: Promise<HasilLoginClaude>;
}

const cekSudahLoginAsli = async (opsi: OpsiDeteksi): Promise<boolean> =>
  (await bacaStatusLoginClaude(opsi)).status === "sudah-login";

/** Satu login per pengelola: pemanggilan kedua selagi berjalan memakai proses yang sama. */
export class PengelolaLoginClaude {
  private jalan: JalanLogin | null = null;

  constructor(private readonly opsi: OpsiLogin = {}) {}

  /** Mulai `claude auth login`. Kembali saat tautan tercetak, atau setelah `batasTautanMs`. */
  async mulai(): Promise<HasilMulaiLogin> {
    if (this.jalan) return { tautan: this.jalan.tautan, hasil: this.jalan.hasil };
    const buka = this.opsi.buka ?? bukaAsli;
    const bunuh = this.opsi.bunuh ?? bunuhPohonClaude;

    let proses: ProsesLogin;
    try {
      proses = buka(this.opsi.perintah ?? "claude", ["auth", "login"]);
    } catch {
      return { tautan: null, hasil: Promise.resolve("gagal") };
    }

    let siapTautan: () => void = () => undefined;
    const tautanSiap = new Promise<void>((selesai) => (siapTautan = selesai));
    const pewaktuTautan = setTimeout(siapTautan, this.opsi.batasTautanMs ?? BATAS_TAUTAN_MS);

    const cek = this.opsi.cekSudahLogin ?? (() => cekSudahLoginAsli(this.opsi));
    const jalan = {} as JalanLogin;
    jalan.proses = proses;
    jalan.tautan = null;
    jalan.keluaran = "";
    jalan.hasil = new Promise<HasilLoginClaude>((selesai) => {
      let tuntas = false;
      jalan.akhiri = (hasil) => {
        if (tuntas) return;
        tuntas = true;
        clearTimeout(pewaktu);
        clearInterval(pemeriksa);
        clearTimeout(pewaktuTautan);
        if (this.jalan === jalan) this.jalan = null;
        siapTautan();
        selesai(hasil);
      };
      const pewaktu = setTimeout(() => {
        bunuh(proses);
        jalan.akhiri("gagal");
      }, this.opsi.batasMs ?? BATAS_LOGIN_MS);

      // CLI sering tetap menunggu "Paste code here" walau login di browser sudah beres, jadi
      // kode keluar tidak bisa diandalkan. Begitu status berubah dari belum login ke sudah
      // login, anggap berhasil dan hentikan proses yang menggantung.
      let belumLoginAwal: boolean | null = null;
      void cek().then((sudah) => (belumLoginAwal = !sudah));
      const pemeriksa = setInterval(() => {
        if (tuntas || belumLoginAwal !== true) return;
        void cek().then((sudah) => {
          if (!sudah || tuntas) return;
          bunuh(proses);
          jalan.akhiri("berhasil");
        });
      }, this.opsi.selangMs ?? SELANG_CEK_MS);

      const baca = (potongan: Buffer | string): void => {
        jalan.keluaran = (jalan.keluaran + potongan.toString()).slice(-BATAS_KELUARAN);
        const tautanBaru = tautanLoginClaude(jalan.keluaran);
        if (tautanBaru === null) return;
        jalan.tautan = tautanBaru;
        // Tautan dianggap utuh bila sudah ada karakter pemisah sesudahnya (spasi, kutip, baris baru).
        const posisi = jalan.keluaran.indexOf(tautanBaru);
        if (posisi + tautanBaru.length < jalan.keluaran.length) siapTautan();
      };
      proses.stdout.on("data", baca);
      proses.stderr.on("data", baca);
      proses.on("error", () => jalan.akhiri("gagal"));
      proses.on("close", (kode) => jalan.akhiri(kode === 0 ? "berhasil" : "gagal"));
    });
    this.jalan = jalan;
    await tautanSiap;
    return { tautan: jalan.tautan, hasil: jalan.hasil };
  }

  /** Tautan sign-in dari login yang sedang berjalan, atau `null`. */
  tautan(): string | null {
    return this.jalan?.tautan ?? null;
  }

  /** Batalkan login yang sedang menunggu. Tidak ada efek bila tidak ada yang berjalan. */
  batal(): void {
    const jalan = this.jalan;
    if (!jalan) return;
    (this.opsi.bunuh ?? bunuhPohonClaude)(jalan.proses);
    jalan.akhiri("batal");
  }
}
