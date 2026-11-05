import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { JSX } from 'react'
import type { EventChat, Node, PemakaianNode, ProviderTampil, Sesi } from '@shared/tipe'
import { formatToken, formatUsd } from '../kanvas/pemakaian'
import { Gelembung } from './Gelembung'
import {
  bolehKirim,
  namaFolder,
  pilihanEffort,
  pilihanModel,
  rapikanEffort,
  rapikanModel,
  sumberAwal,
  type Sumber
} from './komposer'
import { susunPesan, tambahDelta, uraiDelta, type ItemChat } from './pesan'
import './chat.css'

interface Props {
  node: Node
  /** Jalur grup di atas chat ini, mis. "🧠 Second Brain › 🏢 Kerjaan Kantor". */
  jalur: string
  /** Biaya dan token chat ini (T-051); null bila belum ada pemakaian. */
  pemakaian: PemakaianNode | null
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
export function PanelChat({ node, jalur, pemakaian, onTutup }: Props): JSX.Element {
  const [events, setEvents] = useState<EventChat[]>([])
  const [delta, setDelta] = useState<ItemChat[]>([])
  const [sesi, setSesi] = useState<Sesi | null>(null)
  const [memuat, setMemuat] = useState(true)
  /** Agent sedang bekerja (indikator "sedang mengerjakan…"). */
  const [jalan, setJalan] = useState(false)
  const [daftarProvider, setDaftarProvider] = useState<ProviderTampil[]>([])
  const [sumber, setSumber] = useState<Sumber>({ provider_id: null, model: null, effort: null })
  const [teks, setTeks] = useState('')
  const [galatKirim, setGalatKirim] = useState<string | null>(null)
  const [mengirim, setMengirim] = useState(false)
  const [folder, setFolder] = useState<string | null>(node.folder_kerja)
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
    setFolder(node.folder_kerja)
    setTeks('')
    setGalatKirim(null)
    void (async () => {
      try {
        const [riwayat, dataSesi, providers] = await Promise.all([
          window.fungu.event.daftar({ node_id: node.id }),
          window.fungu.sesi.ambil(node.id),
          window.fungu.provider.daftar()
        ])
        if (!hidup) return
        setEvents(riwayat)
        setSesi(dataSesi)
        setJalan(dataSesi?.status === 'jalan')
        setDaftarProvider(providers)
        setSumber(sumberAwal(providers, dataSesi))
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
      setEvents((lama) => {
        if (lama.some((x) => x.id === baru.id)) return lama
        // Balon sementara dari optimisme kirim dibuang begitu pesan aslinya tersimpan.
        const dasar = baru.jenis === 'pesan_user' ? lama.filter((x) => x.id > 0) : lama
        return [...dasar, baru]
      })
      // Status chat juga berubah (jalan / butuh_kamu / nunggu / kendala): baca ulang sesi.
      void window.fungu.sesi.ambil(node.id).then((s) => {
        if (s) setSesi(s)
      })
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

  const providerSekarang = daftarProvider.find((p) => p.id === sumber.provider_id)
  const modelPilihan = pilihanModel(providerSekarang, sumber.model)
  const effortPilihan = pilihanEffort(providerSekarang, sumber.model)

  /** Pilih folder kerja chat ini; alat baca/tulis/jalankan hanya jalan di dalamnya (K-20). */
  const pilihFolder = useCallback(async (): Promise<void> => {
    try {
      const path = await window.fungu.folder.pilih()
      if (!path) return
      await window.fungu.node.ubah(node.id, { folder_kerja: path })
      setFolder(path)
      setGalatKirim(null)
    } catch (err) {
      setGalatKirim(err instanceof Error ? err.message : String(err))
    }
  }, [node.id])

  /** Kirim pesan: balon user langsung tampil, sisanya datang lewat `event:baru`. */
  const kirim = useCallback(async (): Promise<void> => {
    if (!bolehKirim(teks, jalan) || mengirim) return
    const isi = teks.trim()
    setTeks('')
    setGalatKirim(null)
    setMengirim(true)
    // Tampilkan dulu: event dari main bisa datang sebelum IPC selesai.
    setEvents((lama) => [
      ...lama,
      {
        id: -Date.now(),
        node_id: node.id,
        jenis: 'pesan_user',
        isi: JSON.stringify({ type: 'user', message: { role: 'user', content: isi } }),
        parent_tool_id: null,
        waktu: ''
      }
    ])
    setJalan(true)
    try {
      await window.fungu.sesi.kirim({
        node_id: node.id,
        teks: isi,
        provider_id: sumber.provider_id ?? undefined,
        model: sumber.model,
        effort: sumber.effort
      })
    } catch (err) {
      setGalatKirim(
        (err instanceof Error ? err.message : String(err))
          .replace(/^Error invoking remote method '[^']+':\s*/i, '')
          .replace(/^Error:\s*/i, '')
      )
      setJalan(false)
      setTeks(isi)
    } finally {
      setMengirim(false)
    }
  }, [teks, jalan, mengirim, sumber, node.id])

  /** Hentikan agent yang sedang bekerja. */
  const hentikan = useCallback(async (): Promise<void> => {
    try {
      await window.fungu.sesi.hentikan(node.id)
    } catch (err) {
      setGalatKirim(err instanceof Error ? err.message : String(err))
    }
  }, [node.id])

  /** Jawab permintaan izin dari agent (T-033). */
  const jawab = useCallback((kode: string, boleh: boolean): void => {
    void window.fungu.izin.jawab(kode, boleh).catch((err: unknown) => {
      setGalatKirim(err instanceof Error ? err.message : String(err))
    })
  }, [])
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
        {pemakaian !== null && (
          <div className="chat-ringkas">
            {pemakaian.biaya > 0 && (
              <span className="chat-chip" title="Biaya chat ini">
                {formatUsd(pemakaian.biaya)}
              </span>
            )}
            <span className="chat-chip">{formatToken(pemakaian.token)} token</span>
            {pemakaian.biaya > 0 && pemakaian.biayaTerakhir > 0 && (
              <span className="chat-chip" title="Biaya giliran terakhir">
                terakhir {formatUsd(pemakaian.biayaTerakhir)}
              </span>
            )}
            {pemakaian.biaya === 0 && (
              <span className="chat-chip" title="Provider ini tidak melaporkan harga">
                tanpa biaya
              </span>
            )}
          </div>
        )}
      </header>

      <div className="chat-aliran" ref={aliran}>
        {memuat ? (
          <div className="chat-kosong">Memuat percakapan…</div>
        ) : items.length === 0 && !jalan ? (
          <div className="chat-bot">
            Belum ada pesan di chat ini. Begitu agent mulai bekerja, isinya muncul di sini.
          </div>
        ) : (
          items.map((item) => <Gelembung key={item.id} item={item} onJawab={jawab} />)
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
          placeholder={
            providerSekarang
              ? `Tulis pesan ke ${providerSekarang.nama}… (Enter kirim, Shift+Enter baris baru)`
              : 'Belum ada sumber AI yang tersambung. Buka ⚙️ Sumber AI dulu.'
          }
          value={teks}
          rows={2}
          onChange={(e) => setTeks(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void kirim()
            }
          }}
        />
        {galatKirim && <p className="chat-galat chat-galat-kirim">⚠️ {galatKirim}</p>}
        <div className="chat-tulis-bawah">
          <button
            type="button"
            className="chat-chip chat-folder"
            title={
              folder === null
                ? 'Chat ini belum punya folder kerja. Alat tulis/jalankan perintah butuh folder.'
                : `Folder kerja: ${folder} (klik untuk ganti)`
            }
            onClick={() => void pilihFolder()}
          >
            📁 {folder === null ? 'Atur folder' : namaFolder(folder)}
          </button>
          <label className="chat-chip chat-sumber" title="Sumber AI untuk chat ini">
            🤖
            <select
              value={sumber.provider_id ?? ''}
              onChange={(e) => {
                const id = Number(e.target.value)
                const p = daftarProvider.find((x) => x.id === id)
                setSumber({
                  provider_id: p?.id ?? null,
                  model: rapikanModel(p, null),
                  effort: null
                })
              }}
            >
              {daftarProvider.length === 0 && <option value="">Belum ada sumber AI</option>}
              {daftarProvider.map((p) => (
                <option key={p.id} value={p.id} disabled={p.aktif !== 1}>
                  {p.nama}
                  {p.aktif !== 1 ? ' (diputuskan)' : ''}
                </option>
              ))}
            </select>
          </label>
          {modelPilihan.length > 0 && (
            <label className="chat-chip chat-sumber" title="Model untuk chat ini">
              <select
                value={sumber.model ?? ''}
                onChange={(e) =>
                  setSumber((s) => {
                    const model = e.target.value === '' ? null : e.target.value
                    return {
                      ...s,
                      model,
                      effort: rapikanEffort(providerSekarang, model, s.effort)
                    }
                  })
                }
              >
                {modelPilihan.map((m) => (
                  <option key={m.nilai} value={m.nilai}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {effortPilihan.length > 0 && (
            <label className="chat-chip chat-sumber" title="Effort: seberapa dalam agent berpikir">
              🧠
              <select
                value={sumber.effort ?? ''}
                onChange={(e) =>
                  setSumber((s) => ({
                    ...s,
                    effort: e.target.value === '' ? null : e.target.value
                  }))
                }
              >
                <option value="">Effort bawaan</option>
                {effortPilihan.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          )}
          {jalan ? (
            <button type="button" className="chat-kirim chat-stop" onClick={() => void hentikan()}>
              Hentikan
            </button>
          ) : (
            <button
              type="button"
              className="chat-kirim"
              disabled={!bolehKirim(teks, jalan) || mengirim}
              onClick={() => void kirim()}
            >
              Kirim
            </button>
          )}
        </div>
      </footer>
    </div>
  )
}
