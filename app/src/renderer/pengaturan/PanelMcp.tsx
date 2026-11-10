/**
 * Tab "Server MCP" di layar Pengaturan (T-140, GAP-FITUR D02–D03).
 * Kiri: server milik Fungu + server yang sudah terpasang di CLI (read-only).
 * Kanan: isian satu server, saklar nyala/mati, cakupan folder, dan tombol tes sungguhan.
 * Bentuknya mengikuti `design/acuan/Fungu Server MCP.html`.
 */

import { useCallback, useEffect, useState, type JSX } from 'react'
import type { DaftarMcp, HasilUjiMcp, McpServerMasuk, McpServerTampil } from '@shared/tipe'
import { pesanGalat } from './aturan'
import { DialogTempel, type ModeTempel } from './DialogTempel'
import type { ServerTempel } from './mcp-tempel'
import {
  drafBaru,
  drafDari,
  namaFolder,
  namaToolPendek,
  ringkasMcp,
  ringkasUjiMcp,
  statusMcp,
  susunDrafMcp,
  teksStatusMcp,
  toolTampil,
  type BarisEnvDraf,
  type DrafMcp
} from './mcp-aturan'

const IKON = '🔌'

function titikKelas(status: ReturnType<typeof statusMcp>): string {
  if (status === 'siap') return 'siap'
  if (status === 'gagal') return 'gagal'
  return ''
}

/** Kotak hasil tes: jumlah tool, protokol, dan nama tool yang akan dilihat agent. */
function KotakUji({
  server,
  sibuk,
  onUji
}: {
  server: McpServerTampil
  sibuk: boolean
  onUji: () => void
}): JSX.Element {
  const uji: HasilUjiMcp | null = server.uji
  const { tampil, sisa } = uji === null ? { tampil: [], sisa: 0 } : toolTampil(uji)
  return (
    <div className="set-uji-mcp">
      <div className="set-uji-mcp-kepala">
        <b>Hasil tes</b>
        {uji !== null && (
          <span className={`set-chip ${uji.ok ? 'siap' : 'gagal'}`}>
            {uji.ok ? 'Tersambung' : 'Gagal'}
          </span>
        )}
        {uji !== null && <span className="set-ket">{ringkasUjiMcp(uji)}</span>}
        <button type="button" className="set-tombol" onClick={onUji} disabled={sibuk}>
          {sibuk ? 'Menguji…' : 'Tes koneksi'}
        </button>
      </div>
      {uji === null ? (
        <span className="set-catatan-kunci">
          Belum pernah dites. Tanpa tes, Fungu tidak tahu servernya benar-benar bisa dipakai.
        </span>
      ) : uji.ok ? (
        <>
          <span className="set-catatan-kunci">
            Nama tool yang akan dilihat agent ({uji.alat.length}):
          </span>
          <div className="set-tool">
            {tampil.map((a) => (
              <span key={a} title={a} className="mcp">
                {namaToolPendek(a)}
              </span>
            ))}
            {sisa > 0 && <span>… {sisa} lagi</span>}
          </div>
        </>
      ) : (
        <div className="set-galat-teks">{uji.pesan ?? 'Tes gagal.'}</div>
      )}
    </div>
  )
}

interface Props {
  /** Klik "Tutup" di kaki layar pengaturan tetap ditangani induk. */
  onKabar?: (pesan: string | null) => void
}

export function PanelMcp({ onKabar }: Props): JSX.Element {
  const [daftar, setDaftar] = useState<DaftarMcp | null>(null)
  const [draf, setDraf] = useState<DrafMcp | null>(null)
  const [pesan, setPesan] = useState<string | null>(null)
  const [galat, setGalat] = useState<string | null>(null)
  const [sibuk, setSibuk] = useState(false)
  const [dialog, setDialog] = useState<ModeTempel | null>(null)

  const muat = useCallback(async (): Promise<DaftarMcp | null> => {
    try {
      const hasil = await window.fungu.mcp.daftar()
      setDaftar(hasil)
      return hasil
    } catch (err) {
      console.error('Gagal memuat server MCP', err)
      setGalat('Gagal memuat daftar server MCP.')
      setDaftar({ server: [], dari_cli: [] })
      return null
    }
  }, [])

  useEffect(() => {
    void muat()
  }, [muat])

  const pilih = useCallback((server: McpServerTampil): void => {
    setGalat(null)
    setPesan(null)
    setDraf(drafDari(server))
  }, [])

  const tambah = useCallback((): void => {
    setGalat(null)
    setPesan(null)
    setDraf(drafBaru())
  }, [])

  const ubah = useCallback((bagian: Partial<DrafMcp>): void => {
    setDraf((lama) => (lama === null ? lama : { ...lama, ...bagian }))
  }, [])

  const ubahEnv = useCallback((i: number, bagian: Partial<BarisEnvDraf>): void => {
    setDraf((lama) =>
      lama === null
        ? lama
        : { ...lama, env: lama.env.map((e, j) => (j === i ? { ...e, ...bagian } : e)) }
    )
  }, [])

  const tambahEnv = useCallback((): void => {
    setDraf((lama) =>
      lama === null
        ? lama
        : { ...lama, env: [...lama.env, { kunci: '', nilai: '', rahasia: false, ada: false }] }
    )
  }, [])

  const buangEnv = useCallback((i: number): void => {
    setDraf((lama) => (lama === null ? lama : { ...lama, env: lama.env.filter((_, j) => j !== i) }))
  }, [])

  const pilihFolder = useCallback(async (): Promise<void> => {
    try {
      const folder = await window.fungu.folder.pilih()
      if (folder !== null) ubah({ folder_kerja: folder })
    } catch (err) {
      setGalat(pesanGalat(err))
    }
  }, [ubah])

  const simpan = useCallback(async (): Promise<void> => {
    if (draf === null) return
    setGalat(null)
    setPesan(null)
    const susun = susunDrafMcp(draf)
    if ('galat' in susun) {
      setGalat(susun.galat)
      return
    }
    setSibuk(true)
    try {
      const hasil = await window.fungu.mcp.simpan(susun.masuk)
      await muat()
      setDraf(drafDari(hasil))
      setPesan(`Server “${hasil.nama}” disimpan.`)
      onKabar?.(`Server “${hasil.nama}” disimpan.`)
    } catch (err) {
      setGalat(pesanGalat(err))
    } finally {
      setSibuk(false)
    }
  }, [draf, muat, onKabar])

  const hapus = useCallback(async (): Promise<void> => {
    if (draf?.id === null || draf === null) return
    const id = draf.id
    setGalat(null)
    setPesan(null)
    setSibuk(true)
    try {
      await window.fungu.mcp.hapus(id)
      const sisa = await muat()
      const berikut = sisa?.server[0] ?? null
      setDraf(berikut === null ? null : drafDari(berikut))
      setPesan('Server dihapus.')
    } catch (err) {
      setGalat(pesanGalat(err))
    } finally {
      setSibuk(false)
    }
  }, [draf, muat])

  /**
   * Simpan server hasil tempelan (T-168). Nilai yang ditandai `rahasia` dipindah main ke
   * Credential Manager, jadi token di tempelan tidak pernah masuk database.
   */
  const tambahDariTempel = useCallback(
    async (server: ServerTempel[]): Promise<void> => {
      setGalat(null)
      setPesan(null)
      setSibuk(true)
      try {
        const dibuat: McpServerTampil[] = []
        const gagal: string[] = []
        for (const s of server) {
          const masuk: McpServerMasuk = {
            id: null,
            nama: s.nama,
            jenis: s.jenis,
            perintah: s.jenis === 'stdio' ? s.perintah : null,
            argumen: s.jenis === 'stdio' ? s.argumen : [],
            url: s.jenis === 'http' ? s.url : null,
            env: s.env.map((e) => ({ kunci: e.kunci, nilai: e.nilai, rahasia: e.rahasia })),
            folder_kerja: null,
            aktif: true
          }
          try {
            dibuat.push(await window.fungu.mcp.simpan(masuk))
          } catch (err) {
            gagal.push(`${s.nama}: ${pesanGalat(err)}`)
          }
        }
        await muat()
        setDialog(null)
        if (dibuat.length > 0) {
          setDraf(drafDari(dibuat[0]))
          const kabar =
            dibuat.length === 1
              ? `Server “${dibuat[0].nama}” ditambahkan.`
              : `${dibuat.length} server ditambahkan.`
          setPesan(kabar)
          onKabar?.(kabar)
        }
        if (gagal.length > 0) setGalat(gagal.join(' · '))
      } catch (err) {
        setGalat(pesanGalat(err))
      } finally {
        setSibuk(false)
      }
    },
    [muat, onKabar]
  )

  /** Salin server CLI jadi server Fungu; nama bentrok diberi akhiran oleh main (T-168). */
  const imporDariCli = useCallback(
    async (nama: string[]): Promise<void> => {
      setGalat(null)
      setPesan(null)
      setSibuk(true)
      try {
        const hasil = await window.fungu.mcp.impor(nama)
        await muat()
        setDialog(null)
        if (hasil.dibuat.length > 0) {
          setDraf(drafDari(hasil.dibuat[0]))
          const kabar = `Diimpor: ${hasil.dibuat.map((s) => s.nama).join(', ')}.`
          setPesan(kabar)
          onKabar?.(kabar)
        }
        if (hasil.gagal.length > 0) {
          setGalat(hasil.gagal.map((g) => `${g.nama}: ${g.pesan}`).join(' · '))
        }
      } catch (err) {
        setGalat(pesanGalat(err))
      } finally {
        setSibuk(false)
      }
    },
    [muat, onKabar]
  )

  const uji = useCallback(async (): Promise<void> => {
    if (draf === null) return
    // Tes memakai isian yang sudah tersimpan: simpan dulu kalau ada perubahan.
    setGalat(null)
    setPesan(null)
    setSibuk(true)
    try {
      let id = draf.id
      if (id === null) {
        const susun = susunDrafMcp(draf)
        if ('galat' in susun) {
          setGalat(susun.galat)
          return
        }
        const baru = await window.fungu.mcp.simpan(susun.masuk)
        id = baru.id
        setDraf(drafDari(baru))
      }
      const hasil = await window.fungu.mcp.uji(id)
      const segar = await muat()
      const terkini = segar?.server.find((s) => s.id === id)
      if (terkini) setDraf(drafDari(terkini))
      setPesan(hasil.ok ? `Tersambung: ${ringkasUjiMcp(hasil)}` : null)
    } catch (err) {
      setGalat(pesanGalat(err))
    } finally {
      setSibuk(false)
    }
  }, [draf, muat])

  const server = daftar?.server ?? []
  const dariCli = daftar?.dari_cli ?? []
  const sekarang =
    draf?.id === null || draf?.id === undefined
      ? null
      : (server.find((s) => s.id === draf.id) ?? null)

  return (
    <div className="set-badan">
      <nav className="set-nav">
        <div className="set-judul-nav">
          Punya Fungu
          <button type="button" title="Tambah server MCP" onClick={tambah}>
            ＋
          </button>
        </div>
        {daftar === null && <div className="set-muat">Memuat server…</div>}
        {daftar !== null && server.length === 0 && (
          <div className="set-muat">
            Belum ada server. Tambah satu untuk memberi agent tool baru.
          </div>
        )}
        {server.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`set-item ${draf?.id === s.id ? 'on' : ''}`}
            onClick={() => pilih(s)}
          >
            <span className="set-ikon">{IKON}</span>
            <span className="set-isi-item">
              <span className="set-nama">{s.nama}</span>
              <span className="set-ket">{ringkasMcp(s)}</span>
            </span>
            <i className={`set-titik ${titikKelas(statusMcp(s))}`} />
          </button>
        ))}
        <button type="button" className="set-tambah set-tambah-nav" onClick={tambah}>
          ＋ Tambah server MCP
        </button>

        <div className="set-cepat">
          <button type="button" onClick={() => setDialog('json')}>
            ⤓ Tempel JSON
          </button>
          <button type="button" onClick={() => setDialog('perintah')}>
            ⤓ Tempel perintah
          </button>
        </div>

        <div className="set-judul-nav">
          Dari CLI
          <button
            type="button"
            className="set-kecil"
            title="Impor semua server CLI jadi server Fungu"
            disabled={dariCli.every((s) => s.isian.jenis === 'lain')}
            onClick={() => setDialog('impor')}
          >
            Impor semua
          </button>
        </div>
        {dariCli.length === 0 && (
          <div className="set-muat">Tidak ada server MCP di konfigurasi CLI.</div>
        )}
        {dariCli.map((s) => (
          <div key={`${s.sumber}:${s.nama}`} className="set-item set-item-cli" title={s.ringkas}>
            <span className="set-ikon">📎</span>
            <span className="set-isi-item">
              <span className="set-nama">{s.nama}</span>
              <span className="set-ket">{s.sumber}</span>
            </span>
            {s.isian.jenis === 'lain' ? (
              <span className="set-catatan-kunci">tak bisa diimpor</span>
            ) : (
              <button
                type="button"
                className="set-impor"
                title="Salin jadi server Fungu"
                disabled={sibuk}
                onClick={() => void imporDariCli([s.nama])}
              >
                Impor
              </button>
            )}
          </div>
        ))}
      </nav>

      <div className="set-pane-isi">
        {pesan && <div className="set-kabar">{pesan}</div>}
        {galat && <div className="set-galat">{galat}</div>}
        {draf === null ? (
          <div className="set-muat">
            Pilih server di kiri, atau tambah yang baru. Server di grup “Dari CLI” diatur lewat
            perintah <code>claude mcp</code>; tekan <b>Impor</b> untuk menyalinnya jadi server
            Fungu.
          </div>
        ) : (
          <div className="set-pane">
            <div className="set-judul-pane">
              <h3>{draf.nama.trim() === '' ? 'Server MCP baru' : draf.nama}</h3>
              {sekarang !== null && (
                <span
                  className={`set-chip ${
                    statusMcp(sekarang) === 'siap'
                      ? 'siap'
                      : statusMcp(sekarang) === 'gagal'
                        ? 'gagal'
                        : 'baru'
                  }`}
                >
                  {teksStatusMcp(sekarang)}
                </span>
              )}
            </div>

            <div className="set-saklar">
              <div className="isi">
                <b>Pakai di chat</b>
                <span>
                  Kalau dimatikan, server ini tidak disuntik ke <code>claude</code> sama sekali.
                </span>
              </div>
              <button
                type="button"
                className={`set-saklar-tombol ${draf.aktif ? 'hidup' : ''}`}
                aria-pressed={draf.aktif}
                title={draf.aktif ? 'Matikan server' : 'Nyalakan server'}
                onClick={() => ubah({ aktif: !draf.aktif })}
              />
            </div>

            <div className="set-dua">
              <div className="set-medan">
                <label htmlFor="mcp-nama">Nama server</label>
                <input
                  id="mcp-nama"
                  value={draf.nama}
                  placeholder="github"
                  onChange={(e) => ubah({ nama: e.target.value })}
                />
                <span className="set-catatan-kunci">
                  Huruf kecil, tanpa spasi. Jadi awalan nama tool:{' '}
                  <code>mcp__{draf.nama || 'nama'}__…</code>
                </span>
              </div>
              <div className="set-medan">
                <label>Jenis sambungan</label>
                <div className="set-segmen">
                  <button
                    type="button"
                    className={draf.jenis === 'stdio' ? 'on' : ''}
                    onClick={() => ubah({ jenis: 'stdio' })}
                  >
                    stdio
                  </button>
                  <button
                    type="button"
                    className={draf.jenis === 'http' ? 'on' : ''}
                    onClick={() => ubah({ jenis: 'http' })}
                  >
                    HTTP
                  </button>
                </div>
                <span className="set-catatan-kunci">
                  stdio = perintah lokal. HTTP = alamat server jauh.
                </span>
              </div>
            </div>

            {draf.jenis === 'stdio' ? (
              <div className="set-dua">
                <div className="set-medan">
                  <label htmlFor="mcp-perintah">Perintah</label>
                  <input
                    id="mcp-perintah"
                    value={draf.perintah}
                    placeholder="npx"
                    onChange={(e) => ubah({ perintah: e.target.value })}
                  />
                </div>
                <div className="set-medan">
                  <label htmlFor="mcp-argumen">Argumen (satu per baris)</label>
                  <textarea
                    id="mcp-argumen"
                    className="set-argumen"
                    value={draf.argumen}
                    placeholder={'-y\n@modelcontextprotocol/server-github'}
                    onChange={(e) => ubah({ argumen: e.target.value })}
                  />
                </div>
              </div>
            ) : (
              <div className="set-medan">
                <label htmlFor="mcp-url">URL server MCP</label>
                <input
                  id="mcp-url"
                  value={draf.url}
                  placeholder="https://mcp.contoh.com/mcp"
                  onChange={(e) => ubah({ url: e.target.value })}
                />
              </div>
            )}

            <div className="set-medan">
              <label>{draf.jenis === 'http' ? 'Header HTTP' : 'Variabel lingkungan'}</label>
              {draf.env.length > 0 && (
                <div className="set-baris-env set-baris-env-kolom">
                  <span>Kunci</span>
                  <span>Nilai</span>
                  <span />
                  <span />
                </div>
              )}
              {draf.env.map((e, i) => (
                <div className="set-baris-env" key={i}>
                  <input
                    value={e.kunci}
                    placeholder={draf.jenis === 'http' ? 'Authorization' : 'GITHUB_TOKEN'}
                    onChange={(ev) => ubahEnv(i, { kunci: ev.target.value })}
                  />
                  <input
                    className={e.rahasia ? 'rahasia' : ''}
                    type="password"
                    value={e.nilai}
                    placeholder={
                      e.rahasia ? (e.ada ? '••••• (tersimpan)' : 'belum diisi') : 'nilai'
                    }
                    onChange={(ev) => ubahEnv(i, { nilai: ev.target.value })}
                  />
                  <button
                    type="button"
                    className="set-x"
                    title={e.rahasia ? 'Jadikan nilai biasa' : 'Jadikan rahasia'}
                    onClick={() => ubahEnv(i, { rahasia: !e.rahasia })}
                  >
                    {e.rahasia ? '🔒' : '🔓'}
                  </button>
                  <button
                    type="button"
                    className="set-x"
                    title="Hapus variabel"
                    onClick={() => buangEnv(i)}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button type="button" className="set-tambah" onClick={tambahEnv}>
                ＋ Tambah variabel
              </button>
              <span className="set-catatan-kunci">
                🔒 = nilai disimpan di Windows Credential Manager; database hanya menyimpan
                penunjuknya.{' '}
                {draf.jenis === 'http'
                  ? 'Untuk HTTP, kunci di atas dikirim sebagai header.'
                  : 'Untuk stdio, daftar ini menjadi env proses server.'}
              </span>
            </div>

            <div className="set-medan">
              <label>Dipakai di chat mana</label>
              <div className="set-cakupan">
                <select
                  value={draf.folder_kerja === null ? 'global' : 'folder'}
                  onChange={(e) =>
                    ubah({
                      folder_kerja: e.target.value === 'global' ? null : (draf.folder_kerja ?? '')
                    })
                  }
                >
                  <option value="global">Semua chat (global)</option>
                  <option value="folder">Hanya chat dengan folder tertentu</option>
                </select>
                {draf.folder_kerja !== null && (
                  <button type="button" className="set-tombol" onClick={() => void pilihFolder()}>
                    {draf.folder_kerja === '' ? 'Pilih folder…' : namaFolder(draf.folder_kerja)}
                  </button>
                )}
              </div>
              <span className="set-catatan-kunci">
                Server khusus folder hanya berlaku untuk chat yang folder kerjanya sama.
              </span>
            </div>

            {sekarang !== null && (
              <KotakUji server={sekarang} sibuk={sibuk} onUji={() => void uji()} />
            )}

            <p className="set-catatan">
              Config ini diteruskan ke <code>claude</code> sebagai <code>--mcp-config</code> saat
              chat mulai jalan, jadi perubahan berlaku pada chat yang baru dimulai. Server yang kamu
              pasang sendiri di CLI tetap jalan dan tidak diduplikasi (lihat grup “Dari CLI”).
            </p>

            <div className="set-aksi">
              <button
                type="button"
                className="set-tombol utama"
                disabled={sibuk}
                onClick={() => void simpan()}
              >
                {draf.id === null ? 'Simpan server' : 'Simpan'}
              </button>
              <button
                type="button"
                className="set-tombol"
                disabled={sibuk}
                onClick={() => void uji()}
              >
                Tes koneksi
              </button>
              {draf.id !== null && (
                <button
                  type="button"
                  className="set-tombol buang"
                  disabled={sibuk}
                  onClick={() => void hapus()}
                >
                  Hapus server
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {dialog !== null && daftar !== null && (
        <DialogTempel
          mode={dialog}
          daftar={daftar}
          sibuk={sibuk}
          onTutup={() => setDialog(null)}
          onTambah={(server) => void tambahDariTempel(server)}
          onImpor={(nama) => void imporDariCli(nama)}
        />
      )}
    </div>
  )
}
