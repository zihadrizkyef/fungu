/**
 * Jalur cepat memasang server MCP (T-168): membaca blok JSON yang ditempel dari README /
 * dokumentasi, satu baris perintah, atau `claude mcp add …`.
 *
 * Murni — tanpa React, tanpa `window.fungu`, tanpa berkas — supaya bisa dites langsung.
 * Hasilnya belum menyentuh database: pemanggil yang menyimpan, dan nilai bertanda
 * `rahasia` akan dipindah ke Credential Manager oleh main (K-24).
 */

import {
  POLA_NAMA_MCP,
  kunciRahasiaMcp,
  namaUnikMcp,
  pesanNamaMcp,
  sanitasiNamaMcp
} from '@shared/mcp'

/** Aturan rahasia/nama dipakai main juga (impor dari CLI), jadi tinggal di `@shared/mcp`. */
export { kunciRahasiaMcp as kunciRahasia, namaUnikMcp, sanitasiNamaMcp }

/** Satu variabel lingkungan / header yang ikut dari tempelan. */
export interface EnvTempel {
  kunci: string
  nilai: string
  /** Kunci yang namanya mirip token/kunci → langsung masuk Credential Manager. */
  rahasia: boolean
}

/** Satu server hasil bacaan, siap jadi draf atau langsung disimpan. */
export interface ServerTempel {
  nama: string
  jenis: 'stdio' | 'http'
  perintah: string
  argumen: string[]
  url: string
  env: EnvTempel[]
  /** Catatan kecil untuk ditampilkan di dialog, mis. “sse diperlakukan sebagai HTTP”. */
  catatan: string[]
}

export type HasilTempelJson = { server: ServerTempel[] } | { galat: string }
export type HasilTempelPerintah = { server: ServerTempel } | { galat: string }

/**
 * Nama usulan dari nama paket / berkas: buang prefiks `server-`/`mcp-` dan sufiks
 * `-mcp`/`-server`, lalu sanitasi.
 * `@modelcontextprotocol/server-github` → `github`, `path/figma-mcp.js` → `figma`.
 */
export function namaDariPaket(paket: string): string {
  const berkas =
    paket
      .trim()
      .replace(/[\\/]+$/, '')
      .split(/[\\/]/)
      .pop() ?? ''
  let nama = berkas.replace(/\.(c|m)?[jt]s$/i, '')
  nama = nama.replace(/^(@[^/]+\/)+/, '')
  for (let i = 0; i < 3; i += 1) {
    const sebelum = nama
    nama = nama.replace(/^(server|mcp)[-_]/i, '').replace(/[-_](server|mcp)$/i, '')
    if (sebelum === nama) break
  }
  return sanitasiNamaMcp(nama === '' ? berkas : nama)
}

/** Pecah satu baris perintah jadi argumen; tanda kutip tunggal/ganda dihormati. */
export function pecahBarisPerintah(teks: string): string[] {
  const hasil: string[] = []
  let kini = ''
  let kutip: '"' | "'" | null = null
  let adaIsi = false
  for (let i = 0; i < teks.length; i += 1) {
    const c = teks[i]
    if (kutip !== null) {
      if (c === kutip) {
        kutip = null
        continue
      }
      if (c === '\\' && kutip === '"' && i + 1 < teks.length) {
        i += 1
        kini += teks[i]
        continue
      }
      kini += c
      continue
    }
    if (c === '"' || c === "'") {
      kutip = c
      adaIsi = true
      continue
    }
    if (/\s/.test(c)) {
      if (adaIsi || kini !== '') hasil.push(kini)
      kini = ''
      adaIsi = false
      continue
    }
    kini += c
    adaIsi = true
  }
  if (adaIsi || kini !== '') hasil.push(kini)
  return hasil
}

/** Nilai env/header dari objek JSON: hanya string (dan angka/boolean dijadikan teks). */
function envDari(nilai: unknown): EnvTempel[] {
  if (typeof nilai !== 'object' || nilai === null || Array.isArray(nilai)) return []
  const hasil: EnvTempel[] = []
  for (const [kunci, isi] of Object.entries(nilai as Record<string, unknown>)) {
    if (typeof isi !== 'string' && typeof isi !== 'number' && typeof isi !== 'boolean') continue
    const teks = String(isi)
    hasil.push({ kunci, nilai: teks, rahasia: kunciRahasiaMcp(kunci) })
  }
  return hasil
}

function teksDari(nilai: unknown): string {
  return typeof nilai === 'string' ? nilai.trim() : ''
}

function daftarTeks(nilai: unknown): string[] {
  if (!Array.isArray(nilai)) return []
  return nilai
    .filter((a): a is string | number => typeof a === 'string' || typeof a === 'number')
    .map((a) => String(a))
    .filter((a) => a !== '')
}

function objek(nilai: unknown): Record<string, unknown> | null {
  return typeof nilai === 'object' && nilai !== null && !Array.isArray(nilai)
    ? (nilai as Record<string, unknown>)
    : null
}

/** Satu entri `mcpServers` → `ServerTempel`; `null` bila tidak dikenali. */
function serverDariEntri(nama: string, entri: unknown): ServerTempel | null {
  const isi = objek(entri)
  if (isi === null) return null
  const catatan: string[] = []
  const url = teksDari(isi.url)
  if (url !== '') {
    const tipe = teksDari(isi.type).toLowerCase()
    if (tipe === 'sse') catatan.push('“sse” diperlakukan sebagai HTTP.')
    const headers = isi.headers === undefined ? isi.env : isi.headers
    return {
      nama,
      jenis: 'http',
      perintah: '',
      argumen: [],
      url,
      env: envDari(headers),
      catatan
    }
  }
  const perintah = teksDari(isi.command)
  if (perintah === '') return null
  return {
    nama,
    jenis: 'stdio',
    perintah,
    argumen: daftarTeks(isi.args),
    url: '',
    env: envDari(isi.env),
    catatan
  }
}

/** `JSON.parse` yang tidak melempar; `undefined` = tidak terbaca. */
function parseJson(teks: string): unknown {
  try {
    return JSON.parse(teks.replace(/^\uFEFF/, ''))
  } catch {
    return undefined
  }
}

/**
 * Coba beberapa bentuk, urut: JSON utuh, potongan `"nama": { … }` yang dibungkus,
 * lalu blok `{ … }` di dalam kalimat dokumentasi.
 */
function cobaParse(teks: string): unknown {
  const langsung = parseJson(teks)
  if (langsung !== undefined) return langsung
  // Potongan README tanpa kurung kurawal terluar.
  if (/^\s*["'][^"']+["']\s*:/.test(teks)) {
    const dibungkus = parseJson(`{${teks}}`)
    if (dibungkus !== undefined) return dibungkus
  }
  const awal = teks.indexOf('{')
  const akhir = teks.lastIndexOf('}')
  if (awal >= 0 && akhir > awal) return parseJson(teks.slice(awal, akhir + 1))
  return undefined
}

/**
 * Urai tempelan JSON. Bentuk yang diterima:
 * - `{ "mcpServers": { "nama": { … } } }` (boleh banyak),
 * - `{ "nama": { … } }` (objek server tunggal tanpa pembungkus),
 * - potongan README `"nama": { … }` tanpa kurung kurawal terluar,
 * - teks yang mengelilingi blok JSON (mis. kalimat dari dokumentasi).
 *
 * Entri stdio memakai `command`/`args`/`env`; entri http `type`/`url`/`headers`.
 */
export function uraiTempelJson(teks: string): HasilTempelJson {
  const bersih = teks.trim()
  if (bersih === '') return { galat: 'Belum ada yang ditempel.' }

  const data = cobaParse(bersih)
  const isi = objek(data)
  if (isi === null) {
    return {
      galat:
        'Tidak terbaca sebagai JSON. Tempel objek `{ "mcpServers": { … } }` atau satu perintah.'
    }
  }

  const catatanUmum: string[] = []
  let kandidat: Array<[string, unknown]>
  if (objek(isi.mcpServers) !== null) {
    kandidat = Object.entries(objek(isi.mcpServers) as Record<string, unknown>)
  } else if (isi.command !== undefined || isi.url !== undefined) {
    return {
      galat:
        'Objek ini satu server tanpa nama. Bungkus dengan namanya, mis. `{ "github": { … } }`, atau pakai “Tempel perintah”.'
    }
  } else {
    // `{ "nama": { … } }` — hanya entri yang berbentuk objek.
    kandidat = Object.entries(isi).filter(([, v]) => objek(v) !== null)
  }

  const server: ServerTempel[] = []
  const dipakai = new Set<string>()
  for (const [namaMentah, entri] of kandidat) {
    const nama = namaUnikMcp(namaMentah, dipakai)
    if (nama !== sanitasiNamaMcp(namaMentah)) {
      catatanUmum.push(`Nama “${namaMentah}” disesuaikan jadi “${nama}”.`)
    }
    const server1 = serverDariEntri(nama, entri)
    if (server1 === null) {
      catatanUmum.push(`“${namaMentah}” dilewati: tidak ada command atau url.`)
      continue
    }
    dipakai.add(nama)
    server.push(server1)
  }

  if (server.length === 0) {
    return { galat: 'Tidak ada server yang bisa dibaca dari tempelan ini.' }
  }
  // Catatan umum ditempel di server pertama supaya tetap terlihat di dialog.
  if (catatanUmum.length > 0) server[0].catatan.push(...catatanUmum)
  return { server }
}

/** Buang prefiks `claude` / `claude.exe` dari perintah pertama. */
function perintahClaude(token: string): boolean {
  return /^claude(\.exe|\.cmd)?$/i.test(token.split(/[\\/]/).pop() ?? '')
}

interface IsiMcpAdd {
  nama: string
  jenis: 'stdio' | 'http'
  perintah: string
  argumen: string[]
  url: string
  env: EnvTempel[]
  catatan: string[]
}

/** `claude mcp add …` → isian server. `null` bila tidak ada nama/perintah sama sekali. */
function bacaMcpAdd(token: string[]): IsiMcpAdd | null {
  let nama = ''
  let transport = 'stdio'
  const env: EnvTempel[] = []
  const catatan: string[] = []
  const sisa: string[] = []
  let setelahPemisah = false

  for (let i = 0; i < token.length; i += 1) {
    const t = token[i]
    if (setelahPemisah) {
      sisa.push(t)
      continue
    }
    if (t === '--') {
      setelahPemisah = true
      continue
    }
    const pasangan = t.match(/^--(env|header)=(.+)$/)
    if (pasangan) {
      const isi = pasangan[2]
      if (pasangan[1] === 'header') {
        const pisah = isi.indexOf(':')
        const kunci = pisah > 0 ? isi.slice(0, pisah).trim() : isi
        const nilai = pisah > 0 ? isi.slice(pisah + 1).trim() : ''
        env.push({ kunci, nilai, rahasia: kunciRahasiaMcp(kunci) })
      } else {
        const pisah = isi.indexOf('=')
        const kunci = pisah > 0 ? isi.slice(0, pisah).trim() : isi
        const nilai = pisah > 0 ? isi.slice(pisah + 1) : ''
        env.push({ kunci, nilai, rahasia: kunciRahasiaMcp(kunci) })
      }
      continue
    }
    if (t === '-e' || t === '--env' || t === '-H' || t === '--header') {
      const isi = token[i + 1] ?? ''
      i += 1
      if (t === '-H' || t === '--header') {
        const pisah = isi.indexOf(':')
        const kunci = pisah > 0 ? isi.slice(0, pisah).trim() : isi
        const nilai = pisah > 0 ? isi.slice(pisah + 1).trim() : ''
        env.push({ kunci, nilai, rahasia: kunciRahasiaMcp(kunci) })
      } else {
        const pisah = isi.indexOf('=')
        const kunci = pisah > 0 ? isi.slice(0, pisah).trim() : isi
        const nilai = pisah > 0 ? isi.slice(pisah + 1) : ''
        env.push({ kunci, nilai, rahasia: kunciRahasiaMcp(kunci) })
      }
      continue
    }
    if (t === '--transport' || t === '-t') {
      transport = (token[i + 1] ?? 'stdio').toLowerCase()
      i += 1
      continue
    }
    if (t.startsWith('--transport=')) {
      transport = t.slice('--transport='.length).toLowerCase()
      continue
    }
    if (t === '-s' || t === '--scope') {
      i += 1
      continue
    }
    if (t.startsWith('-')) continue
    if (nama === '') {
      nama = t
      continue
    }
    sisa.push(t)
  }

  const http = transport === 'http' || transport === 'sse'
  if (http && transport === 'sse') catatan.push('“sse” diperlakukan sebagai HTTP.')
  const url = http ? (sisa[0] ?? '') : ''
  const perintah = http ? '' : (sisa[0] ?? '')
  if (nama === '' || (http ? url === '' : perintah === '')) return null
  return {
    nama,
    jenis: http ? 'http' : 'stdio',
    perintah,
    argumen: http ? [] : sisa.slice(1),
    url,
    env,
    catatan
  }
}

/**
 * Urai satu baris perintah:
 * `npx -y @scope/server-github`, `uvx paket`, `node path/server.js`,
 * atau `claude mcp add <nama> [-e K=V]… [--transport http] [--] <cmd|url> [args…]`.
 * Nama server diusulkan dari nama paket, lalu disanitasi ke `POLA_NAMA_MCP`.
 */
export function uraiTempelPerintah(teks: string): HasilTempelPerintah {
  const bersih = teks.trim()
  if (bersih === '') return { galat: 'Belum ada perintah yang ditempel.' }
  const token = pecahBarisPerintah(bersih.replace(/\r?\n/g, ' '))
  if (token.length === 0) return { galat: 'Belum ada perintah yang ditempel.' }

  if (perintahClaude(token[0]) && token[1] === 'mcp' && token[2] !== undefined) {
    const sub = token[2].toLowerCase()
    if (sub !== 'add') {
      return {
        galat: `“claude mcp ${token[2]}” belum didukung di sini. Tempel JSON-nya, atau tulis “claude mcp add …”.`
      }
    }
    const isi = bacaMcpAdd(token.slice(3))
    if (isi === null) {
      return {
        galat:
          'Baris “claude mcp add” belum lengkap. Contoh: `claude mcp add github -e GITHUB_TOKEN=… -- npx -y @modelcontextprotocol/server-github`.'
      }
    }
    const pesan = pesanNamaMcp(isi.nama)
    return {
      server: {
        ...isi,
        nama: pesan === null && POLA_NAMA_MCP.test(isi.nama) ? isi.nama : sanitasiNamaMcp(isi.nama),
        catatan:
          pesan === null
            ? isi.catatan
            : [...isi.catatan, `Nama “${isi.nama}” dirapikan supaya sah dipakai.`]
      }
    }
  }

  const perintah = token[0]
  const argumen = token.slice(1)
  // Paket biasanya argumen terakhir yang bukan flag; `npx`/`uvx` sendiri cuma peluncur.
  const kandidat = argumen.filter((t) => !t.startsWith('-'))
  const paket = kandidat[kandidat.length - 1] ?? perintah
  return {
    server: {
      nama: namaDariPaket(paket),
      jenis: 'stdio',
      perintah,
      argumen,
      url: '',
      env: [],
      catatan: [`Nama diusulkan dari “${paket}”.`]
    }
  }
}

/** Tempelan ini kelihatan seperti JSON atau perintah? Dipakai dialog untuk memilih tab. */
export function tebakJenisTempel(teks: string): 'json' | 'perintah' | 'kosong' {
  const bersih = teks.trim()
  if (bersih === '') return 'kosong'
  if (bersih.startsWith('{') || /^\s*["'][^"']+["']\s*:/.test(bersih)) return 'json'
  if (/^\s*[[\]]/.test(bersih)) return 'json'
  return 'perintah'
}
