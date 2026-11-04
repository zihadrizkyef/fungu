import { useCallback, useEffect, useState, type JSX } from 'react'
import { EFFORT_MODEL } from '@shared/tipe'
import type { EffortModel, JenisProvider, ProviderTampil } from '@shared/tipe'
import { labelModel, susunModel, tampilToken } from './aturan'
import './pengaturan.css'

/** Label jenis provider untuk kepala kartu. */
const LABEL_JENIS: Record<JenisProvider, string> = {
  cli_claude: 'Claude (langganan)',
  cli_opencode: 'opencode',
  cli_commandcode: 'commandcode',
  openai_compat: 'Gateway OpenAI-compatible'
}

const IKON_JENIS: Record<JenisProvider, string> = {
  cli_claude: '🍄',
  cli_opencode: '🧩',
  cli_commandcode: '🅲',
  openai_compat: '🌐'
}

/** Satu baris model selama masih di layar (teks, bukan angka). */
interface DrafModel {
  kunciId: string
  nama: string
  konteks: string
  keluaran: string
  effort: EffortModel
}

/** Satu provider selama masih di layar. `id === null` = belum disimpan. */
interface DrafProvider {
  kunciId: string
  id: number | null
  nama: string
  jenis: JenisProvider
  base_url: string
  /** Kunci baru yang diketik user; kosong = jangan sentuh. */
  kunci: string
  /** User minta kunci tersimpan dihapus. */
  hapusKunci: boolean
  ada_kunci: boolean
  model: DrafModel[]
  buka: boolean
  sibuk: boolean
}

let nomor = 0
const idBaru = (): string => `d${++nomor}`

function dariProvider(p: ProviderTampil): DrafProvider {
  return {
    kunciId: idBaru(),
    id: p.id,
    nama: p.nama,
    jenis: p.jenis,
    base_url: p.base_url ?? '',
    kunci: '',
    hapusKunci: false,
    ada_kunci: p.ada_kunci,
    model: p.model.map((m) => ({
      kunciId: idBaru(),
      nama: m.nama,
      konteks: tampilToken(m.konteks),
      keluaran: tampilToken(m.keluaran),
      effort: m.effort
    })),
    buka: false,
    sibuk: false
  }
}

const drafKosong = (): DrafProvider => ({
  kunciId: idBaru(),
  id: null,
  nama: 'Provider baru',
  jenis: 'openai_compat',
  base_url: '',
  kunci: '',
  hapusKunci: false,
  ada_kunci: false,
  model: [],
  buka: true,
  sibuk: false
})

interface Props {
  onTutup: () => void
}

/** Layar "Sumber AI": provider bawaan (CLI) dan daftar provider custom dengan banyak model (T-040). */
export function PanelPengaturan({ onTutup }: Props): JSX.Element {
  const [daftar, setDaftar] = useState<DrafProvider[] | null>(null)
  const [pesan, setPesan] = useState<string | null>(null)
  const [galat, setGalat] = useState<string | null>(null)

  useEffect(() => {
    let hidup = true
    void (async () => {
      try {
        const providers = await window.fungu.provider.daftar()
        if (hidup) setDaftar(providers.map(dariProvider))
      } catch (err) {
        console.error('Gagal memuat provider', err)
        if (hidup) {
          setDaftar([])
          setGalat('Gagal memuat daftar sumber AI.')
        }
      }
    })()
    return () => {
      hidup = false
    }
  }, [])

  useEffect(() => {
    const saatKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onTutup()
    }
    window.addEventListener('keydown', saatKey)
    return () => window.removeEventListener('keydown', saatKey)
  }, [onTutup])

  const ubah = useCallback((kunciId: string, ubah: Partial<DrafProvider>): void => {
    setDaftar((lama) => lama && lama.map((p) => (p.kunciId === kunciId ? { ...p, ...ubah } : p)))
  }, [])

  const ubahModel = useCallback(
    (providerKunci: string, modelKunci: string, ubah: Partial<DrafModel>): void => {
      setDaftar(
        (lama) =>
          lama &&
          lama.map((p) =>
            p.kunciId === providerKunci
              ? {
                  ...p,
                  model: p.model.map((m) => (m.kunciId === modelKunci ? { ...m, ...ubah } : m))
                }
              : p
          )
      )
    },
    []
  )

  const tambahModel = useCallback((providerKunci: string): void => {
    setDaftar(
      (lama) =>
        lama &&
        lama.map((p) =>
          p.kunciId === providerKunci
            ? {
                ...p,
                model: [
                  ...p.model,
                  { kunciId: idBaru(), nama: '', konteks: '', keluaran: '', effort: 'sedang' }
                ]
              }
            : p
        )
    )
  }, [])

  const buangModel = useCallback((providerKunci: string, modelKunci: string): void => {
    setDaftar(
      (lama) =>
        lama &&
        lama.map((p) =>
          p.kunciId === providerKunci
            ? { ...p, model: p.model.filter((m) => m.kunciId !== modelKunci) }
            : p
        )
    )
  }, [])

  /** Simpan satu provider (baru atau lama) beserta daftar modelnya. */
  const simpan = useCallback(
    async (p: DrafProvider): Promise<void> => {
      setGalat(null)
      setPesan(null)
      const susun = susunModel(p.model)
      if ('galat' in susun) return setGalat(susun.galat)
      const kunci = p.kunci.trim() === '' ? (p.hapusKunci ? null : undefined) : p.kunci.trim()
      ubah(p.kunciId, { sibuk: true })
      try {
        const hasil =
          p.id === null
            ? await window.fungu.provider.buat({
                nama: p.nama,
                jenis: p.jenis,
                base_url: p.base_url === '' ? null : p.base_url,
                kunci: kunci ?? null,
                model: susun.model
              })
            : await window.fungu.provider.ubah(p.id, {
                nama: p.nama,
                base_url: p.jenis === 'openai_compat' && p.base_url !== '' ? p.base_url : null,
                kunci,
                model: susun.model
              })
        setDaftar(
          (lama) =>
            lama &&
            lama.map((x) => (x.kunciId === p.kunciId ? { ...dariProvider(hasil), buka: true } : x))
        )
        setPesan(`“${hasil.nama}” tersimpan.`)
      } catch (err) {
        setGalat(pesanGalat(err))
        ubah(p.kunciId, { sibuk: false })
      }
    },
    [ubah]
  )

  const hapus = useCallback(async (p: DrafProvider): Promise<void> => {
    if (p.id === null) {
      setDaftar((lama) => lama && lama.filter((x) => x.kunciId !== p.kunciId))
      return
    }
    if (!window.confirm(`Hapus sumber “${p.nama}”? Chat yang memakainya tidak terhapus.`)) return
    try {
      await window.fungu.provider.hapus(p.id)
      setDaftar((lama) => lama && lama.filter((x) => x.kunciId !== p.kunciId))
      setPesan(`“${p.nama}” dihapus.`)
    } catch (err) {
      setGalat(pesanGalat(err))
    }
  }, [])

  const tambahProvider = (): void => {
    setPesan(null)
    setGalat(null)
    setDaftar((lama) => [...(lama ?? []), drafKosong()])
  }

  const bawaan = (daftar ?? []).filter((p) => p.jenis !== 'openai_compat')
  const custom = (daftar ?? []).filter((p) => p.jenis === 'openai_compat')

  /** Satu kartu provider: kepala bisa diklik, isinya muncul saat dibuka. */
  const kartu = (p: DrafProvider): JSX.Element => (
    <div key={p.kunciId} className={`set-prov${p.buka ? ' rinci' : ''}`}>
      <button
        type="button"
        className="set-kepala-prov"
        onClick={() => ubah(p.kunciId, { buka: !p.buka })}
      >
        <span className="set-ikon">{IKON_JENIS[p.jenis]}</span>
        <span className="set-teks">
          <span className="set-nama">
            {p.nama || 'Tanpa nama'}
            {p.jenis !== 'openai_compat' && <span className="set-chip siap">Bawaan</span>}
            {p.id === null && <span className="set-chip baru">Belum disimpan</span>}
            {p.ada_kunci && <span className="set-chip kunci">Kunci tersimpan</span>}
          </span>
          <span className="set-ket">
            {LABEL_JENIS[p.jenis]}
            {p.base_url ? ` · ${p.base_url}` : ''} · {labelModel(p.model.length)}
          </span>
        </span>
        <span className="set-panah">{p.buka ? '⌄' : '›'}</span>
      </button>
      {p.buka && (
        <div className="set-rinci">
          <div className="set-medan">
            <label>Nama provider</label>
            <input
              value={p.nama}
              onChange={(e) => ubah(p.kunciId, { nama: e.target.value })}
              maxLength={100}
            />
          </div>
          {p.jenis === 'openai_compat' && (
            <>
              <div className="set-medan">
                <label>Base URL</label>
                <input
                  value={p.base_url}
                  placeholder="https://…/v1"
                  onChange={(e) => ubah(p.kunciId, { base_url: e.target.value })}
                />
              </div>
              <div className="set-medan">
                <label>Kunci API</label>
                <div className="set-kunci">
                  <input
                    type="password"
                    value={p.kunci}
                    placeholder={
                      p.ada_kunci && !p.hapusKunci ? '•••••• tersimpan' : 'Tempel kunci API…'
                    }
                    onChange={(e) => ubah(p.kunciId, { kunci: e.target.value, hapusKunci: false })}
                  />
                  {(p.ada_kunci || p.kunci !== '') && (
                    <button
                      type="button"
                      className="set-tombol buang"
                      onClick={() => ubah(p.kunciId, { kunci: '', hapusKunci: !p.hapusKunci })}
                    >
                      {p.hapusKunci ? 'Batal hapus' : 'Hapus kunci'}
                    </button>
                  )}
                </div>
                <p className="set-catatan-kunci">
                  🔒 Kunci disimpan terenkripsi di perangkat ini (DPAPI) dan tidak pernah masuk
                  database.
                  {p.hapusKunci && ' Kunci akan dihapus saat disimpan.'}
                </p>
              </div>
            </>
          )}

          <div className="set-sub">
            Model <span>konteks &amp; keluaran dalam token, mis. 200k</span>
          </div>
          {p.model.length > 0 && (
            <div className="set-kolom-model">
              <span>Model</span>
              <span>Konteks</span>
              <span>Keluaran</span>
              <span>Effort</span>
              <span />
            </div>
          )}
          {p.model.map((m) => (
            <div key={m.kunciId} className="set-model">
              <input
                className="utama"
                value={m.nama}
                placeholder="nama-model"
                onChange={(e) => ubahModel(p.kunciId, m.kunciId, { nama: e.target.value })}
              />
              <input
                value={m.konteks}
                placeholder="200k"
                onChange={(e) => ubahModel(p.kunciId, m.kunciId, { konteks: e.target.value })}
              />
              <input
                value={m.keluaran}
                placeholder="64k"
                onChange={(e) => ubahModel(p.kunciId, m.kunciId, { keluaran: e.target.value })}
              />
              <select
                value={m.effort}
                onChange={(e) =>
                  ubahModel(p.kunciId, m.kunciId, { effort: e.target.value as EffortModel })
                }
              >
                {EFFORT_MODEL.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="set-x"
                title="Hapus model"
                onClick={() => buangModel(p.kunciId, m.kunciId)}
              >
                ✕
              </button>
            </div>
          ))}
          <button type="button" className="set-tambah" onClick={() => tambahModel(p.kunciId)}>
            ＋ Tambah model
          </button>

          <div className="set-aksi">
            <button
              type="button"
              className="set-tombol utama"
              disabled={p.sibuk}
              onClick={() => void simpan(p)}
            >
              {p.id === null ? 'Simpan provider' : 'Simpan'}
            </button>
            <button
              type="button"
              className="set-tombol buang"
              disabled={p.sibuk}
              onClick={() => void hapus(p)}
            >
              Hapus provider
            </button>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div
      className="set-tirai"
      onClick={(e) => {
        if (e.target === e.currentTarget) onTutup()
      }}
    >
      <div className="set-kotak" role="dialog" aria-label="Sumber AI">
        <div className="set-kepala">
          <span>⚙️</span>
          <h1>Sumber AI</h1>
          <button type="button" className="set-x" title="Tutup (Esc)" onClick={onTutup}>
            ✕
          </button>
        </div>
        <p className="set-pengantar">
          Provider bawaan jalan lewat CLI yang sudah login di komputermu. Provider custom pakai base
          URL + kunci API. Tiap provider boleh punya banyak model, dan tiap model punya konteks,
          keluaran, serta effort sendiri.
        </p>
        <div className="set-isi">
          {pesan && <div className="set-kabar">{pesan}</div>}
          {galat && <div className="set-galat">{galat}</div>}
          {daftar === null ? (
            <div className="set-muat">Memuat sumber AI…</div>
          ) : (
            <>
              <div className="set-judul">Bawaan</div>
              {bawaan.length === 0 && <div className="set-muat">Belum ada provider bawaan.</div>}
              {bawaan.map(kartu)}
              <div className="set-judul">Provider custom</div>
              {custom.length === 0 && (
                <div className="set-muat">Belum ada provider custom. Tambahkan di bawah.</div>
              )}
              {custom.map(kartu)}
              <button type="button" className="set-tambah" onClick={tambahProvider}>
                ＋ Tambah provider custom
              </button>
            </>
          )}
        </div>
        <div className="set-kaki">
          <span className="set-keterangan">
            Chat baru memakai model yang dipilih di kepalanya. Chat yang sudah jalan tidak diubah.
          </span>
          <button type="button" className="set-tombol" onClick={onTutup}>
            Tutup
          </button>
        </div>
      </div>
    </div>
  )
}

/** Pesan galat dari main sudah berbahasa Indonesia; buang bungkus IPC-nya. */
export function pesanGalat(err: unknown): string {
  const teks = err instanceof Error ? err.message : String(err)
  return teks.replace(/^Error invoking remote method '[^']+':\s*/i, '').replace(/^Error:\s*/i, '')
}
