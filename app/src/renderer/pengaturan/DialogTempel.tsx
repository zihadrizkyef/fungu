/**
 * Dialog jalur cepat server MCP (T-168): tempel JSON, tempel satu baris perintah, atau
 * impor server yang sudah ada di konfigurasi CLI. Bentuknya mengikuti
 * `design/acuan/Fungu Server MCP.html`.
 *
 * Dialog ini tidak menyimpan apa pun sendiri — `onTambah` / `onImpor` di PanelMcp yang
 * memanggil IPC. Nama server sudah dibuat unik di sini supaya tidak bentrok dengan server
 * Fungu maupun server CLI (aturan K-66).
 */

import { useEffect, useMemo, useState, type JSX } from 'react'
import { namaUnikMcp } from '@shared/mcp'
import type { DaftarMcp, McpDariCli } from '@shared/tipe'
import {
  tebakJenisTempel,
  uraiTempelJson,
  uraiTempelPerintah,
  type ServerTempel
} from './mcp-tempel'

export type ModeTempel = 'json' | 'perintah' | 'impor'

const CONTOH_JSON = `{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": { "GITHUB_TOKEN": "ghp_…" }
    }
  }
}`

interface Props {
  mode: ModeTempel
  daftar: DaftarMcp
  sibuk: boolean
  onTutup: () => void
  /** Server hasil tempelan, namanya sudah unik dan siap disimpan. */
  onTambah: (server: ServerTempel[]) => void
  /** Nama server CLI yang dicentang untuk disalin jadi server Fungu. */
  onImpor: (nama: string[]) => void
}

/** Ringkasan satu server untuk baris hasil. */
function ringkasServer(server: ServerTempel): string {
  return server.jenis === 'http' ? server.url : [server.perintah, ...server.argumen].join(' ')
}

/** Ringkasan satu server CLI untuk baris impor. */
function ringkasCli(server: McpDariCli): string {
  if (server.isian.jenis === 'http') return server.isian.url ?? ''
  const bagian = [server.isian.perintah ?? '', ...server.isian.argumen]
  return bagian.filter((b) => b !== '').join(' ')
}

export function DialogTempel({
  mode,
  daftar,
  sibuk,
  onTutup,
  onTambah,
  onImpor
}: Props): JSX.Element {
  const [teks, setTeks] = useState('')
  const [dibuang, setDibuang] = useState<ReadonlySet<number>>(new Set())
  const [tidakDipilih, setTidakDipilih] = useState<ReadonlySet<string>>(new Set())

  useEffect(() => {
    const tekan = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onTutup()
      }
    }
    window.addEventListener('keydown', tekan, true)
    return () => window.removeEventListener('keydown', tekan, true)
  }, [onTutup])

  const impor = mode === 'impor'
  const jenis = impor ? 'impor' : tebakJenisTempel(teks)

  // Hasil baca tempelan + nama unik terhadap server Fungu, server CLI, dan sesama hasil.
  const rencana = useMemo((): { server: ServerTempel[]; galat: string | null } => {
    if (impor || jenis === 'kosong') return { server: [], galat: null }
    const hasil =
      jenis === 'json'
        ? uraiTempelJson(teks)
        : ((): { server: ServerTempel[] } | { galat: string } => {
            const satu = uraiTempelPerintah(teks)
            return 'galat' in satu ? satu : { server: [satu.server] }
          })()
    if ('galat' in hasil) return { server: [], galat: hasil.galat }
    const dipakai = new Set<string>([
      ...daftar.server.map((s) => s.nama),
      ...daftar.dari_cli.map((s) => s.nama)
    ])
    const server = hasil.server.map((s) => {
      const nama = namaUnikMcp(s.nama, dipakai)
      dipakai.add(nama)
      return { ...s, nama }
    })
    return { server, galat: null }
  }, [daftar, impor, jenis, teks])

  const bisaImpor = useMemo(
    () => daftar.dari_cli.filter((s) => s.isian.jenis !== 'lain'),
    [daftar.dari_cli]
  )

  const dipilih = rencana.server.filter((_, i) => !dibuang.has(i))
  const cliDipilih = bisaImpor.filter((s) => !tidakDipilih.has(s.nama))

  const catatan = useMemo(() => {
    const semua = dipilih.flatMap((s) => s.catatan)
    return [...new Set(semua)]
  }, [dipilih])

  const toggleBuangan = (i: number): void => {
    setDibuang((lama) => {
      const baru = new Set(lama)
      if (baru.has(i)) baru.delete(i)
      else baru.add(i)
      return baru
    })
  }

  const toggleCli = (nama: string): void => {
    setTidakDipilih((lama) => {
      const baru = new Set(lama)
      if (baru.has(nama)) baru.delete(nama)
      else baru.add(nama)
      return baru
    })
  }

  const judul = impor ? 'Impor server dari CLI' : 'Tempel server MCP'
  const jumlah = impor ? cliDipilih.length : dipilih.length

  return (
    <div
      className="set-lapis"
      onClick={(e) => {
        if (e.target === e.currentTarget) onTutup()
      }}
    >
      <div className="set-dialog" role="dialog" aria-label={judul}>
        <div className="set-dialog-kepala">
          <span>⤓</span>
          <h3>{judul}</h3>
          <button type="button" className="set-x" title="Tutup (Esc)" onClick={onTutup}>
            ✕
          </button>
        </div>

        <div className="set-dialog-badan">
          {!impor && (
            <>
              <div className="set-medan">
                <label htmlFor="mcp-tempel-teks">Tempel blok JSON atau satu baris perintah</label>
                <textarea
                  id="mcp-tempel-teks"
                  className="set-tempel-teks"
                  spellCheck={false}
                  autoFocus
                  value={teks}
                  placeholder={
                    mode === 'perintah' ? 'npx -y @modelcontextprotocol/server-github' : CONTOH_JSON
                  }
                  onChange={(e) => setTeks(e.target.value)}
                />
              </div>
              <div className="set-deteksi">
                <span className="set-chip baru">
                  {jenis === 'json' ? 'JSON' : jenis === 'perintah' ? 'perintah' : 'kosong'}
                </span>
                <span>
                  {jenis === 'kosong'
                    ? 'Tempel dari dokumentasi server MCP, atau tulis satu baris perintah.'
                    : jenis === 'json'
                      ? `${rencana.server.length} server terbaca dari JSON.`
                      : 'Dibaca sebagai satu perintah; nama usulan diambil dari nama paket.'}
                </span>
              </div>
            </>
          )}

          {impor && (
            <div className="set-deteksi">
              <span className="set-chip baru">impor CLI</span>
              <span>
                {bisaImpor.length === 0
                  ? 'Tidak ada server CLI yang bisa diimpor.'
                  : `${bisaImpor.length} server di konfigurasi CLI bisa disalin jadi server Fungu.`}
              </span>
            </div>
          )}

          {impor ? (
            <div className="set-hasil">
              {bisaImpor.map((s) => {
                const akhir = namaUnikMcp(s.nama, [
                  ...daftar.server.map((x) => x.nama),
                  ...daftar.dari_cli.map((x) => x.nama)
                ])
                return (
                  <label key={`${s.sumber}:${s.nama}`} className="set-hasil-baris">
                    <input
                      type="checkbox"
                      checked={!tidakDipilih.has(s.nama)}
                      onChange={() => toggleCli(s.nama)}
                    />
                    <span className="set-hasil-isi">
                      <span className="set-hasil-nama">{s.nama}</span>
                      <span className="set-hasil-ringkas">{ringkasCli(s)}</span>
                    </span>
                    <span className={`set-tanda ${akhir === s.nama ? '' : 'bentrok'}`}>
                      {akhir === s.nama ? s.sumber : `jadi ${akhir}`}
                    </span>
                  </label>
                )
              })}
              {bisaImpor.length === 0 && (
                <span className="set-catatan-kunci">
                  Server CLI muncul di sini selama konfigurasinya ada di <code>~/.claude.json</code>{' '}
                  atau <code>.mcp.json</code> proyek.
                </span>
              )}
            </div>
          ) : (
            <div className="set-hasil">
              {rencana.galat !== null && <div className="set-galat-teks">{rencana.galat}</div>}
              {rencana.server.map((s, i) => (
                <label key={`${s.nama}-${i}`} className="set-hasil-baris">
                  <input
                    type="checkbox"
                    checked={!dibuang.has(i)}
                    onChange={() => toggleBuangan(i)}
                  />
                  <span className="set-hasil-isi">
                    <span className="set-hasil-nama">{s.nama}</span>
                    <span className="set-hasil-ringkas">{ringkasServer(s)}</span>
                  </span>
                  <span className="set-tanda">
                    {s.jenis === 'http' ? 'HTTP' : 'stdio'}
                    {s.env.filter((e) => e.rahasia).length > 0
                      ? ` · ${s.env.filter((e) => e.rahasia).length} rahasia 🔒`
                      : ''}
                  </span>
                </label>
              ))}
              {catatan.length > 0 && <div className="set-catatan-baris">{catatan.join(' · ')}</div>}
              {rencana.server.length > 0 && (
                <div className="set-catatan-baris">
                  Kunci env yang namanya mengandung TOKEN, KEY, SECRET, PASSWORD, atau CREDENTIAL
                  otomatis jadi 🔒 — nilainya tidak pernah masuk database.
                </div>
              )}
            </div>
          )}
        </div>

        <div className="set-dialog-kaki">
          <span className="set-keterangan">
            {impor
              ? 'Nilai env dipindah ke Windows Credential Manager saat diimpor. Salinan di CLI tidak diubah.'
              : 'Nilai rahasia dipindah ke Credential Manager; database hanya menyimpan penunjuknya.'}
          </span>
          <button type="button" className="set-tombol" onClick={onTutup}>
            Batal
          </button>
          <button
            type="button"
            className="set-tombol utama"
            disabled={sibuk || jumlah === 0}
            onClick={() => {
              if (impor) onImpor(cliDipilih.map((s) => s.nama))
              else onTambah(dipilih)
            }}
          >
            {impor
              ? `Impor ${jumlah} server`
              : jumlah === 1
                ? 'Tambahkan server'
                : `Tambahkan ${jumlah} server`}
          </button>
        </div>
      </div>
    </div>
  )
}
