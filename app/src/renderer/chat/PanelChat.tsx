import { useEffect, useMemo, useRef, useState } from 'react'
import type { JSX } from 'react'
import type { EventChat, Node, Sesi } from '@shared/tipe'
import { Gelembung } from './Gelembung'
import { susunPesan, tambahDelta, uraiDelta, type ItemChat } from './pesan'
import './chat.css'

interface Props {
  node: Node
  /** Jalur grup di atas chat ini, mis. "🧠 Second Brain › 🏢 Kerjaan Kantor". */
  jalur: string
  onTutup: () => void
}

const LABEL_STATUS: Record<Sesi['status'], string> = {
  jalan: 'Lagi jalan',
  butuh_kamu: 'Butuh kamu',
  nunggu: 'Nunggu',
  beres: 'Beres',
  kendala: 'Ada kendala'
}

/** Panel chat satu node: riwayat pesan, cara mikir, kartu tool, diff, dan teks bertahap. */
export function PanelChat({ node, jalur, onTutup }: Props): JSX.Element {
  const [events, setEvents] = useState<EventChat[]>([])
  const [delta, setDelta] = useState<ItemChat[]>([])
  const [sesi, setSesi] = useState<Sesi | null>(null)
  const [memuat, setMemuat] = useState(true)
  /** Agent sedang bekerja (indikator "sedang mengerjakan…"). */
  const [jalan, setJalan] = useState(false)
  const aliran = useRef<HTMLDivElement | null>(null)

  const items = useMemo(() => {
    const dasar = susunPesan(events)
    return delta.length > 0 ? [...dasar, ...delta] : dasar
  }, [events, delta])

  // Riwayat dimuat sekali per chat; sesi ikut diambil untuk label status.
  useEffect(() => {
    let hidup = true
    setEvents([])
    setDelta([])
    setJalan(false)
    setMemuat(true)
    void (async () => {
      try {
        const [riwayat, dataSesi] = await Promise.all([
          window.fungu.event.daftar({ node_id: node.id }),
          window.fungu.sesi.ambil(node.id)
        ])
        if (!hidup) return
        setEvents(riwayat)
        setSesi(dataSesi)
        setJalan(dataSesi?.status === 'jalan')
      } catch (galat) {
        console.error('Gagal memuat chat', galat)
      } finally {
        if (hidup) setMemuat(false)
      }
    })()
    return () => {
      hidup = false
    }
  }, [node.id])

  // Event baru dari agent: delta menumbuhkan balon, event utuh menambah riwayat.
  useEffect(() => {
    return window.fungu.event.dengarkan((e) => {
      if (e.node_id !== node.id) return
      if (e.id === null) {
        let mentah: unknown
        try {
          mentah = JSON.parse(e.isi)
        } catch {
          mentah = null
        }
        const d = uraiDelta(mentah)
        if (!d) return
        setJalan(true)
        setDelta((lama) => tambahDelta(lama, d))
        return
      }
      const baru: EventChat = {
        id: e.id,
        node_id: e.node_id,
        jenis: e.jenis,
        isi: e.isi,
        parent_tool_id: e.parent_tool_id,
        waktu: ''
      }
      setEvents((lama) => (lama.some((x) => x.id === baru.id) ? lama : [...lama, baru]))
      if (baru.jenis === 'hasil' || baru.jenis === 'error') setJalan(false)
      else if (baru.jenis !== 'sistem' && baru.jenis !== 'kuota' && baru.jenis !== 'lain')
        setJalan(true)
      // Pesan utuh sudah datang: balon sementara dari delta dibuang.
      if (
        baru.jenis === 'teks' ||
        baru.jenis === 'thinking' ||
        baru.jenis === 'tool_use' ||
        baru.jenis === 'hasil'
      ) {
        setDelta([])
      }
    })
  }, [node.id])

  // Selalu tempel ke bawah, seperti percakapan biasa.
  useEffect(() => {
    const el = aliran.current
    if (el) el.scrollTop = el.scrollHeight
  }, [items, jalan, memuat])
  return (
    <div className="chat-panel">
      <header className="chat-kepala">
        <div className="chat-kepala-atas">
          <span>💬</span>
          <b>{node.nama}</b>
          {sesi && (
            <span className={`chat-pil chat-pil-${sesi.status}`}>{LABEL_STATUS[sesi.status]}</span>
          )}
          <button type="button" className="chat-tutup" onClick={onTutup} title="Tutup panel">
            ✕
          </button>
        </div>
        {jalur !== '' && <div className="chat-jalur">{jalur}</div>}
      </header>

      <div className="chat-aliran" ref={aliran}>
        {memuat ? (
          <div className="chat-kosong">Memuat percakapan…</div>
        ) : items.length === 0 && !jalan ? (
          <div className="chat-bot">
            Belum ada pesan di chat ini. Begitu agent mulai bekerja, isinya muncul di sini.
          </div>
        ) : (
          items.map((item) => <Gelembung key={item.id} item={item} />)
        )}
        {jalan && (
          <div className="chat-ngetik">
            <i />
            <i />
            <i />
            sedang mengerjakan…
          </div>
        )}
      </div>

      <footer className="chat-tulis">
        <textarea
          className="chat-kotak"
          placeholder="Menulis pesan ke agent belum aktif."
          disabled
          rows={2}
        />
        <div className="chat-tulis-bawah">
          <span className="chat-chip">🤖 {sesi ? 'Agent' : 'Belum ada agent'}</span>
          <span className="chat-chip">🔒 Tanya dulu</span>
          <button type="button" className="chat-kirim" disabled>
            Kirim
          </button>
        </div>
        <p className="chat-catatan">
          Mengirim pesan menyala setelah pengaturan provider selesai (T-040).
        </p>
      </footer>
    </div>
  )
}
