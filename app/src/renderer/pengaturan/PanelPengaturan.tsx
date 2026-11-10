import { useCallback, useEffect, useState, type JSX } from 'react'
import { PanelMcp } from './PanelMcp'
import type { HasilUjiProvider, JenisProvider, ProviderTampil } from '@shared/tipe'
import { labelModel, pesanGalat, susunModel, tampilLevelEffort, tampilToken } from './aturan'
import './pengaturan.css'

const LABEL_JENIS: Record<JenisProvider, string> = {
  cli_claude: 'Claude (langganan)',
  cli_claude_custom: 'Claude CLI + gateway',
  cli_opencode: 'opencode',
  cli_commandcode: 'commandcode',
  openai_compat: 'Gateway OpenAI-compatible'
}

const IKON_JENIS: Record<JenisProvider, string> = {
  cli_claude: '🍄',
  cli_claude_custom: '🔀',
  cli_opencode: '🧩',
  cli_commandcode: '🅲',
  openai_compat: '🌐'
}

/** Provider bawaan = CLI milik user; Fungu tidak mengatur model atau login-nya. */
const bawaan = (j: JenisProvider): boolean =>
  j === 'cli_claude' || j === 'cli_opencode' || j === 'cli_commandcode'

/** Dua jalur untuk gateway milik user (K-31): lewat CLI Claude, atau loop bawaan Fungu. */
const JALUR: readonly { jenis: JenisProvider; judul: string; ket: string }[] = [
  {
    jenis: 'cli_claude_custom',
    judul: 'Lewat Claude CLI',
    ket: 'Gateway punya lane Anthropic yang meneruskan tools. Dapat semua tool, izin, subagent, dan ringkas konteks Claude Code.'
  },
  {
    jenis: 'openai_compat',
    judul: 'Langsung (OpenAI-compatible)',
    ket: 'Gateway hanya punya /chat/completions, atau lane Anthropic-nya membuang tools. Alat terbatas pada baca/tulis/jalankan.'
  }
]

interface BarisModelUI {
  kunciId: string
  nama: string
  konteks: string
  keluaran: string
  /** Teks bebas: "low, med, high", "on, off", dst. */
  effort: string
}

interface DrafProvider {
  kunciId: string
  id: number | null
  nama: string
  jenis: JenisProvider
  base_url: string
  /** Kunci baru yang diketik user; kosong = jangan sentuh. */
  kunci: string
  hapusKunci: boolean
  ada_kunci: boolean
  aktif: boolean
  model: BarisModelUI[]
  sibuk: boolean
  /** Hasil tombol "Tes" terakhir (T-076); null = belum dites. */
  uji: HasilUjiProvider | null
  /** Uji sedang berjalan: satu permintaan sungguhan ke gateway bisa lama. */
  menguji: boolean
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
    aktif: p.aktif === 1,
    model: p.model.map((m) => ({
      kunciId: idBaru(),
      nama: m.nama,
      konteks: tampilToken(m.konteks),
      keluaran: tampilToken(m.keluaran),
      effort: tampilLevelEffort(m.effort)
    })),
    sibuk: false,
    uji: null,
    menguji: false
  }
}

const drafKosong = (): DrafProvider => ({
  kunciId: idBaru(),
  id: null,
  nama: 'Provider baru',
  jenis: 'cli_claude_custom',
  base_url: '',
  kunci: '',
  hapusKunci: false,
  ada_kunci: false,
  aktif: true,
  model: [{ kunciId: idBaru(), nama: '', konteks: '', keluaran: '', effort: '' }],
  sibuk: false,
  uji: null,
  menguji: false
})

interface Props {
  onTutup: () => void
}

/** Layar "Sumber AI" gaya daftar–detail (T-040): provider di kiri, isi satu provider di kanan. */
export function PanelPengaturan({ onTutup }: Props): JSX.Element {
  /** Dua tab di layar yang sama: sumber AI dan server MCP (T-140). */
  const [tab, setTab] = useState<'ai' | 'mcp'>('ai')
  const [daftar, setDaftar] = useState<DrafProvider[] | null>(null)
  const [dipilih, setDipilih] = useState<string | null>(null)
  const [pesan, setPesan] = useState<string | null>(null)
  const [galat, setGalat] = useState<string | null>(null)

  const pasang = useCallback((d: DrafProvider[]): void => {
    setDaftar(d)
    setDipilih((lama) => lama ?? d[0]?.kunciId ?? null)
  }, [])

  useEffect(() => {
    let hidup = true
    void (async () => {
      try {
        const providers = await window.fungu.provider.daftar()
        if (hidup) pasang(providers.map(dariProvider))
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
  }, [pasang])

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

  const gantiModel = useCallback(
    (providerKunci: string, modelKunci: string, ubah: Partial<BarisModelUI>): void => {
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
                  { kunciId: idBaru(), nama: '', konteks: '', keluaran: '', effort: '' }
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

  /** Simpan provider yang sedang dibuka, termasuk daftar modelnya. */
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
                base_url: p.base_url === '' ? null : p.base_url,
                kunci,
                model: susun.model
              })
        setDaftar(
          (lama) => lama && lama.map((x) => (x.kunciId === p.kunciId ? dariProvider(hasil) : x))
        )
        setPesan(`“${hasil.nama}” tersimpan.`)
      } catch (err) {
        setGalat(pesanGalat(err))
        ubah(p.kunciId, { sibuk: false })
      }
    },
    [ubah]
  )

  /** Hapus provider custom beserta kuncinya. Provider baru yang belum disimpan cukup dibuang. */
  const hapus = useCallback(async (p: DrafProvider): Promise<void> => {
    if (p.id === null) {
      setDaftar((lama) => lama && lama.filter((x) => x.kunciId !== p.kunciId))
      setDipilih((k) => (k === p.kunciId ? null : k))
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

  /** Sambungkan / putuskan provider bawaan (CLI). Tidak ada pengaturan lain darinya. */
  const sambung = useCallback(
    async (p: DrafProvider, aktif: boolean): Promise<void> => {
      if (p.id === null) return
      ubah(p.kunciId, { sibuk: true })
      try {
        const hasil = await window.fungu.provider.ubah(p.id, { aktif: aktif ? 1 : 0 })
        setDaftar(
          (lama) => lama && lama.map((x) => (x.kunciId === p.kunciId ? dariProvider(hasil) : x))
        )
        setPesan(aktif ? `“${hasil.nama}” tersambung.` : `“${hasil.nama}” diputuskan.`)
      } catch (err) {
        setGalat(pesanGalat(err))
        ubah(p.kunciId, { sibuk: false })
      }
    },
    [ubah]
  )

  /** Uji provider custom lewat Claude CLI (T-076). Selalu memakai pengaturan yang tersimpan. */
  const tes = useCallback(
    async (p: DrafProvider): Promise<void> => {
      if (p.id === null) return
      setGalat(null)
      setPesan(null)
      ubah(p.kunciId, { menguji: true, uji: null })
      try {
        const hasil = await window.fungu.provider.tes(p.id)
        setDaftar(
          (lama) =>
            lama &&
            lama.map((x) => (x.kunciId === p.kunciId ? { ...x, uji: hasil, menguji: false } : x))
        )
      } catch (err) {
        setGalat(pesanGalat(err))
        ubah(p.kunciId, { menguji: false })
      }
    },
    [ubah]
  )

  const tambahProvider = (): void => {
    const baru = drafKosong()
    setPesan(null)
    setGalat(null)
    setDaftar((lama) => [...(lama ?? []), baru])
    setDipilih(baru.kunciId)
  }

  const lintas = daftar ?? []
  const daftarBawaan = lintas.filter((p) => bawaan(p.jenis))
  const daftarCustom = lintas.filter((p) => !bawaan(p.jenis))
  const pilih = dipilih ?? lintas[0]?.kunciId ?? null
  const sekarang = lintas.find((p) => p.kunciId === pilih) ?? null

  const itemNav = (p: DrafProvider): JSX.Element => (
    <button
      key={p.kunciId}
      type="button"
      className={`set-item${p.kunciId === pilih ? ' on' : ''}`}
      onClick={() => setDipilih(p.kunciId)}
    >
      <span className="set-nama-item">{IKON_JENIS[p.jenis]}</span>
      <span className="set-isi-item">
        <span className="set-nama">{p.nama || 'Tanpa nama'}</span>
        <span className="set-ket">
          {bawaan(p.jenis)
            ? p.aktif
              ? 'Tersambung'
              : 'Diputuskan'
            : `${labelModel(p.model.length)}${p.ada_kunci ? ' · kunci ada' : ''}`}
        </span>
      </span>
      {bawaan(p.jenis) && <i className={`set-titik${p.aktif ? ' siap' : ''}`} />}
    </button>
  )

  /** Isi panel kanan untuk provider bawaan: hanya status + sambung/putuskan. */
  const isiBawaan = (p: DrafProvider): JSX.Element => (
    <div className="set-pane">
      <div className="set-judul-pane">
        <h3>{p.nama}</h3>
        <span className={`set-chip ${p.aktif ? 'siap' : ''}`}>
          {p.aktif ? 'Tersambung' : 'Diputuskan'}
        </span>
      </div>
      <p className="set-catatan">
        {LABEL_JENIS[p.jenis]} dijalankan apa adanya dari komputermu. Model, login, dan
        pengaturannya ikut CLI itu sendiri — Fungu tidak mengubah apa pun, jadi tidak ada
        konfigurasi di sini.
      </p>
      <div className="set-aksi">
        <button
          type="button"
          className={`set-tombol${p.aktif ? ' buang' : ' utama'}`}
          disabled={p.sibuk}
          onClick={() => void sambung(p, !p.aktif)}
        >
          {p.aktif ? 'Putuskan' : 'Sambungkan'}
        </button>
      </div>
      <p className="set-catatan">
        {p.aktif
          ? 'Saat diputuskan, provider ini tidak muncul sebagai pilihan untuk chat baru.'
          : 'Chat baru bisa memakai provider ini lagi setelah disambungkan.'}
      </p>
    </div>
  )

  /** Isi panel kanan untuk provider custom: kunci, base URL, dan daftar model. */
  const isiCustom = (p: DrafProvider): JSX.Element => (
    <div className="set-pane">
      <div className="set-judul-pane">
        <h3>{p.nama || 'Provider baru'}</h3>
        {p.id === null ? (
          <span className="set-chip baru">Belum disimpan</span>
        ) : (
          <span className="set-chip">{LABEL_JENIS[p.jenis]}</span>
        )}
        {p.ada_kunci && <span className="set-chip kunci">Kunci tersimpan</span>}
      </div>
      {p.id === null && (
        <div className="set-medan">
          <label>Jalur</label>
          <div className="set-jalur">
            {JALUR.map((j) => (
              <button
                key={j.jenis}
                type="button"
                className={`set-pilih${p.jenis === j.jenis ? ' on' : ''}`}
                onClick={() => ubah(p.kunciId, { jenis: j.jenis })}
              >
                <b>{j.judul}</b>
                <span>{j.ket}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="set-dua">
        <div className="set-medan">
          <label>Nama provider</label>
          <input
            value={p.nama}
            maxLength={100}
            onChange={(e) => ubah(p.kunciId, { nama: e.target.value })}
          />
        </div>
        <div className="set-medan">
          <label>{p.jenis === 'cli_claude_custom' ? 'Base URL lane Anthropic' : 'Base URL'}</label>
          <input
            value={p.base_url}
            placeholder={p.jenis === 'cli_claude_custom' ? 'https://…/anthropic' : 'https://…/v1'}
            onChange={(e) => ubah(p.kunciId, { base_url: e.target.value })}
          />
        </div>
      </div>
      {p.jenis === 'cli_claude_custom' && (
        <p className="set-catatan-kunci">
          Tanpa <code>/v1</code> di ujung: CLI menambahkan <code>/v1/messages</code> sendiri.
        </p>
      )}
      <div className="set-medan">
        <label>Kunci API</label>
        <div className="set-kunci">
          <input
            type="password"
            value={p.kunci}
            placeholder={p.ada_kunci && !p.hapusKunci ? '•••••• tersimpan' : 'Tempel kunci API…'}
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
          🔒 Kunci disimpan terenkripsi di perangkat ini (DPAPI) dan tidak pernah masuk database.
          {p.hapusKunci && ' Kunci akan dihapus saat disimpan.'}
        </p>
      </div>

      <div className="set-sub-model">
        <b>Model</b>
        <span>
          {p.model.length === 0 ? 'belum ada model' : `${p.model.length} model`} · konteks &amp;
          keluaran dalam token, mis. 200k
        </span>
      </div>
      <div className="set-tabel">
        <div className="set-kolom">
          <span>Model</span>
          <span>Konteks</span>
          <span>Keluaran</span>
          <span>Effort</span>
          <span />
        </div>
        <div className="set-scroll">
          {p.model.map((m) => (
            <div key={m.kunciId} className="set-baris-model">
              <input
                className="utama"
                value={m.nama}
                placeholder="nama-model"
                onChange={(e) => gantiModel(p.kunciId, m.kunciId, { nama: e.target.value })}
              />
              <input
                value={m.konteks}
                placeholder="200k"
                onChange={(e) => gantiModel(p.kunciId, m.kunciId, { konteks: e.target.value })}
              />
              <input
                value={m.keluaran}
                placeholder="64k"
                onChange={(e) => gantiModel(p.kunciId, m.kunciId, { keluaran: e.target.value })}
              />
              <input
                value={m.effort}
                placeholder="low, med, high"
                title="Level effort yang didukung model ini, dipisah koma"
                onChange={(e) => gantiModel(p.kunciId, m.kunciId, { effort: e.target.value })}
              />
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
        </div>
      </div>
      <button type="button" className="set-tambah" onClick={() => tambahModel(p.kunciId)}>
        ＋ Tambah model
      </button>
      {p.jenis === 'cli_claude_custom' && (
        <div className="set-uji">
          <div className="set-sub-model">
            <b>Tes alat</b>
            <span>satu permintaan yang wajib membaca berkas lewat tool Read</span>
          </div>
          <p className="set-catatan-kunci">
            Memakai pengaturan yang tersimpan, jadi simpan dulu kalau baru mengubah kunci. Gateway
            yang membuang <code>tools</code> akan menjawab tanpa pernah membuka berkas uji.
          </p>
          <div className="set-aksi">
            <button
              type="button"
              className="set-tombol"
              disabled={p.id === null || p.menguji}
              title={p.id === null ? 'Simpan provider dulu' : 'Kirim satu permintaan ke gateway'}
              onClick={() => void tes(p)}
            >
              {p.menguji ? 'Menguji… (bisa 1 menit)' : 'Tes alat'}
            </button>
          </div>
          {p.uji && (
            <div className={`set-hasil-uji ${p.uji.status}`}>
              <b>
                {p.uji.status === 'siap'
                  ? '✅ Alat diteruskan'
                  : p.uji.status === 'alat_dibuang'
                    ? '⚠️ Tools dibuang gateway'
                    : '✖️ Uji gagal'}
              </b>
              <span>{p.uji.pesan}</span>
              {p.uji.jawaban && <i>“{p.uji.jawaban}”</i>}
            </div>
          )}
        </div>
      )}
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
  )

  return (
    <div
      className="set-tirai"
      onClick={(e) => {
        if (e.target === e.currentTarget) onTutup()
      }}
    >
      <div className="set-kotak" role="dialog" aria-label="Pengaturan">
        <div className="set-kepala">
          <span>⚙️</span>
          <h1>Pengaturan</h1>
          <div className="set-tab" role="tablist" aria-label="Bagian pengaturan">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'ai'}
              className={tab === 'ai' ? 'on' : ''}
              onClick={() => setTab('ai')}
            >
              Sumber AI
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'mcp'}
              className={tab === 'mcp' ? 'on' : ''}
              onClick={() => setTab('mcp')}
            >
              Server MCP
            </button>
          </div>
          <button type="button" className="set-x" title="Tutup (Esc)" onClick={onTutup}>
            ✕
          </button>
        </div>
        {tab === 'mcp' ? (
          <PanelMcp />
        ) : daftar === null ? (
          <div className="set-muat">Memuat sumber AI…</div>
        ) : (
          <div className="set-badan">
            <nav className="set-nav">
              <div className="set-judul-nav">Bawaan</div>
              {daftarBawaan.length === 0 && (
                <div className="set-muat">Belum ada provider bawaan.</div>
              )}
              {daftarBawaan.map(itemNav)}
              <div className="set-judul-nav">
                Provider custom
                <button type="button" title="Tambah provider custom" onClick={tambahProvider}>
                  ＋
                </button>
              </div>
              {daftarCustom.length === 0 && (
                <div className="set-muat">Belum ada provider custom.</div>
              )}
              {daftarCustom.map(itemNav)}
              <button type="button" className="set-tambah set-tambah-nav" onClick={tambahProvider}>
                ＋ Tambah provider
              </button>
            </nav>
            <div className="set-pane-isi">
              {pesan && <div className="set-kabar">{pesan}</div>}
              {galat && <div className="set-galat">{galat}</div>}
              {sekarang ? (
                bawaan(sekarang.jenis) ? (
                  isiBawaan(sekarang)
                ) : (
                  isiCustom(sekarang)
                )
              ) : (
                <div className="set-muat">Pilih salah satu provider di kiri.</div>
              )}
            </div>
          </div>
        )}
        <div className="set-kaki">
          <span className="set-keterangan">
            {tab === 'mcp'
              ? 'Server MCP memberi agent tool tambahan (GitHub, database, Figma, dst.). Yang diatur di sini diteruskan ke claude sebagai --mcp-config.'
              : 'Provider bawaan mengikuti CLI-nya. Provider custom memakai base URL + kunci dari sini.'}
          </span>
          <button type="button" className="set-tombol" onClick={onTutup}>
            Tutup
          </button>
        </div>
      </div>
    </div>
  )
}
