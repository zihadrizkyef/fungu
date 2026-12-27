/**
 * Fungu (docs/fungu/composer-markdown.md): subset markdown pesan pengguna — blok kode, kode inline,
 * kutipan, dan daftar. Satu tata bahasa untuk composer (dekorasi) dan bubble (render). Offset
 * selalu mengacu ke teks masukan.
 */
export interface PromptListItem {
  depth: number;
  marker: string;
  text: string;
  start: number;
}

export type PromptBlock =
  | { type: "text"; start: number; end: number; text: string }
  | {
      type: "code";
      start: number;
      end: number;
      language: string;
      content: string;
      fenceLength: number;
      /** Awal baris pagar penutup; `undefined` bila blok belum ditutup. */
      closeStart?: number;
    }
  | { type: "quote"; start: number; end: number; text: string; markerStarts: number[] }
  | { type: "list"; start: number; end: number; ordered: boolean; items: PromptListItem[] };

export type PromptInlinePart =
  | { type: "text"; text: string }
  | { type: "code"; text: string; start: number; end: number; fenceLength: number };
