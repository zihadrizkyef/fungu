import { useState, type ComponentProps, type JSX } from 'react'
import type { BarisDiff, ItemChat, PertanyaanTampil } from './pesan'
import { ID_HIDUP } from './pesan'
import type { InfoBerkasChat } from './berkas-chat'
import { GambarHasilAlat, IsiMarkdown } from './Markdown'
import { labelUkuran } from './lampiran-ui'
import { KartuLoginClaude } from './KartuLoginClaude'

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

function KartuTool({
  item,
  berkas
}: {
  item: Extract<ItemChat, { jenis: 'tool' }>
  berkas?: InfoBerkasChat
}): JSX.Element {
  const tanda = item.keadaan === 'ok' ? '✓' : item.keadaan === 'gagal' ? '✕' : '⏳'
  return (
    <details className="chat-lipat" open={item.keadaan === 'gagal'}>
      <summary>
        <span className={`chat-${item.keadaan === 'gagal' ? 'buang' : 'ok'}`}>{tanda}</span>
        <span className="chat-lipat-label">🔧 {item.ringkas}</span>
      </summary>
      {item.masukan !== '' && <pre>{item.masukan}</pre>}
      {item.keluaran !== null && item.keluaran.trim() !== '' && (
        <pre className="chat-keluaran">{item.keluaran}</pre>
      )}
      {item.gambar.length > 0 && (
        <GambarHasilAlat sumber={item.gambar} keterangan={item.ringkas} berkas={berkas} />
      )}
    </details>
  )
}

/** Kartu pertanyaan dari agent (`AskUserQuestion`): pilih jawaban, lalu kirim ke CLI. */
function KartuPertanyaan({
  item,
  pertanyaan
}: {
  item: Extract<ItemChat, { jenis: 'izin' }>
  pertanyaan: PertanyaanTampil[]
}): JSX.Element {
  // Pilihan sementara per pertanyaan (teks pertanyaan → label yang dicentang).
  const [dipilih, setDipilih] = useState<Record<string, string[]>>({})
  const [galat, setGalat] = useState<string | null>(null)
  const putus = item.jawab !== null
  const lengkap = pertanyaan.every((q) => (dipilih[q.pertanyaan]?.length ?? 0) > 0)

  const pilih = (q: PertanyaanTampil, label: string): void => {
    setDipilih((lama) => {
      const kini = lama[q.pertanyaan] ?? []
      const baru = !q.banyak
        ? [label]
        : kini.includes(label)
          ? kini.filter((l) => l !== label)
          : [...kini, label]
      return { ...lama, [q.pertanyaan]: baru }
    })
  }

  const kirim = (boleh: boolean): void => {
    const jawaban = boleh
      ? Object.fromEntries(
          pertanyaan.map((q) => [q.pertanyaan, (dipilih[q.pertanyaan] ?? []).join(', ')])
        )
      : undefined
    window.fungu.izin.jawab(item.kode, boleh, false, jawaban).catch((err: unknown) => {
      setGalat(err instanceof Error ? err.message : String(err))
    })
  }

  return (
    <div className={`chat-izin chat-tanya${putus ? ' sudah' : ''}`}>
      {pertanyaan.map((q) => {
        const terpilih = putus
          ? (item.jawaban?.[q.pertanyaan]?.split(', ') ?? [])
          : (dipilih[q.pertanyaan] ?? [])
        return (
          <div key={q.pertanyaan} className="chat-tanya-satu">
            <div className="chat-izin-atas">
              <span>🙋</span>
              {q.judul !== '' && <small className="chat-tanya-judul">{q.judul}</small>}
              <b>{q.pertanyaan}</b>
            </div>
            <div className="chat-izin-opsi">
              {q.pilihan.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className={`chat-izin-terus${terpilih.includes(p.label) ? ' dipilih' : ''}`}
                  disabled={putus}
                  aria-pressed={terpilih.includes(p.label)}
                  onClick={() => pilih(q, p.label)}
                >
                  {p.label}
                  {p.keterangan !== '' && <small>{p.keterangan}</small>}
                </button>
              ))}
            </div>
          </div>
        )
      })}
      {putus ? (
        <div className="chat-izin-jawab">
          {item.jawab === 'jangan' ? '✕ Dilewati' : '✓ Sudah dijawab'}
        </div>
      ) : (
        <div className="chat-izin-opsi">
          <button
            type="button"
            className="chat-izin-boleh"
            disabled={!lengkap}
            onClick={() => kirim(true)}
          >
            Kirim jawaban
          </button>
          <button type="button" className="chat-izin-jangan" onClick={() => kirim(false)}>
            Lewati
          </button>
        </div>
      )}
      {galat !== null && <div className="chat-izin-jawab">{galat}</div>}
    </div>
  )
}

function KartuIzin({
  item,
  onJawab
}: {
  item: Extract<ItemChat, { jenis: 'izin' }>
  onJawab: (kode: string, boleh: boolean, terus?: boolean) => void
}): JSX.Element {
  const putus = item.jawab !== null
  if (item.pertanyaan !== null) return <KartuPertanyaan item={item} pertanyaan={item.pertanyaan} />
  return (
    <div className={`chat-izin${putus ? ' sudah' : ''}`}>
      <div className="chat-izin-atas">
        <span>🙋</span>
        <b>{item.ringkas}</b>
      </div>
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
        <div className="chat-izin-opsi">
          <button
            type="button"
            className="chat-izin-boleh"
            onClick={() => onJawab(item.kode, true)}
          >
            Boleh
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
      )}
    </div>
  )
}

/** Balon pesan user: teks + lampiran (thumbnail gambar, chip nama berkas) — T-103. */
function GelembungUser({ item }: { item: Extract<ItemChat, { jenis: 'user' }> }): JSX.Element {
  const gambar = item.lampiran.filter((l) => l.gambar && l.thumb !== null)
  const berkas = item.lampiran.filter((l) => !(l.gambar && l.thumb !== null))
  return (
    <div className="chat-saya">
      {item.teks !== '' && <span className="chat-saya-teks">{item.teks}</span>}
      {gambar.length > 0 && (
        <div className="chat-saya-gambar">
          {gambar.map((g, i) => (
            <img key={`${g.nama}-${i}`} src={g.thumb ?? ''} alt={g.nama} title={g.nama} />
          ))}
        </div>
      )}
      {berkas.length > 0 && (
        <div className="chat-saya-berkas">
          {berkas.map((b, i) => (
            <span
              className="chat-saya-berkas-satu"
              key={`${b.nama}-${i}`}
              title={b.jalur ?? b.nama}
            >
              <span aria-hidden="true">📄</span>
              <span className="nm">{b.nama}</span>
              {b.ukuran > 0 && <span className="uk">{labelUkuran(b.ukuran)}</span>}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

/** Satu item chat → tampilan. Tampilan mengikuti design/acuan/Fungu Node Tree.html. */
export function Gelembung({
  item,
  onJawab,
  berkas,
  login
}: {
  item: ItemChat
  onJawab: (kode: string, boleh: boolean, terus?: boolean) => void
  /** Chat pemilik jawaban, dipakai tautan berkas di balon teks (T-082). */
  berkas?: InfoBerkasChat
  /** Konteks kartu login Claude (T-108): hanya kartu terbaru yang `aktif`. */
  login?: Omit<ComponentProps<typeof KartuLoginClaude>, 'pesan'>
}): JSX.Element {
  switch (item.jenis) {
    case 'user':
      return <GelembungUser item={item} />
    case 'teks':
      return (
        <div className="chat-bot">
          {item.dariSubagent && <span className="chat-subagent">dari subagent</span>}
          {/* Balon `ID_HIDUP` masih bertumbuh: tanda markdown yang belum selesai dirapikan. */}
          <IsiMarkdown teks={item.teks} hidup={item.id === ID_HIDUP} berkas={berkas} />
        </div>
      )
    case 'thinking':
      return (
        <details className="chat-lipat chat-mikir">
          <summary>
            <span className="chat-lipat-label">💭 Lihat cara mikirnya</span>
          </summary>
          <div className="chat-mikir-isi">{item.teks}</div>
        </details>
      )
    case 'tool':
      return <KartuTool item={item} berkas={berkas} />
    case 'diff':
      return <KartuDiff item={item} />
    case 'galat':
      return <div className="chat-galat">⚠️ {item.teks}</div>
    case 'login':
      return login ? <KartuLoginClaude {...login} pesan={item.pesan} /> : <></>
    case 'izin':
      return <KartuIzin item={item} onJawab={onJawab} />
  }
}
