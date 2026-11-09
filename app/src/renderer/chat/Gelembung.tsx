import { useState, type ComponentProps, type JSX } from 'react'
import type { BarisDiff, ItemChat, LampiranTampil, PertanyaanTampil } from './pesan'
import { ID_ALAT_HIDUP, ID_HIDUP, jawabanPertanyaan, pecahSaran, ringkasJawaban } from './pesan'
import type { InfoBerkasChat } from './berkas-chat'
import type { GambarJawaban } from './galeri-gambar'
import { GambarHasilAlat, IsiMarkdown, PratinjauGambar } from './Markdown'
import {
  bisaPratinjauTersimpan,
  daftarPratinjau,
  gambarPratinjauTersimpan,
  labelUkuran
} from './lampiran-ui'
import { labelJenisBerkas } from './pratinjau-lampiran'
import { PratinjauLampiran, type BerkasPratinjau } from './PratinjauLampiran'
import { jamCatatan, teksPenandaRingkas } from './konteks'
import { KartuLoginClaude } from './KartuLoginClaude'
import { keteranganAksi, type AksiPesan } from './aksi-pesan'
import { bacaMasukan, ikonAlat, jumlahHasilCari, kategoriAlat, paramBertahap } from './kartu-alat'
import { domainDari, kueriFetch, uraiHalaman, uraiHasilCarian, type HasilWeb } from './hasil-web'
import { teksLama } from './berpikir'
import { aturanDariPermintaan, tandaBerbahaya } from '@shared/izin-aturan'
import { DialogAturanIzin } from './DialogAturanIzin'

/** Tanda dan warna untuk tiap jenis baris diff. */
const TANDA_DIFF: Record<BarisDiff['tanda'], string> = {
  ' ': '',
  '-': '−',
  '+': '+'
}

function KartuDiff({ item }: { item: Extract<ItemChat, { jenis: 'diff' }> }): JSX.Element {
  return (
    <details className={`chat-lipat chat-diff chat-diff-${item.keadaan}`}>
      <summary>
        <span className="chat-diff-angka">
          <b className="chat-tambah">+{item.ditambah}</b>{' '}
          <b className="chat-buang">−{item.dibuang}</b>
        </span>
        <span className="chat-lipat-label">📝 {item.berkas}</span>
        {item.keadaan === 'jalan' && <span className="chat-diff-catatan">belum diterapkan</span>}
        {item.keadaan === 'gagal' && <span className="chat-diff-catatan">tidak jadi</span>}
      </summary>
      <div className="chat-diff-isi">
        {item.baris.map((b, i) => (
          <div
            key={i}
            className={`chat-baris chat-baris-${b.tanda === ' ' ? 'diam' : b.tanda === '+' ? 'tambah' : 'buang'}`}
          >
            <span className="chat-tanda">{TANDA_DIFF[b.tanda]}</span>
            <span>{b.teks}</span>
          </div>
        ))}
      </div>
    </details>
  )
}

/**
 * Kartu tool (B17, opsi A mockup "Fungu Kartu Tool.html"): kartu seragam dengan ikon
 * beraksen per tool + ringkasan 1 baris. WebSearch/WebFetch (B18) dapat isi terformat;
 * kartu yang masih menyusun panggilan (B19) menampilkan parameter secara progresif.
 * Isi mentah (input + hasil) tetap bisa dibuka lewat lipatan.
 */
function KartuTool({
  item,
  berkas
}: {
  item: Extract<ItemChat, { jenis: 'tool' }>
  berkas?: InfoBerkasChat
}): JSX.Element {
  const nama = item.alat.toLowerCase()
  const kategori = kategoriAlat(item.alat)
  const ikon = ikonAlat(item.alat)
  const hidup = item.id === ID_ALAT_HIDUP
  const tanda = item.keadaan === 'ok' ? '✓' : item.keadaan === 'gagal' ? '✕' : '⏳'

  // Jumlah hasil cari (Grep/Glob) dari keluaran CLI, kalau terbaca.
  const jumlah =
    kategori === 'eksplorasi' && item.keadaan === 'ok' ? jumlahHasilCari(item.keluaran) : null

  // Kartu web (B18): hasil diurai jadi daftar poin / kutipan; mentah tetap di lipatan.
  const web = nama === 'websearch' ? 'carian' : nama === 'webfetch' ? 'halaman' : null
  const hasilWeb =
    web !== null && item.keluaran !== null && item.keluaran.trim() !== ''
      ? web === 'carian'
        ? uraiHasilCarian(item.keluaran)
        : uraiHalaman(item.keluaran)
      : null

  // Parameter yang sedang bertumbuh (B19): tampil per kunci, bukan JSON utuh.
  const masukanObj = bacaMasukan(item.masukan)
  const param = hidup && masukanObj !== null ? paramBertahap(item.masukan) : null
  const kueri = web === 'halaman' && masukanObj !== null ? kueriFetch(masukanObj) : null

  // Subagent (C18): kartu Task yang punya langkah subagent menampilkan jumlahnya di kepala
  // (dengan spinner selama jalan) dan isi terlipat berupa langkah-langkahnya.
  const sub = item.sublangkah ?? []
  const statusTeks =
    kategori === 'task' && sub.length > 0 && item.keadaan === 'jalan'
      ? `${sub.length} langkah`
      : tanda

  return (
    <details
      className={`chat-lipat chat-alat chat-alat-${kategori}`}
      open={item.keadaan === 'gagal'}
    >
      <summary>
        <span className="chat-alat-ikon" aria-hidden="true">
          {ikon}
        </span>
        <span className="chat-lipat-label">
          <b className="chat-alat-nama">{item.alat === '' ? 'Tool' : item.alat}</b>
          <span className="chat-alat-ringkas">
            {item.ringkas}
            {jumlah !== null && ` · ${jumlah} hasil`}
          </span>
        </span>
        <span
          className={`chat-alat-status ${
            item.keadaan === 'gagal' ? 'gagal' : item.keadaan === 'ok' ? 'ok' : 'jalan'
          }`}
        >
          {statusTeks}
        </span>
      </summary>
      {sub.length > 0 && (
        <div className="chat-sublangkah">
          <div className="chat-sublangkah-kepala">Subagent</div>
          {sub.map((l, i) =>
            l.jenis === 'tool' ? (
              <div key={i} className={`chat-sublangkah-tool ${l.keadaan}`}>
                <span className="tanda" aria-hidden="true">
                  {l.keadaan === 'jalan' ? '◍' : l.keadaan === 'gagal' ? '✕' : '✓'}
                </span>
                <span className="teks">{l.teks}</span>
              </div>
            ) : (
              <div key={i} className={`chat-sublangkah-teks${l.mikir ? ' mikir' : ''}`}>
                {l.teks}
              </div>
            )
          )}
          {item.keadaan === 'jalan' && (
            <div className="chat-sublangkah-sisa">… masih berjalan</div>
          )}
        </div>
      )}
      {param !== null && param.length > 0 && (
        <div className="chat-alat-param">
          {param.map((p) => (
            <div key={p.kunci} className="chat-alat-param-baris">
              <span className="kunci">{p.kunci}</span>
              <span className="nilai">
                {p.nilai}
                {/* Nilai terakhir masih tumbuh: kursor kedip di ujungnya. */}
                {p === param[param.length - 1] && <span className="chat-kursor" />}
              </span>
            </div>
          ))}
          <div className="chat-alat-param-tunggu">… masih menyusun parameter</div>
        </div>
      )}
      {param === null && item.masukan !== '' && <pre>{item.masukan}</pre>}
      {kueri !== null && (
        <div className="chat-web-tanya">
          Pertanyaan: <b>{kueri}</b>
        </div>
      )}
      {hasilWeb !== null && (
        <div className="chat-web-hasil">
          {web === 'carian' ? (
            (hasilWeb as HasilWeb[]).map((h, i) => (
              <div key={i} className="chat-web-butir">
                <b>{h.judul}</b>
                {h.sumber !== '' && <span className="chat-web-url">{domainDari(h.sumber)}</span>}
                {h.kutipan !== '' && <p>{h.kutipan}</p>}
              </div>
            ))
          ) : (
            <div className="chat-web-butir">
              {(hasilWeb as HasilWeb).judul !== '' && <b>{(hasilWeb as HasilWeb).judul}</b>}
              <p>{(hasilWeb as HasilWeb).kutipan}</p>
            </div>
          )}
        </div>
      )}
      {item.keluaran !== null && item.keluaran.trim() !== '' && (
        <pre className="chat-keluaran">{item.keluaran}</pre>
      )}
      {item.gambar.length > 0 && (
        <GambarHasilAlat sumber={item.gambar} keterangan={item.ringkas} berkas={berkas} />
      )}
    </details>
  )
}

/**
 * Kartu pertanyaan dari agent (`AskUserQuestion`): pilih jawaban, lalu kirim ke CLI (T-110).
 * Pertanyaan banyak ditampilkan satu per layar (tab langkah), supaya kartu tidak memanjang.
 */
function KartuPertanyaan({
  item,
  pertanyaan
}: {
  item: Extract<ItemChat, { jenis: 'izin' }>
  pertanyaan: PertanyaanTampil[]
}): JSX.Element {
  // Pilihan sementara per pertanyaan (teks pertanyaan → label yang dicentang).
  const [dipilih, setDipilih] = useState<Record<string, string[]>>({})
  // Ketikan sendiri per pertanyaan (teks pertanyaan → isi kotak).
  const [tulis, setTulis] = useState<Record<string, string>>({})
  const [langkah, setLangkah] = useState(0)
  const [galat, setGalat] = useState<string | null>(null)
  const putus = item.jawab !== null
  const banyakQ = pertanyaan.length > 1
  const terjawab = (q: PertanyaanTampil): boolean =>
    (dipilih[q.pertanyaan]?.length ?? 0) > 0 || (tulis[q.pertanyaan] ?? '').trim() !== ''
  const jumlahTerjawab = pertanyaan.filter(terjawab).length
  const lengkap = jumlahTerjawab === pertanyaan.length

  const pilih = (q: PertanyaanTampil, label: string, nomor: number): void => {
    setDipilih((lama) => {
      const kini = lama[q.pertanyaan] ?? []
      const baru = !q.banyak
        ? [label]
        : kini.includes(label)
          ? kini.filter((l) => l !== label)
          : [...kini, label]
      return { ...lama, [q.pertanyaan]: baru }
    })
    // Pilih satu: pilihan dan ketikan saling menggantikan.
    if (!q.banyak) setTulis((lama) => ({ ...lama, [q.pertanyaan]: '' }))
    // Pilih satu di pertanyaan yang belum terakhir: lanjut sendiri setelah sekejap.
    if (!q.banyak && nomor < pertanyaan.length - 1) {
      window.setTimeout(() => setLangkah((l) => (l === nomor ? nomor + 1 : l)), 350)
    }
  }

  const ketik = (q: PertanyaanTampil, nilai: string): void => {
    setTulis((lama) => ({ ...lama, [q.pertanyaan]: nilai }))
    if (!q.banyak && nilai.trim() !== '') setDipilih((lama) => ({ ...lama, [q.pertanyaan]: [] }))
  }

  const kirim = (boleh: boolean): void => {
    const jawaban = boleh
      ? Object.fromEntries(
          pertanyaan.map((q) => [
            q.pertanyaan,
            jawabanPertanyaan(dipilih[q.pertanyaan] ?? [], tulis[q.pertanyaan] ?? '')
          ])
        )
      : undefined
    window.fungu.izin.jawab(item.kode, boleh, false, jawaban).catch((err: unknown) => {
      setGalat(err instanceof Error ? err.message : String(err))
    })
  }

  if (putus) {
    return (
      <div className="chat-tanya sudah">
        <div className="chat-tanya-kepala">
          <span>🙋 Agent mau tanya</span>
        </div>
        <div className="chat-tanya-ringkas">
          {pertanyaan.map((q, i) => {
            const { pilihan, tulisan } = ringkasJawaban(q, item.jawaban?.[q.pertanyaan])
            const bagian = [
              ...pilihan.map((l) => pecahSaran(l).teks),
              ...(tulisan !== '' ? [`“${tulisan}”`] : [])
            ]
            return (
              <div key={q.pertanyaan}>
                {q.judul !== '' ? q.judul : `Pertanyaan ${i + 1}`} →{' '}
                <b>{bagian.join(', ') || '–'}</b>
              </div>
            )
          })}
        </div>
        <div className="chat-tanya-hasil">
          {item.jawab === 'jangan' ? '✕ Dilewati' : '✓ Sudah dijawab'}
        </div>
      </div>
    )
  }

  const nomor = Math.min(langkah, pertanyaan.length - 1)
  const q = pertanyaan[nomor]
  const terakhir = nomor === pertanyaan.length - 1
  const terpilih = dipilih[q.pertanyaan] ?? []
  const isiTulis = tulis[q.pertanyaan] ?? ''
  const bisaMaju = terakhir ? lengkap : terjawab(q)
  const maju = (): void => (terakhir ? kirim(true) : setLangkah(nomor + 1))
  return (
    <div className="chat-tanya">
      <div className="chat-tanya-kepala">
        <span>🙋 Agent mau tanya</span>
        {banyakQ && (
          <span className="chat-tanya-hitung">
            Pertanyaan {nomor + 1} dari {pertanyaan.length}
          </span>
        )}
      </div>
      {banyakQ && (
        <div className="chat-tanya-langkah" role="tablist">
          {pertanyaan.map((t, i) => (
            <button
              key={t.pertanyaan}
              type="button"
              role="tab"
              aria-selected={i === nomor}
              className={`chat-tanya-tab${i === nomor ? ' aktif' : ''}${terjawab(t) ? ' ok' : ''}`}
              onClick={() => setLangkah(i)}
            >
              <span className="no">{terjawab(t) ? '✓' : i + 1}</span>
              <span className="nama">{t.judul !== '' ? t.judul : `Pertanyaan ${i + 1}`}</span>
            </button>
          ))}
        </div>
      )}
      {/* key = nomor: animasi geser ulang tiap pindah pertanyaan */}
      <div className="chat-tanya-satu" key={nomor}>
        {!banyakQ && q.judul !== '' && <span className="chat-tanya-judul">{q.judul}</span>}
        <p className="chat-tanya-teks">{q.pertanyaan}</p>
        <p className="chat-tanya-petunjuk">{q.banyak ? 'Boleh pilih beberapa' : 'Pilih satu'}</p>
        <div className="chat-tanya-opsi" role={q.banyak ? 'group' : 'radiogroup'}>
          {q.pilihan.map((p) => {
            const info = pecahSaran(p.label)
            const aktif = terpilih.includes(p.label)
            return (
              <button
                key={p.label}
                type="button"
                role={q.banyak ? 'checkbox' : 'radio'}
                aria-checked={aktif}
                className="chat-tanya-pilih"
                onClick={() => pilih(q, p.label, nomor)}
              >
                <span className="tanda" />
                <span className="teks">
                  <span className="label">
                    {info.teks}
                    {info.saran && <span className="saran">Disarankan</span>}
                  </span>
                  {p.keterangan !== '' && <span className="ket">{p.keterangan}</span>}
                </span>
              </button>
            )
          })}
        </div>
        {/* Jawaban ketik sendiri: pilihan agent bisa saja tidak cocok. Enter = lanjut/kirim. */}
        <label className={`chat-tanya-bebas${isiTulis.trim() !== '' ? ' isi' : ''}`}>
          <span className="pena">✎</span>
          <textarea
            rows={1}
            value={isiTulis}
            placeholder="Tulis jawabanmu sendiri…"
            aria-label="Jawaban sendiri"
            onChange={(e) => {
              ketik(q, e.target.value)
              e.target.style.height = 'auto'
              e.target.style.height = `${e.target.scrollHeight}px`
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
              e.preventDefault()
              if (bisaMaju) maju()
            }}
          />
        </label>
      </div>
      <div className="chat-tanya-kaki">
        <span className="sisa">
          {lengkap ? 'Siap dikirim' : `${pertanyaan.length - jumlahTerjawab} belum dijawab`}
        </span>
        {nomor > 0 && (
          <button type="button" className="kembali" onClick={() => setLangkah(nomor - 1)}>
            ‹ Kembali
          </button>
        )}
        <button type="button" className="lewati" onClick={() => kirim(false)}>
          Lewati
        </button>
        <button type="button" className="kirim" disabled={!bisaMaju} onClick={maju}>
          {terakhir ? 'Kirim jawaban' : 'Lanjut ›'}
        </button>
      </div>
      {galat !== null && <div className="chat-tanya-hasil">{galat}</div>}
    </div>
  )
}

/** Kumpulan data proyek untuk opsi "Selalu izinkan" (T-137): id chat + folder kerjanya. */
export interface IzinProyek {
  nodeId: number
  /** Null = chat belum punya folder kerja: aturan proyek tidak tersedia. */
  folder: string | null
}

/**
 * Kartu persetujuan rencana (T-138, C13): permintaan izin dari alat `ExitPlanMode`.
 * Tampilannya khusus — pratinjau rencana terlipat, tombol "Lihat rencana lengkap"
 * (C15, dialog penuh + salin), lalu Setujui/Tolak yang menjawab lewat alur izin biasa.
 * Status chat sudah jadi `butuh_kamu` dari alur izin, jadi di sini cukup UI-nya.
 */
function KartuRencana({
  item,
  onJawab
}: {
  item: Extract<ItemChat, { jenis: 'izin' }>
  onJawab: (kode: string, boleh: boolean) => void
}): JSX.Element {
  const putus = item.jawab !== null
  const [bukaDialog, setBukaDialog] = useState(false)
  const [tersalin, setTersalin] = useState(false)
  const rencana = item.detail ?? ''
  // Pratinjau memakai <details> bawaan supaya rencana panjang tetap terlipat rapi.
  const baris = rencana.split('\n')
  const pratinjau = baris.length > 14 ? `${baris.slice(0, 14).join('\n')}\n…` : rencana

  const salin = (): void => {
    navigator.clipboard
      .writeText(rencana)
      .then(() => {
        setTersalin(true)
        setTimeout(() => setTersalin(false), 1500)
      })
      .catch(() => {})
  }

  return (
    <div className={`chat-rencana${putus ? ' sudah' : ''}`}>
      <div className="chat-rencana-atas">
        <span>🗺️</span>
        <b>Rencana siap</b>
        <span className="chat-rencana-lencana">Plan</span>
      </div>
      <div className="chat-rencana-sub">
        Agent minta persetujuan sebelum keluar dari mode rencana dan mulai eksekusi.
      </div>
      {rencana !== '' && <pre className="chat-rencana-pratinjau">{pratinjau}</pre>}
      {putus ? (
        <div className={`chat-rencana-jawab ${item.jawab === 'boleh' ? 'ok' : 'no'}`}>
          {item.jawab === 'boleh'
            ? '✓ Disetujui — agent lanjut eksekusi'
            : '✕ Ditolak — agent tetap di mode rencana'}
        </div>
      ) : (
        <div className="chat-rencana-opsi">
          {rencana !== '' && (
            <button
              type="button"
              className="chat-rencana-lihat"
              onClick={() => setBukaDialog(true)}
            >
              📄 Lihat rencana lengkap
            </button>
          )}
          <span className="chat-rencana-ruang" />
          <button
            type="button"
            className="chat-rencana-tolak"
            onClick={() => onJawab(item.kode, false)}
          >
            Tolak
          </button>
          <button
            type="button"
            className="chat-rencana-setuju"
            onClick={() => onJawab(item.kode, true)}
          >
            ✓ Setujui
          </button>
        </div>
      )}
      {bukaDialog && (
        <div
          className="chat-rencana-lapis"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBukaDialog(false)
          }}
        >
          <div className="chat-rencana-dialog" role="dialog" aria-modal="true" aria-label="Rencana lengkap">
            <div className="chat-rencana-dialog-kepala">
              <span>🗺️</span>
              <b>Rencana lengkap</b>
              <button type="button" className="chat-rencana-salin" onClick={salin}>
                {tersalin ? '✓ Tersalin' : '📋 Salin'}
              </button>
            </div>
            <div className="chat-rencana-dialog-isi">{rencana}</div>
            <div className="chat-rencana-dialog-kaki">
              <button type="button" onClick={() => setBukaDialog(false)}>
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Kartu permintaan izin (T-033), diperluas T-137: opsi "Selalu izinkan (chat ini)" (C10),
 * "Selalu izinkan untuk proyek ini" yang menulis aturan (C03), dan tanda perintah
 * berbahaya dengan tombol "Tetap bolehkan" (C04). Permintaan yang dijawab otomatis tidak
 * pernah jadi kartu — hanya catatan kecil di aliran (C05).
 */
function KartuIzin({
  item,
  onJawab,
  izinProyek
}: {
  item: Extract<ItemChat, { jenis: 'izin' }>
  onJawab: (kode: string, boleh: boolean, terus?: boolean) => void
  /** Data proyek; tanpa ini (mis. kartu lama) opsi selalu-izinkan disembunyikan. */
  izinProyek?: IzinProyek
}): JSX.Element {
  const putus = item.jawab !== null
  const [bukaAturan, setBukaAturan] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  // Rencana (T-138, C13): kartu khusus, bukan kartu izin generik.
  if (item.alat.toLowerCase() === 'exitplanmode') {
    return <KartuRencana item={item} onJawab={onJawab} />
  }
  if (item.pertanyaan !== null) return <KartuPertanyaan item={item} pertanyaan={item.pertanyaan} />

  const berbahaya = putus ? null : tandaBerbahaya(item.detail)

  const jawabSelaluSesi = (): void => {
    if (!izinProyek) return
    void window.fungu.izin
      .selalu(izinProyek.nodeId, true)
      .then(() => onJawab(item.kode, true))
      .catch((err: unknown) => setGalat(err instanceof Error ? err.message : String(err)))
  }

  /** Tulis aturan dari permintaan ini ke folder kerja, lalu bolehkan kartunya. */
  const jawabSelaluProyek = (): void => {
    if (!izinProyek?.folder) return
    const aturan = aturanDariPermintaan(item.alat, item.detail)
    void window.fungu.izin
      .aturanTambah(izinProyek.folder, aturan.alat, aturan.pola)
      .then(() => onJawab(item.kode, true))
      .catch((err: unknown) => setGalat(err instanceof Error ? err.message : String(err)))
  }

  return (
    <div
      className={`chat-izin${putus ? ' sudah' : ''}${berbahaya !== null ? ' berbahaya' : ''}`}
    >
      <div className="chat-izin-atas">
        <span>🙋</span>
        <b>{item.ringkas}</b>
      </div>
      {berbahaya !== null && (
        <div className="chat-izin-peringatan">
          <span>⚠️</span>
          <span>
            <b>Perintah berbahaya</b> — terdeteksi <code>{berbahaya}</code>. Periksa dulu sebelum
            mengizinkan.
          </span>
        </div>
      )}
      {item.detail !== null && <pre className="chat-izin-detail">{item.detail}</pre>}
      {putus ? (
        <div className="chat-izin-jawab">
          {item.jawab === 'jangan'
            ? '✕ Jangan dulu'
            : item.jawab === 'terus'
              ? `✓ Boleh, dan ${item.pilihan?.label ?? 'jangan tanya lagi'}`
              : '✓ Boleh, sudah dijalankan'}
        </div>
      ) : (
        <>
          <div className="chat-izin-opsi">
            <button
              type="button"
              className={`chat-izin-boleh${berbahaya !== null ? ' tetap' : ''}`}
              onClick={() => onJawab(item.kode, true)}
            >
              {berbahaya !== null ? 'Tetap bolehkan' : 'Boleh'}
            </button>
            {item.pilihan !== null && (
              <button
                type="button"
                className="chat-izin-terus"
                onClick={() => onJawab(item.kode, true, true)}
              >
                Boleh, dan {item.pilihan.label}
                {item.pilihan.keterangan !== '' && <small>{item.pilihan.keterangan}</small>}
              </button>
            )}
            <button
              type="button"
              className="chat-izin-jangan"
              onClick={() => onJawab(item.kode, false)}
            >
              Jangan dulu
            </button>
          </div>
          {izinProyek && (
            <div className="chat-izin-selalu">
              <button
                type="button"
                className="selalu-chip"
                title="Semua izin chat ini dijawab otomatis selama sesi agent hidup"
                onClick={jawabSelaluSesi}
              >
                ⚡ Selalu izinkan (chat ini)
              </button>
              {izinProyek.folder !== null && (
                <button
                  type="button"
                  className="selalu-chip"
                  title="Tulis aturan izin untuk folder kerja ini"
                  onClick={jawabSelaluProyek}
                >
                  📁 Selalu izinkan untuk proyek ini
                </button>
              )}
            </div>
          )}
          {izinProyek?.folder && (
            <div className="chat-izin-kelola">
              <button type="button" onClick={() => setBukaAturan(true)}>
                Kelola aturan izin proyek…
              </button>
            </div>
          )}
        </>
      )}
      {galat !== null && <div className="chat-izin-jawab galat">{galat}</div>}
      {bukaAturan && izinProyek?.folder && (
        <DialogAturanIzin folder={izinProyek.folder} onTutup={() => setBukaAturan(false)} />
      )}
    </div>
  )
}

/** Baris ikon aksi di bawah balon, muncul saat balon di-hover (T-132, opsi A). */
function BarisAksi({
  daftar,
  tersalin,
  onAksi
}: {
  daftar: AksiPesan[]
  tersalin: boolean
  onAksi: (a: AksiPesan) => void
}): JSX.Element {
  const glyph: Record<AksiPesan, string> = { salin: '⧉', edit: '✎', ulangi: '⟳', fork: '⑂' }
  return (
    <div className="chat-aksi" role="toolbar" aria-label="Aksi pesan">
      {daftar.map((a) => (
        <button
          key={a}
          type="button"
          className={`chat-aksi-ib${a === 'salin' && tersalin ? ' ok' : ''}`}
          title={a === 'salin' && tersalin ? 'Tersalin' : keteranganAksi(a)}
          aria-label={keteranganAksi(a)}
          onClick={() => onAksi(a)}
        >
          {a === 'salin' && tersalin ? '✓' : glyph[a]}
        </button>
      ))}
    </div>
  )
}

/** Edit inline pesan user (T-132, B01): textarea menggantikan balon sampai disimpan/batal. */
function EditInline({
  teks,
  onChange,
  onSimpan,
  onBatal
}: {
  teks: string
  onChange: (v: string) => void
  onSimpan: () => void
  onBatal: () => void
}): JSX.Element {
  return (
    <div className="chat-edit">
      <textarea
        rows={3}
        value={teks}
        autoFocus
        aria-label="Edit pesan"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            // Esc di sini hanya membatalkan edit, bukan menghentikan agent (A04).
            e.preventDefault()
            e.stopPropagation()
            onBatal()
          } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            onSimpan()
          }
        }}
      />
      <div className="chat-edit-kaki">
        <button type="button" onClick={onBatal}>
          Batal
        </button>
        <button type="button" className="utama" onClick={onSimpan}>
          Kirim ulang dengan teks ini
        </button>
      </div>
    </div>
  )
}

/**
 * Balon pesan user: teks + lampiran (thumbnail gambar, chip berkas) — T-103.
 * Thumbnail gambar bisa diklik untuk dilihat besar (T-118); berkasnya ada di folder data
 * Fungu, jadi pratinjaunya tanpa tombol Unduh. Chip berkas non-gambar (T-162) meniru chip
 * komposer (A23): klik chip PDF/video/teks membuka pratinjau yang sama dengan komposer.
 */
function GelembungUser({
  item,
  berkas,
  edit
}: {
  item: Extract<ItemChat, { jenis: 'user' }>
  berkas?: InfoBerkasChat
  /** Sedang diedit (T-132, B01): textarea menggantikan isi balon. */
  edit?: { teks: string; onChange: (v: string) => void; onSimpan: () => void; onBatal: () => void }
}): JSX.Element {
  const [pratinjau, setPratinjau] = useState<{ daftar: GambarJawaban[]; awal: number } | null>(null)
  /** Lampiran non-gambar yang pratinjaunya sedang terbuka (isi sudah dibaca dari disk). */
  const [berkasPratinjau, setBerkasPratinjau] = useState<BerkasPratinjau | null>(null)
  const gambar = item.lampiran.filter((l) => l.gambar && l.thumb !== null)
  const berkasLain = item.lampiran.filter((l) => !(l.gambar && l.thumb !== null))

  /** Klik chip lampiran terkirim: baca isinya dari folder data Fungu, lalu pratinjau. */
  const bukaBerkas = (b: LampiranTampil): void => {
    if (!bisaPratinjauTersimpan(b)) return
    window.fungu.lampiran
      .baca(b.jalur ?? '')
      .then((hasil) =>
        setBerkasPratinjau({ nama: b.nama, mime: b.mime, data: hasil.data, ukuran: hasil.ukuran })
      )
      .catch(() => {
        // Berkasnya hilang atau tidak terbaca: chip dibiarkan diam saja.
      })
  }

  // Sedang diedit (T-132, B01): textarea menggantikan seluruh balon, bukan menempel di dalamnya.
  if (edit) {
    return (
      <EditInline
        teks={edit.teks}
        onChange={edit.onChange}
        onSimpan={edit.onSimpan}
        onBatal={edit.onBatal}
      />
    )
  }

  return (
    <div className="chat-saya" data-chat-item={item.id}>
      {item.teks !== '' && <span className="chat-saya-teks">{item.teks}</span>}
      {gambar.length > 0 && (
        <div className="chat-saya-gambar">
          {gambar.map((g, i) => {
            const asal = item.lampiran.indexOf(g)
            return (
              <button
                type="button"
                className="chat-saya-gambar-satu"
                key={`${g.nama}-${i}`}
                title={`${g.nama}\nKlik untuk memperbesar`}
                aria-label={`Perbesar gambar: ${g.nama}`}
                onClick={() =>
                  setPratinjau(daftarPratinjau(item.lampiran, gambarPratinjauTersimpan, asal))
                }
              >
                <img src={g.thumb ?? ''} alt={g.nama} />
              </button>
            )
          })}
        </div>
      )}
      {berkasLain.length > 0 && (
        <div className="chat-saya-lampiran">
          {berkasLain.map((b, i) => {
            const bisa = bisaPratinjauTersimpan(b)
            const jenis = labelJenisBerkas(b.mime, b.nama)
            return (
              <button
                type="button"
                className="chat-saya-lampiran-satu"
                key={`${b.nama}-${i}`}
                title={
                  bisa
                    ? `${b.nama}\nKlik untuk melihat isinya`
                    : `${b.nama} — jenis ini belum bisa dipratinjau`
                }
                aria-label={bisa ? `Pratinjau lampiran: ${b.nama}` : `Lampiran: ${b.nama}`}
                onClick={() => bukaBerkas(b)}
              >
                <span className="jenis" aria-hidden="true">
                  {jenis}
                </span>
                <span className="isi">
                  <b>{b.nama}</b>
                  {b.ukuran > 0 && <small>{labelUkuran(b.ukuran)}</small>}
                </span>
              </button>
            )
          })}
        </div>
      )}
      {pratinjau !== null && pratinjau.daftar.length > 0 && (
        <PratinjauGambar
          daftar={pratinjau.daftar}
          awal={pratinjau.awal}
          onTutup={() => setPratinjau(null)}
          berkas={berkas}
          bolehUnduh={false}
        />
      )}
      {berkasPratinjau !== null && (
        <PratinjauLampiran berkas={berkasPratinjau} onTutup={() => setBerkasPratinjau(null)} />
      )}
    </div>
  )
}

/** Satu item chat → tampilan. Tampilan mengikuti design/acuan/Fungu Node Tree.html. */
export function Gelembung({
  item,
  onJawab,
  izinProyek,
  berkas,
  login,
  aksi,
  edit
}: {
  item: ItemChat
  onJawab: (kode: string, boleh: boolean, terus?: boolean) => void
  /** Chat pemilik jawaban, dipakai tautan berkas di balon teks (T-082). */
  berkas?: InfoBerkasChat
  /** Konteks kartu login Claude (T-108): hanya kartu terbaru yang `aktif`. */
  login?: Omit<ComponentProps<typeof KartuLoginClaude>, 'pesan'>
  /** Aksi pesan di bawah balon (T-132): hanya balon percakapan yang punya. */
  aksi?: { daftar: AksiPesan[]; tersalin: boolean; onAksi: (a: AksiPesan) => void }
  /** Edit inline balon user (T-132, B01). */
  edit?: { teks: string; onChange: (v: string) => void; onSimpan: () => void; onBatal: () => void }
  /** Konteks proyek untuk opsi "Selalu izinkan" di kartu izin (T-137). */
  izinProyek?: IzinProyek
}): JSX.Element {
  const baris =
    aksi && aksi.daftar.length > 0 ? (
      <BarisAksi daftar={aksi.daftar} tersalin={aksi.tersalin} onAksi={aksi.onAksi} />
    ) : null
  switch (item.jenis) {
    case 'user':
      return (
        <>
          <GelembungUser item={item} berkas={berkas} edit={edit} />
          {baris}
        </>
      )
    case 'teks':
      return (
        <>
          <div className="chat-bot" data-chat-item={item.id}>
            {item.dariSubagent && <span className="chat-subagent">dari subagent</span>}
            {/* Balon `ID_HIDUP` masih bertumbuh: tanda markdown yang belum selesai dirapikan. */}
            <IsiMarkdown teks={item.teks} hidup={item.id === ID_HIDUP} berkas={berkas} />
          </div>
          {baris}
        </>
      )
    case 'thinking': {
      // B15: saat streaming terbuka (id hidup); selesai otomatis terlipat karena kartu baru
      // (dari event utuh) default-nya tertutup, dan kepalanya berisi lama berpikir.
      const lagiMikir = item.id === ID_HIDUP
      return (
        <details className="chat-lipat chat-mikir" open={lagiMikir}>
          <summary>
            <span className="chat-lipat-label">
              {lagiMikir
                ? '💭 Lagi berpikir…'
                : item.lama !== null
                  ? '💭 Berpikir'
                  : '💭 Cara mikirnya'}
            </span>
            {item.lama !== null && teksLama(item.lama) !== '' && (
              <span className="chat-lama">{teksLama(item.lama)}</span>
            )}
          </summary>
          <div className="chat-mikir-isi">{item.teks}</div>
        </details>
      )
    }
    case 'tool':
      return <KartuTool item={item} berkas={berkas} />
    case 'diff':
      return <KartuDiff item={item} />
    case 'galat':
      return <div className="chat-galat">⚠️ {item.teks}</div>
    case 'ringkas':
      // Penanda konteks diringkas (B25): baris kecil di tengah aliran, bukan banner.
      return (
        <p className="chat-ringkas">
          <span>{teksPenandaRingkas(item.pre, item.post)}</span>
        </p>
      )
    case 'catatan': {
      const jam = jamCatatan(item.waktu)
      return (
        <p className="chat-catatan">
          <span>{item.teks}</span>
          {jam !== null && <span className="chat-catatan-waktu">{jam}</span>}
        </p>
      )
    }
    case 'login':
      return login ? <KartuLoginClaude {...login} pesan={item.pesan} /> : <></>
    case 'izin':
      return <KartuIzin item={item} onJawab={onJawab} izinProyek={izinProyek} />
  }
}
