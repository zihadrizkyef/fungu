/**
 * Runtime chat Claude (T-209): satu proses `claude` per chat. Proses tetap hidup antar giliran,
 * stdin menerima pesan stream-json, stdout dibaca baris demi baris lalu diteruskan sebagai peristiwa.
 * Tidak membaca token atau berkas login (K-03). Tidak menyimpan apa pun (penyimpanan di T-212).
 */
import { spawn } from "node:child_process";
import {
  LineSplitter,
  ambilPotonganChatClaude,
  bacaHasilGiliranChat,
  barisInterruptChat,
  barisPesanUserChat,
  bersihkanEnvChat,
  parseLine,
  susunArgumenChatClaude,
  type ClaudeEvent,
  type HasilGiliranChat,
} from "@zcode/shared/claude-cli";
import { bunuhPohonClaude, type ProsesLogin } from "./claudeCliLogin.js";

/** Batas menunggu `result` setelah `interrupt`. Lewat batas = proses dibunuh (giliran berikutnya pakai `--resume`). */
export const BATAS_HENTIKAN_CHAT_MS = 5_000;

/** Batas karakter stderr yang disimpan untuk pesan galat. */
const BATAS_STDERR = 2_000;

/** Bagian proses anak yang dipakai runtime. Test memberi versi palsu. */
export interface ProsesChat {
  pid?: number;
  kill?(sinyal?: NodeJS.Signals): boolean;
  on(kejadian: "error", fn: (galat: Error) => void): unknown;
  on(kejadian: "close", fn: (kode: number | null, sinyal: string | null) => void): unknown;
  stdin: {
    write(potongan: string): unknown;
    end(): unknown;
    on(kejadian: "error", fn: () => void): unknown;
  };
  stdout: {
    setEncoding(kode: BufferEncoding): unknown;
    on(kejadian: "data", fn: (potongan: Buffer | string) => void): unknown;
  };
  stderr: {
    setEncoding(kode: BufferEncoding): unknown;
    on(kejadian: "data", fn: (potongan: Buffer | string) => void): unknown;
  };
}

export type FungsiSpawnChat = (
  perintah: string,
  args: string[],
  opsi: { cwd?: string; env?: NodeJS.ProcessEnv },
) => ProsesChat;

const spawnAsli: FungsiSpawnChat = (perintah, args, opsi) =>
  spawn(perintah, args, {
    cwd: opsi.cwd,
    env: opsi.env,
    stdio: "pipe",
    windowsHide: true,
  }) as unknown as ProsesChat;

/** Peristiwa yang dikirim runtime ke pemanggil (nanti: projeksi v4 di T-209 lanjutan, kartu tool di T-210). */
export type PeristiwaChat =
  /** `session_id` Claude pertama kali terlihat. Disimpan pemanggil untuk `--resume` (T-212). */
  | { tipe: "sesi"; sessionId: string }
  /** Teks atau thinking yang tumbuh bertahap. */
  | { tipe: "potongan"; jenis: "teks" | "thinking"; potongan: string }
  /** Setiap baris yang dikenali parser, termasuk potongan. Untuk kartu tool (T-210) dan sistem (T-223). */
  | { tipe: "event"; event: ClaudeEvent }
  /** Akhir giliran. `hasil` null = giliran berakhir karena proses mati. */
  | { tipe: "giliran_selesai"; hasil: HasilGiliranChat | null; dihentikan: boolean }
  /** Galat yang tidak mematikan chat, misalnya baris rusak. */
  | { tipe: "galat"; pesan: string }
  /** Proses keluar. Setelah ini `kirim` tidak bisa dipakai lagi. */
  | {
      tipe: "keluar";
      kode: number | null;
      sinyal: string | null;
      galat: string | null;
      dihentikan: boolean;
    };

export interface OpsiChatClaude {
  /** Nama binary yang dijalankan. Default `claude`. Isi dengan lokasi dari deteksi (T-206) bila perlu. */
  perintah?: string;
  folderKerja?: string;
  /** Pilihan model sesi (`--model`). */
  model?: string | null;
  /** Pilihan effort sesi (`--effort`). */
  effort?: string | null;
  /** `session_id` Claude dari sesi sebelumnya (`--resume`). */
  lanjutDari?: string | null;
  /** Env dasar; default `process.env`. Selalu dibersihkan lewat `bersihkanEnvChat`. */
  env?: NodeJS.ProcessEnv;
  spawnFn?: FungsiSpawnChat;
  bunuhFn?: (proses: ProsesChat) => void;
  batasHentikanMs?: number;
  onPeristiwa: (peristiwa: PeristiwaChat) => void;
}

/**
 * Satu chat Claude. Satu proses per objek. Giliran dikirim lewat `kirim`, dihentikan lewat `hentikanGiliran`,
 * dan proses ditutup lewat `tutup`. Satu giliran berjalan dalam satu waktu (antrean di T-220).
 */
export class ChatClaude {
  private readonly proses: ProsesChat;
  private readonly pemecah = new LineSplitter();
  private readonly bunuh: (proses: ProsesChat) => void;
  private readonly batasHentikan: number;
  private readonly onPeristiwa: (peristiwa: PeristiwaChat) => void;
  private stderrAkhir = "";
  private sesi: string | null = null;
  private giliranAktif = false;
  private hentikanDiminta = false;
  private pewaktuHentikan: ReturnType<typeof setTimeout> | null = null;
  private selesai = false;
  private dibunuh = false;
  private idHentikan = 0;
  /** Terpenuhi saat proses benar-benar keluar. */
  readonly tamat: Promise<void>;

  constructor(opsi: OpsiChatClaude) {
    this.onPeristiwa = opsi.onPeristiwa;
    // bunuhPohonClaude hanya memakai `pid` dan `kill`, jadi aman dipanggil dengan proses chat.
    this.bunuh = opsi.bunuhFn ?? ((p) => bunuhPohonClaude(p as unknown as ProsesLogin));
    this.batasHentikan = opsi.batasHentikanMs ?? BATAS_HENTIKAN_CHAT_MS;
    const spawnFn = opsi.spawnFn ?? spawnAsli;
    const env = bersihkanEnvChat(opsi.env ?? process.env);
    this.proses = spawnFn(opsi.perintah ?? "claude", susunArgumenChatClaude(opsi), {
      cwd: opsi.folderKerja,
      env,
    });

    this.proses.stdout.setEncoding("utf8");
    this.proses.stderr.setEncoding("utf8");
    this.proses.stdout.on("data", (p) => {
      for (const baris of this.pemecah.push(String(p))) this.tangani(baris);
    });
    this.proses.stderr.on("data", (p) => {
      this.stderrAkhir = (this.stderrAkhir + String(p)).slice(-BATAS_STDERR);
    });
    // Tulis ke stdin yang sudah tertutup memicu 'error'. Jangan sampai menjatuhkan aplikasi.
    this.proses.stdin.on("error", () => undefined);

    this.tamat = new Promise<void>((selesaiTamat) => {
      this.proses.on("error", (galat) => {
        this.akhiri(null, null, galat.message);
        selesaiTamat();
      });
      this.proses.on("close", (kode, sinyal) => {
        const sisa = this.pemecah.rest();
        if (sisa !== null) this.tangani(sisa);
        const galat =
          kode !== 0 && !this.dibunuh ? this.stderrAkhir.trim() || `kode keluar ${kode}` : null;
        this.akhiri(kode, sinyal, galat);
        selesaiTamat();
      });
    });
  }

  /** Proses masih hidup. */
  get hidup(): boolean {
    return !this.selesai;
  }

  /** Giliran sedang berjalan (sudah dikirim, belum ada `result`). */
  get sedangGiliran(): boolean {
    return this.giliranAktif;
  }

  /** Kirim pesan user sebagai giliran baru. Melempar bila proses mati atau giliran masih berjalan. */
  kirim(isi: string): void {
    if (this.selesai || this.dibunuh) throw new Error("Proses Claude sudah berhenti");
    if (this.giliranAktif) throw new Error("Giliran Claude masih berjalan");
    this.giliranAktif = true;
    this.hentikanDiminta = false;
    this.proses.stdin.write(barisPesanUserChat(isi));
  }

  /**
   * Hentikan giliran yang berjalan lewat `interrupt`. Proses tetap hidup.
   * Bila CLI tidak menjawab dengan `result` dalam batas waktu, proses dibunuh.
   */
  hentikanGiliran(): void {
    if (this.selesai || !this.giliranAktif || this.hentikanDiminta) return;
    this.hentikanDiminta = true;
    this.proses.stdin.write(barisInterruptChat(`fungu-hentikan-${++this.idHentikan}`));
    this.pewaktuHentikan = setTimeout(() => {
      this.pewaktuHentikan = null;
      if (this.giliranAktif) this.matikanProses();
    }, this.batasHentikan);
  }

  /** Tutup chat: tutup stdin lalu bunuh pohon proses. Terpenuhi saat proses keluar. */
  tutup(): Promise<void> {
    if (this.selesai) return this.tamat;
    this.proses.stdin.end();
    this.matikanProses();
    return this.tamat;
  }

  private matikanProses(): void {
    if (this.dibunuh || this.selesai) return;
    this.dibunuh = true;
    if (this.pewaktuHentikan !== null) {
      clearTimeout(this.pewaktuHentikan);
      this.pewaktuHentikan = null;
    }
    this.bunuh(this.proses);
  }

  private tangani(baris: string): void {
    const hasil = parseLine(baris);
    if (!hasil.ok) {
      this.onPeristiwa({ tipe: "galat", pesan: "Baris dari Claude tidak bisa dibaca." });
      return;
    }
    const { event } = hasil;
    const raw = event.raw;
    // Pesan kontrol dan keep-alive belum dipakai (izin di T-211). Jangan jadi event percakapan.
    if (
      raw.type === "keep_alive" ||
      raw.type === "control_request" ||
      raw.type === "control_response" ||
      raw.type === "control_cancel_request"
    ) {
      return;
    }

    if (event.sessionId && event.sessionId !== this.sesi) {
      this.sesi = event.sessionId;
      this.onPeristiwa({ tipe: "sesi", sessionId: event.sessionId });
    }
    this.onPeristiwa({ tipe: "event", event });

    const potongan = ambilPotonganChatClaude(raw);
    if (potongan) this.onPeristiwa({ tipe: "potongan", ...potongan });

    const hasilGiliran = bacaHasilGiliranChat(raw);
    if (hasilGiliran && this.giliranAktif) {
      this.giliranAktif = false;
      const dihentikan = this.hentikanDiminta;
      this.hentikanDiminta = false;
      if (this.pewaktuHentikan !== null) {
        clearTimeout(this.pewaktuHentikan);
        this.pewaktuHentikan = null;
      }
      this.onPeristiwa({ tipe: "giliran_selesai", hasil: hasilGiliran, dihentikan });
    }
  }

  private akhiri(kode: number | null, sinyal: string | null, galat: string | null): void {
    if (this.selesai) return;
    this.selesai = true;
    if (this.pewaktuHentikan !== null) {
      clearTimeout(this.pewaktuHentikan);
      this.pewaktuHentikan = null;
    }
    const dihentikan = this.dibunuh;
    if (this.giliranAktif) {
      // Proses mati di tengah giliran: tutup giliran tanpa hasil, supaya UI tidak menunggu selamanya.
      this.giliranAktif = false;
      this.onPeristiwa({ tipe: "giliran_selesai", hasil: null, dihentikan });
    }
    if (galat !== null && !dihentikan) this.onPeristiwa({ tipe: "galat", pesan: galat });
    this.onPeristiwa({
      tipe: "keluar",
      kode,
      sinyal,
      galat: dihentikan ? null : galat,
      dihentikan,
    });
  }
}
