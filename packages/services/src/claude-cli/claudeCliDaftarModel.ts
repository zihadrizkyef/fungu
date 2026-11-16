/**
 * Ambil daftar model dari binary `claude` (T-208). Satu proses per pemanggilan:
 * kirim `control_request initialize` lewat stdin stream-json, baca balasannya, lalu matikan proses.
 * Tidak membaca token atau berkas login (K-03).
 */
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import {
  barisInisialisasiClaude,
  uraiBarisDaftarModelClaude,
  type ModelClaudeCli,
} from "@zcode/shared/claude-cli";
import { bunuhPohonClaude, type ProsesLogin } from "./claudeCliLogin.js";

/** Batas waktu menunggu balasan `initialize` (ms). Lewat batas = pakai alias cadangan. */
export const BATAS_DAFTAR_MODEL_MS = 30_000;

/** Proses yang juga punya stdin untuk mengirim `initialize`. */
export interface ProsesDaftar extends ProsesLogin {
  stdin?: {
    write(potongan: string): unknown;
    on(kejadian: "error", fn: () => void): unknown;
  };
}

export type FungsiBukaDaftar = (perintah: string, args: string[], cwd: string) => ProsesDaftar;

const bukaAsli: FungsiBukaDaftar = (perintah, args, cwd) =>
  spawn(perintah, args, {
    cwd,
    stdio: "pipe",
    windowsHide: true,
  }) as unknown as ProsesDaftar;

export interface OpsiDaftarModel {
  perintah?: string;
  batasMs?: number;
  /** Nama khusus agar tidak bentrok dengan `buka` milik login. */
  bukaDaftar?: FungsiBukaDaftar;
  bunuhDaftar?: (proses: ProsesLogin) => void;
}

/**
 * Tanya CLI daftar modelnya. Gagal, proses mati, atau lewat batas waktu: `null`.
 * Pemanggil yang memutuskan alias cadangan (`daftarModelClaudeView`).
 */
export function ambilDaftarModelClaude(opsi: OpsiDaftarModel = {}): Promise<ModelClaudeCli[] | null> {
  const buka = opsi.bukaDaftar ?? bukaAsli;
  const bunuh = opsi.bunuhDaftar ?? bunuhPohonClaude;
  const batas = opsi.batasMs ?? BATAS_DAFTAR_MODEL_MS;
  return new Promise((selesai) => {
    let proses: ProsesDaftar;
    try {
      proses = buka(
        opsi.perintah ?? "claude",
        ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose"],
        tmpdir(),
      );
      // Batas waktu dimulai dari sini; `batasMs` default 30 dtk (K-38).
    } catch {
      selesai(null);
      return;
    }

    let sisa = "";
    let tuntas = false;
    const akhiri = (hasil: ModelClaudeCli[] | null): void => {
      if (tuntas) return;
      tuntas = true;
      clearTimeout(pewaktu);
      bunuh(proses);
      selesai(hasil);
    };
    const pewaktu = setTimeout(() => akhiri(null), batas);

    proses.stdout.on("data", (potongan: Buffer | string) => {
      sisa += potongan.toString();
      const baris = sisa.split("\n");
      sisa = baris.pop() ?? "";
      for (const b of baris) {
        const hasil = uraiBarisDaftarModelClaude(b);
        if (hasil) {
          akhiri(hasil);
          return;
        }
      }
    });
    proses.on("error", () => akhiri(null));
    proses.on("close", () => akhiri(null));
    proses.stdin?.on("error", () => undefined);
    proses.stdin?.write(barisInisialisasiClaude());
  });
}
