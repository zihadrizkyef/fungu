/** Bagian murni judul otomatis Claude (T-224), port dari legacy `judul.ts` (K-46). */
export const BATAS_JUDUL_MS = 45_000;
export const JUDUL_MAKS = 60;
const POTONG_MASUKAN = 600;

const potong = (teks: string, maks: number): string =>
  teks.length > maks ? `${teks.slice(0, maks)}…` : teks;

/** Prompt Haiku singkat: balas hanya judul, tanpa alat dan tanpa menyimpan sesi. */
export function susunPromptJudulClaude(pesanUser: string, jawaban: string | null): string {
  const bagian = [
    "Buat judul singkat (maksimal 6 kata) untuk percakapan ini, dalam bahasa yang sama dengan pesan user.",
    "Balas HANYA dengan judulnya: tanpa tanda kutip, tanpa titik di akhir, tanpa penjelasan.",
    "",
    `Pesan user:\n${potong(pesanUser.trim(), POTONG_MASUKAN)}`,
  ];
  if (jawaban && jawaban.trim() !== "")
    bagian.push("", `Jawaban asisten:\n${potong(jawaban.trim(), POTONG_MASUKAN)}`);
  return bagian.join("\n");
}

/** Rapikan balasan model jadi judul satu baris yang aman disimpan. */
export function bersihkanJudulClaude(mentah: string): string | null {
  const baris = mentah.split(/\r?\n/).find((b) => b.trim() !== "");
  if (!baris) return null;
  let hasil = baris
    .trim()
    .replace(/^(judul|title)\s*:\s*/i, "")
    .replace(/^[#>*\-\s]+/, "")
    .replace(/^["'“”‘’`]+|["'“”‘’`]+$/g, "")
    .replace(/[*_`]/g, "")
    .replace(/["'“”‘’`]+$/, "")
    .replace(/[.。]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (hasil === "") return null;
  if (hasil.length > JUDUL_MAKS) hasil = `${hasil.slice(0, JUDUL_MAKS - 1).trimEnd()}…`;
  return hasil;
}
