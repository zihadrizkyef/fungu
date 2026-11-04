/**
 * Urai aliran SSE dari `POST {base}/chat/completions` (murni, tanpa jaringan).
 * Satu baris `data: {...}` = satu potongan jawaban; potongan tool call datang bertahap
 * dan digabung pemanggil lewat `index`.
 */

/** Potongan satu tool call; `argumen` berupa teks JSON yang datang bertahap. */
export interface PotonganTool {
  index: number
  id: string | null
  nama: string | null
  argumen: string
}

export interface DeltaOpenai {
  /** Teks jawaban baru. */
  teks: string | null
  /** Teks "cara mikir" (gateway yang mendukung, mis. `reasoning_content`). */
  pikiran: string | null
  tool: PotonganTool | null
  /** `finish_reason` akhir, mis. `stop` atau `tool_calls`. */
  selesai: string | null
  /** Pemakaian token dari baris terakhir (`stream_options.include_usage`). */
  token: { masuk: number; keluar: number } | null
}

/** Potongan teks SSE → baris `data:` utuh. Menyimpan sisa baris yang belum lengkap. */
export class PemecahSSE {
  private sisa = ''

  masuk(potongan: string): string[] {
    this.sisa += potongan
    const bagian = this.sisa.split('\n')
    this.sisa = bagian.pop() ?? ''
    const hasil: string[] = []
    for (const baris of bagian) {
      const bersih = baris.trim()
      if (!bersih.startsWith('data:')) continue
      const isi = bersih.slice(5).trim()
      if (isi !== '') hasil.push(isi)
    }
    return hasil
  }

  /** Sisa yang belum berakhir baris (dipanggil saat aliran habis). */
  sisaAkhir(): string {
    const sisa = this.sisa.trim()
    this.sisa = ''
    return sisa.startsWith('data:') ? sisa.slice(5).trim() : ''
  }
}

const adalahObjek = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const angka = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/**
 * Satu payload `data:` → potongan yang bisa dipakai. `null` untuk `[DONE]`, baris rusak,
 * atau potongan yang tidak membawa apa pun.
 */
export function uraiDataOpenai(data: string): DeltaOpenai | null {
  if (data === '[DONE]') return null
  let mentah: unknown
  try {
    mentah = JSON.parse(data)
  } catch {
    return null
  }
  if (!adalahObjek(mentah)) return null

  // Galat dari gateway biasanya datang sebagai objek `error`, bukan potongan pilihan.
  if (adalahObjek(mentah.error)) return null

  const pilihan = Array.isArray(mentah.choices) ? mentah.choices.filter(adalahObjek) : []
  const pertama = pilihan[0]
  const delta = pertama && adalahObjek(pertama.delta) ? pertama.delta : null
  const teks =
    delta && typeof delta.content === 'string' && delta.content !== '' ? delta.content : null
  const pikiran =
    delta && typeof delta.reasoning_content === 'string' && delta.reasoning_content !== ''
      ? delta.reasoning_content
      : null
  const selesai =
    pertama && typeof pertama.finish_reason === 'string' && pertama.finish_reason !== ''
      ? pertama.finish_reason
      : null
  const pemakaian = adalahObjek(mentah.usage)
    ? { masuk: angka(mentah.usage.prompt_tokens), keluar: angka(mentah.usage.completion_tokens) }
    : null
  const tool = potonganTool(delta)

  if (
    teks === null &&
    pikiran === null &&
    tool === null &&
    selesai === null &&
    pemakaian === null
  ) {
    return null
  }
  return { teks, pikiran, tool, selesai, token: pemakaian }
}

/** Potongan `tools` bertahap: `{index, id?, function:{name?, arguments?}}`. */
function potonganTool(delta: Record<string, unknown> | null): PotonganTool | null {
  const daftar =
    delta && Array.isArray(delta.tool_calls) ? delta.tool_calls.filter(adalahObjek) : []
  const satu = daftar[0]
  if (!satu) return null
  const fungsi = adalahObjek(satu.function) ? satu.function : {}
  return {
    index: typeof satu.index === 'number' ? satu.index : 0,
    id: typeof satu.id === 'string' && satu.id !== '' ? satu.id : null,
    nama: typeof fungsi.name === 'string' && fungsi.name !== '' ? fungsi.name : null,
    argumen: typeof fungsi.arguments === 'string' ? fungsi.arguments : ''
  }
}
