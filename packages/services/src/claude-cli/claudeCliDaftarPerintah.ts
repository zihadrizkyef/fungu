/**
 * Ambil menu `/` dari binary `claude` (T-215). Satu proses initialize per folder kerja,
 * hasil di-cache selama aplikasi hidup; kegagalan tidak di-cache. Tanpa membaca token (K-03).
 */
import { spawn } from "node:child_process";
import {
  barisInisialisasiClaude,
  uraiBarisPerintahClaude,
  type PerintahClaudeCli,
} from "@zcode/shared/claude-cli";
import { bunuhPohonClaude, type ProsesLogin } from "./claudeCliLogin.js";
import {
  BATAS_DAFTAR_MODEL_MS,
  type FungsiBukaDaftar,
  type OpsiDaftarModel,
} from "./claudeCliDaftarModel.js";

/** Proses dengan stdin untuk mengirim `initialize`. */
interface ProsesPerintah extends ProsesLogin {
  stdin?: { write(potongan: string): unknown; on(kejadian: "error", fn: () => void): unknown };
}

const bukaAsli: FungsiBukaDaftar = (perintah, args, cwd) =>
  spawn(perintah, args, { cwd, stdio: "pipe", windowsHide: true }) as unknown as ProsesPerintah;

const simpanan = new Map<string, Promise<PerintahClaudeCli[] | null>>();

/** Jalankan `initialize` sekali per folder kerja dan baca `commands`. */
export function ambilDaftarPerintahClaude(
  folder: string,
  opsi: OpsiDaftarModel = {},
): Promise<PerintahClaudeCli[] | null> {
  const kunci = folder;
  const tersimpan = simpanan.get(kunci);
  if (tersimpan) return tersimpan;
  const janji = tanya(folder, opsi).then((hasil) => {
    if (hasil === null) simpanan.delete(kunci);
    return hasil;
  });
  simpanan.set(kunci, janji);
  return janji;
}

function tanya(folder: string, opsi: OpsiDaftarModel): Promise<PerintahClaudeCli[] | null> {
  const buka = opsi.bukaDaftar ?? bukaAsli;
  const bunuh = opsi.bunuhDaftar ?? bunuhPohonClaude;
  const batas = opsi.batasMs ?? BATAS_DAFTAR_MODEL_MS;
  return new Promise((selesai) => {
    let proses: ProsesPerintah;
    try {
      proses = buka(
        opsi.perintah ?? "claude",
        ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose"],
        folder,
      ) as ProsesPerintah;
    } catch {
      selesai(null);
      return;
    }
    let sisa = "";
    let tuntas = false;
    const akhiri = (hasil: PerintahClaudeCli[] | null): void => {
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
        const hasil = uraiBarisPerintahClaude(b);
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
