/** Logika murni untuk diagram Mermaid di jawaban AI (T-083). */

/** Blok kode berbahasa `mermaid` digambar sebagai diagram. */
export function adalahMermaid(bahasa: string | null): boolean {
  return bahasa !== null && bahasa.toLowerCase() === 'mermaid'
}

/** Tema Mermaid mengikuti tema aplikasi (`<html data-theme>`). */
export function temaMermaid(temaAplikasi: string | undefined): 'dark' | 'default' {
  return temaAplikasi === 'gelap' ? 'dark' : 'default'
}

/** Kode kosong atau cuma spasi tidak perlu digambar. */
export function kodeDiagramKosong(kode: string): boolean {
  return kode.trim() === ''
}

let hitung = 0
/** Id elemen unik per render; Mermaid memakainya untuk nama `<svg>` sementara. */
export function idDiagramBaru(): string {
  hitung += 1
  return `fungu-mermaid-${hitung}`
}
