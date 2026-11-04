import type { JSX } from 'react'
import type { BarisDiff, ItemChat } from './pesan'

/** Tanda dan warna untuk tiap jenis baris diff. */
const TANDA_DIFF: Record<BarisDiff['tanda'], string> = {
  ' ': '',
  '-': '−',
  '+': '+'
}

function KartuDiff({ item }: { item: Extract<ItemChat, { jenis: 'diff' }> }): JSX.Element {
  return (
    <details className="chat-lipat chat-diff">
      <summary>
        <span className="chat-diff-angka">
          <b className="chat-tambah">+{item.ditambah}</b>{' '}
          <b className="chat-buang">−{item.dibuang}</b>
        </span>
        <span className="chat-lipat-label">📝 {item.berkas}</span>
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

function KartuTool({ item }: { item: Extract<ItemChat, { jenis: 'tool' }> }): JSX.Element {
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
    </details>
  )
}

/** Satu item chat → tampilan. Tampilan mengikuti design/acuan/Fungu Node Tree.html. */
export function Gelembung({ item }: { item: ItemChat }): JSX.Element {
  switch (item.jenis) {
    case 'user':
      return <div className="chat-saya">{item.teks}</div>
    case 'teks':
      return (
        <div className="chat-bot">
          {item.dariSubagent && <span className="chat-subagent">dari subagent</span>}
          {item.teks}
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
      return <KartuTool item={item} />
    case 'diff':
      return <KartuDiff item={item} />
    case 'galat':
      return <div className="chat-galat">⚠️ {item.teks}</div>
  }
}
