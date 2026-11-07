import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { JSX, PointerEvent } from 'react'
import type {
  EventChat,
  ModelClaude,
  Node,
  PemakaianNode,
  ProviderTampil,
  Sesi
} from '@shared/tipe'
import { namaMasihBawaan } from '@shared/konstanta'
import { formatToken, formatUsd } from '../kanvas/pemakaian'
import { useJudulMasuk } from '../kanvas/judul-masuk'
import { Gelembung } from './Gelembung'
import type { InfoBerkasChat } from './berkas-chat'
import { PilihChip } from './PilihChip'
import { bacaModeIzin, DAFTAR_MODE_IZIN, MODE_IZIN, type ModeIzin } from './mode-izin'
import { ChipIdChat } from './ChipIdChat'
import {
  aksiEnter,
  bisaSisip,
  buangAntre,
  effortBawaan,
  labelEffort,
  labelModel,
  namaFolder,
  pilihanEffort,
  pilihanModel,
  providerTersambung,
  rapikanEffort,
  saatnyaKirimAntre,
  sumberAwal,
  sumberUntukProvider,
  tambahAntre,
  ubahAntre,
  type Sumber
} from './komposer'
import { susunPesan, tambahDelta, uraiDelta, type ItemChat } from './pesan'
import { KUNCI_LEBAR_PANEL, batasiLebar, lebarSaatSeret, lebarTersimpan } from './lebar-panel'
import './chat.css'

interface Props {
  node: Node
  /** Jalur grup di atas chat ini, mis. "🧠 Second Brain › 🏢 Kerjaan Kantor". */
  jalur: string
  /** Folder kerja efektif chat (milik sendiri atau warisan grup); batas tautan berkas (T-082). */
  folderKerja: string | null
  /** Biaya dan token chat ini (T-051); null bila belum ada pemakaian. */
  pemakaian: PemakaianNode | null
  onTutup: () => void
  /** Chat baru dari kanvas: kursor langsung di kotak pesan, tanpa ditanya nama dulu (T-098). */
  fokusAwal?: boolean
  /** Klik 2× nama di kepala panel: ganti nama lewat isian di kartu kanvas. */
  onGantiNama?: () => void
}

const LABEL_STATUS: Record<Sesi['status'], string> = {
  jalan: 'Lagi jalan',
  butuh_kamu: 'Butuh kamu',
  nunggu: 'Nunggu',
  beres: 'Beres',
  kendala: 'Ada kendala'
}

/** Lebar panel tersimpan (T-074); penyimpanan diblokir/rusak dianggap belum pernah diatur. */
function bacaLebarTersimpan(): string | null {
  try {
    return window.localStorage.getItem(KUNCI_LEBAR_PANEL)
  } catch {
    return null
  }
}

/** Panel chat satu node: riwayat pesan, cara mikir, kartu tool, diff, dan teks bertahap. */
export function PanelChat({
  node,
  jalur,
  folderKerja,
  pemakaian,
  onTutup,
  fokusAwal = false,
  onGantiNama
}: Props): JSX.Element {
  const namaBawaan = namaMasihBawaan(node.nama)
  const judulMasuk = useJudulMasuk(node.nama)
  const [events, setEvents] = useState<EventChat[]>([])
  const [delta, setDelta] = useState<ItemChat[]>([])
  const [sesi, setSesi] = useState<Sesi | null>(null)
  const [memuat, setMemuat] = useState(true)
  /** Agent sedang bekerja (indikator "sedang mengerjakan…"). */
  const [jalan, setJalan] = useState(false)
  const [daftarProvider, setDaftarProvider] = useState<ProviderTampil[]>([])
  /** Model Claude dari CLI (sama dengan `/model`); null = belum ada, pakai daftar cadangan. */
  const [modelClaude, setModelClaude] = useState<ModelClaude[] | null>(null)
  const [sumber, setSumber] = useState<Sumber>({ provider_id: null, model: null, effort: null })
  const [teks, setTeks] = useState('')
  const [galatKirim, setGalatKirim] = useState<string | null>(null)
  const [mengirim, setMengirim] = useState(false)
  const [folder, setFolder] = useState<string | null>(node.folder_kerja)
  /** Folder yang ditampilkan: milik chat sendiri, kalau tidak ada ikut warisan grup. */
  const folderTampil = folder ?? folderKerja
  /** Pesan yang mengantre, dikirim otomatis setelah giliran selesai (T-086). */
  const [antre, setAntre] = useState<string[]>([])
  /** Antrean ditahan setelah Hentikan atau galat: tidak terkirim sendiri, user yang memutuskan. */
  const [ditahan, setDitahan] = useState(false)
  const [ubahIdx, setUbahIdx] = useState<number | null>(null)
  const [ubahTeks, setUbahTeks] = useState('')
  const aliran = useRef<HTMLDivElement | null>(null)

  /** Lebar panel (T-074): ditarik di tepi kiri panel, diingat antar sesi. */
  const [lebar, setLebar] = useState(() => lebarTersimpan(bacaLebarTersimpan(), window.innerWidth))
  const [menyeretLebar, setMenyeretLebar] = useState(false)
  const seretLebar = useRef<{ x: number; awal: number } | null>(null)
  const akar = useRef<HTMLDivElement | null>(null)

  // Lebar dipasang ke panel samping (induk `.kan-panel`) supaya animasi buka/tutup tetap miliknya.
  useEffect(() => {
    akar.current
      ?.closest<HTMLElement>('.kan-panel')
      ?.style.setProperty('--lebar-panel', `${lebar}px`)
    try {
      window.localStorage.setItem(KUNCI_LEBAR_PANEL, String(lebar))
    } catch {
      // Penyimpanan penuh/diblokir: lebar tetap jalan untuk sesi ini, cuma tidak diingat.
    }
  }, [lebar])

  // Jendela mengecil: lebar panel dijaga tetap masuk akal.
  useEffect(() => {
    const ubah = (): void => setLebar((l) => batasiLebar(l, window.innerWidth))
    window.addEventListener('resize', ubah)
    return () => window.removeEventListener('resize', ubah)
  }, [])

  /** Tarik tepi kiri panel: makin ke kiri, panel makin lebar. Cukup kursor, tanpa indikator. */
  const mulaiSeretLebar = (e: PointerEvent<HTMLDivElement>): void => {
    seretLebar.current = { x: e.clientX, awal: lebar }
    setMenyeretLebar(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const gerakSeretLebar = (e: PointerEvent<HTMLDivElement>): void => {
    const s = seretLebar.current
    if (!s) return
    setLebar(lebarSaatSeret(s.awal, e.clientX - s.x, window.innerWidth))
  }
  const lepasSeretLebar = (e: PointerEvent<HTMLDivElement>): void => {
    if (!seretLebar.current) return
    seretLebar.current = null
    setMenyeretLebar(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  const items = useMemo(() => {
    const dasar = susunPesan(events)
    return delta.length > 0 ? [...dasar, ...delta] : dasar
  }, [events, delta])

  /** Chat + folder kerja efektif: batas tautan berkas di jawaban agent (T-082). */
  const berkasChat = useMemo<InfoBerkasChat>(
    () => ({ nodeId: node.id, folderKerja }),
    [node.id, folderKerja]
  )

  // Riwayat dimuat sekali per chat; sesi ikut diambil untuk label status.
  useEffect(() => {
    let hidup = true
    setEvents([])
    setDelta([])
    setJalan(false)
    setMemuat(true)
    setFolder(node.folder_kerja)
    setTeks('')
    setAntre([])
    setDitahan(false)
    setUbahIdx(null)
    setGalatKirim(null)
    void (async () => {
      try {
        const [riwayat, dataSesi, providers, induk] = await Promise.all([
          window.fungu.event.daftar({ node_id: node.id }),
          window.fungu.sesi.ambil(node.id),
          window.fungu.provider.daftar(),
          window.fungu.node.sumberTerakhir(node.id)
        ])
        if (!hidup) return
        setEvents(riwayat)
        setSesi(dataSesi)
        setJalan(dataSesi?.status === 'jalan')
        setDaftarProvider(providers)
        setSumber(sumberAwal(providers, dataSesi, induk))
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

  // Daftar model Claude diminta sekali (main yang menyimpan cache); tidak menahan pemuatan chat.
  useEffect(() => {
    let hidup = true
    window.fungu.provider
      .modelClaude()
      .then((hasil) => {
        if (hidup) setModelClaude(hasil)
      })
      .catch(() => undefined)
    return () => {
      hidup = false
    }
  }, [])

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
      if (baru.jenis === 'error') setDitahan(true)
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
  const providerPilihan = providerTersambung(daftarProvider)
  const modelPilihan = pilihanModel(providerSekarang, sumber.model, modelClaude)
  const effortPilihan = pilihanEffort(providerSekarang, sumber.model, modelClaude)
  const labelModelSekarang =
    modelPilihan.find((m) => m.nilai === sumber.model)?.label ??
    (sumber.model === null ? 'Pilih model' : labelModel(sumber.model))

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

  /**
   * Kirim satu pesan ke agent: balon user langsung tampil, sisanya datang lewat `event:baru`.
   * Saat agent sedang jalan, pesan ini menyisip ke giliran berjalan (provider Claude).
   * Mengembalikan false bila gagal (galat sudah ditampilkan).
   */
  const kirimTeks = useCallback(
    async (isi: string): Promise<boolean> => {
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
        return true
      } catch (err) {
        setGalatKirim(
          (err instanceof Error ? err.message : String(err))
            .replace(/^Error invoking remote method '[^']+':\s*/i, '')
            .replace(/^Error:\s*/i, '')
        )
        setJalan(false)
        setEvents((lama) => lama.filter((x) => x.id > 0))
        return false
      } finally {
        setMengirim(false)
      }
    },
    [sumber, node.id]
  )

  const sisipBisa = bisaSisip(providerSekarang)

  /** Enter / tombol kirim: kirim biasa saat diam, mengantre saat agent jalan. */
  const kirimAtauAntre = useCallback(async (): Promise<void> => {
    const isi = teks.trim()
    if (isi === '' || mengirim) return
    setTeks('')
    if (jalan) {
      setAntre((a) => tambahAntre(a, isi))
      return
    }
    setDitahan(false)
    if (!(await kirimTeks(isi))) setTeks(isi)
  }, [teks, jalan, mengirim, kirimTeks])

  /** Ctrl+Enter: sisipkan ke giliran yang sedang jalan. */
  const sisipkan = useCallback(
    async (isi: string, dariAntre: number | null): Promise<void> => {
      if (isi.trim() === '' || mengirim || !jalan || !sisipBisa) return
      if (dariAntre === null) setTeks('')
      else setAntre((a) => buangAntre(a, dariAntre))
      if (!(await kirimTeks(isi.trim()))) {
        if (dariAntre === null) setTeks(isi)
        else setAntre((a) => [isi, ...a])
      }
    },
    [mengirim, jalan, sisipBisa, kirimTeks]
  )

  // Agent selesai satu giliran: pesan antre berikutnya terkirim otomatis.
  useEffect(() => {
    if (!saatnyaKirimAntre({ jalan, mengirim, ditahan, jumlah: antre.length })) return
    const [depan, ...sisa] = antre
    setAntre(sisa)
    void kirimTeks(depan).then((ok) => {
      if (!ok) {
        setAntre((a) => [depan, ...a])
        setDitahan(true)
      }
    })
  }, [jalan, mengirim, ditahan, antre, kirimTeks])

  /** Hentikan agent yang sedang bekerja; antrean ditahan, tidak terkirim sendiri. */
  const hentikan = useCallback(async (): Promise<void> => {
    setDitahan(true)
    try {
      await window.fungu.sesi.hentikan(node.id)
    } catch (err) {
      setGalatKirim(err instanceof Error ? err.message : String(err))
    }
  }, [node.id])

  const modeIzin: ModeIzin = bacaModeIzin(sesi?.mode_izin)
  /** Ganti mode izin chat ini; proses yang sedang jalan ikut diganti oleh main (T-102). */
  const gantiModeIzin = useCallback(
    async (mode: ModeIzin): Promise<void> => {
      try {
        setSesi(await window.fungu.sesi.ubah(node.id, { mode_izin: mode }))
      } catch (err) {
        setGalatKirim(err instanceof Error ? err.message : String(err))
      }
    },
    [node.id]
  )

  /** Jawab permintaan izin dari agent (T-033). */
  const jawab = useCallback((kode: string, boleh: boolean, terus?: boolean): void => {
    void window.fungu.izin.jawab(kode, boleh, terus).catch((err: unknown) => {
      setGalatKirim(err instanceof Error ? err.message : String(err))
    })
  }, [])
  return (
    <div className={`chat-panel${menyeretLebar ? ' seret' : ''}`} ref={akar}>
      <div
        className="chat-pegangan"
        role="separator"
        aria-orientation="vertical"
        aria-label="Atur lebar panel chat"
        title="Tarik untuk mengubah lebar panel"
        onPointerDown={mulaiSeretLebar}
        onPointerMove={gerakSeretLebar}
        onPointerUp={lepasSeretLebar}
        onPointerCancel={lepasSeretLebar}
      />
      <header className="chat-kepala">
        <div className="chat-kepala-atas">
          <span>💬</span>
          <b
            key={judulMasuk ? `j-${node.nama}` : undefined}
            className={`${namaBawaan ? 'bawaan' : ''}${judulMasuk ? ' judul-masuk' : ''}`}
            title={
              namaBawaan
                ? 'Judul dibuat Claude setelah jawaban pertama. Klik 2× untuk ganti nama'
                : 'Klik 2× untuk ganti nama'
            }
            onDoubleClick={onGantiNama}
          >
            {node.nama}
          </b>
          {sesi && (
            <span className={`chat-pil chat-pil-${sesi.status}`}>{LABEL_STATUS[sesi.status]}</span>
          )}
          <button type="button" className="chat-tutup" onClick={onTutup} title="Tutup panel">
            ✕
          </button>
        </div>
        {jalur !== '' && <div className="chat-jalur">{jalur}</div>}
        <ChipIdChat id={node.id} />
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
          items.map((item) => (
            <Gelembung key={item.id} item={item} onJawab={jawab} berkas={berkasChat} />
          ))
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
        {antre.length > 0 && (
          <section className="chat-antrean" aria-label="Pesan yang mengantre">
            <div className="chat-antrean-judul">
              <span>
                ⏳ Antre ({antre.length}){ditahan ? ' · ditahan' : ''}
              </span>
              {ditahan && !jalan && (
                <button type="button" onClick={() => setDitahan(false)}>
                  Kirim sekarang
                </button>
              )}
              <button type="button" onClick={() => setAntre([])}>
                Kosongkan
              </button>
            </div>
            {antre.map((t, i) =>
              ubahIdx === i ? (
                <div className="chat-antri ubah" key={`u${i}`}>
                  <span className="chat-antri-no">{i + 1}</span>
                  <textarea
                    rows={2}
                    value={ubahTeks}
                    autoFocus
                    onChange={(e) => setUbahTeks(e.target.value)}
                  />
                  <div className="chat-antri-ubah-aksi">
                    <button type="button" onClick={() => setUbahIdx(null)}>
                      Batal
                    </button>
                    <button
                      type="button"
                      className="simpan"
                      onClick={() => {
                        setAntre((a) => ubahAntre(a, i, ubahTeks))
                        setUbahIdx(null)
                      }}
                    >
                      Simpan
                    </button>
                  </div>
                </div>
              ) : (
                <div className="chat-antri" key={`${i}-${t}`}>
                  <span className="chat-antri-no">{i + 1}</span>
                  <span className="chat-antri-isi">{t}</span>
                  <span className="chat-antri-aksi">
                    <button
                      type="button"
                      className="chat-ib sisip"
                      disabled={!jalan || !sisipBisa}
                      title={
                        sisipBisa
                          ? 'Sisipkan sekarang ke giliran yang berjalan'
                          : 'Sumber AI ini belum bisa menyisipkan pesan di tengah giliran'
                      }
                      onClick={() => void sisipkan(t, i)}
                    >
                      ⤵
                    </button>
                    <button
                      type="button"
                      className="chat-ib"
                      title="Ubah"
                      onClick={() => {
                        setUbahIdx(i)
                        setUbahTeks(t)
                      }}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      className="chat-ib batal"
                      title="Batalkan"
                      onClick={() => setAntre((a) => buangAntre(a, i))}
                    >
                      ✕
                    </button>
                  </span>
                </div>
              )
            )}
          </section>
        )}
        <div className="chat-bungkus">
          <textarea
            className="chat-kotak"
            placeholder="Tulis pesan ..."
            autoFocus={fokusAwal}
            value={teks}
            rows={2}
            onChange={(e) => setTeks(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
              const aksi = aksiEnter(
                { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey },
                jalan,
                sisipBisa
              )
              if (aksi === 'baris') return
              e.preventDefault()
              if (aksi === 'sisip') void sisipkan(teks, null)
              else void kirimAtauAntre()
            }}
          />
          <div className="chat-tulis-bawah">
            <div className="chat-tulis-chip">
              <button
                type="button"
                className="chat-chip chat-folder"
                title={
                  folderTampil === null
                    ? 'Chat ini belum punya folder kerja. Alat tulis/jalankan perintah butuh folder.'
                    : `Folder kerja${folder === null ? ' (dari grup)' : ''}: ${folderTampil} (klik untuk ganti)`
                }
                onClick={() => void pilihFolder()}
              >
                📁 {folderTampil === null ? 'Atur folder' : namaFolder(folderTampil)}
              </button>
              <PilihChip
                ikon="🤖"
                judul="Sumber AI untuk chat ini"
                label={providerSekarang?.nama ?? 'Belum ada sumber AI'}
                nilai={sumber.provider_id === null ? '' : String(sumber.provider_id)}
                opsi={providerPilihan.map((p) => ({ nilai: String(p.id), label: p.nama }))}
                onPilih={(nilai) => {
                  const p = daftarProvider.find((x) => x.id === Number(nilai))
                  setSumber(sumberUntukProvider(p))
                }}
              />
              {modelPilihan.length > 0 && (
                <PilihChip
                  judul="Model untuk chat ini"
                  label={labelModelSekarang}
                  nilai={sumber.model ?? ''}
                  opsi={modelPilihan}
                  onPilih={(model) =>
                    setSumber((s) => ({
                      ...s,
                      model,
                      effort:
                        rapikanEffort(providerSekarang, model, s.effort, modelClaude) ??
                        effortBawaan(providerSekarang, model, modelClaude)
                    }))
                  }
                />
              )}
              {(providerSekarang?.jenis === 'cli_claude' ||
                providerSekarang?.jenis === 'cli_claude_custom') && (
                <PilihChip
                  ikon={MODE_IZIN[modeIzin].ikon}
                  judul="Mode izin: kapan agent perlu bertanya sebelum mengubah berkas atau menjalankan perintah"
                  label={MODE_IZIN[modeIzin].nama}
                  nilai={modeIzin}
                  opsi={DAFTAR_MODE_IZIN.map((m) => ({ nilai: m, label: MODE_IZIN[m].nama }))}
                  onPilih={(m) => void gantiModeIzin(m as ModeIzin)}
                />
              )}
              {effortPilihan.length > 0 && (
                <PilihChip
                  ikon="🧠"
                  judul="Effort: seberapa dalam agent berpikir"
                  label={sumber.effort === null ? 'Pilih effort' : labelEffort(sumber.effort)}
                  nilai={sumber.effort ?? ''}
                  opsi={effortPilihan.map((l) => ({ nilai: l, label: labelEffort(l) }))}
                  onPilih={(effort) => setSumber((s) => ({ ...s, effort }))}
                />
              )}
            </div>
            <div className="chat-tombol">
              {jalan && sisipBisa && teks.trim() !== '' && (
                <button
                  type="button"
                  className="chat-sisipkan"
                  title="Masuk ke giliran yang sedang jalan (Ctrl+Enter)"
                  onClick={() => void sisipkan(teks, null)}
                >
                  ⤵ Sisipkan
                </button>
              )}
              {jalan && (
                <button
                  type="button"
                  className="chat-bulat chat-stop"
                  aria-label="Hentikan"
                  title="Hentikan agent"
                  onClick={() => void hentikan()}
                >
                  ■
                </button>
              )}
              <button
                type="button"
                className="chat-bulat"
                aria-label={jalan ? 'Antre' : 'Kirim'}
                title={jalan ? 'Antre, terkirim setelah giliran selesai (Enter)' : 'Kirim (Enter)'}
                disabled={teks.trim() === '' || mengirim}
                onClick={() => void kirimAtauAntre()}
              >
                ↑
              </button>
            </div>
          </div>
        </div>
        {galatKirim && <p className="chat-galat chat-galat-kirim">⚠️ {galatKirim}</p>}
        <p className="chat-hint">
          {!jalan ? (
            <>
              <span>
                <kbd>Enter</kbd> kirim
              </span>
              <span>
                <kbd>Shift</kbd>+<kbd>Enter</kbd> baris baru
              </span>
            </>
          ) : (
            <>
              <span>
                <kbd>Enter</kbd> antre, terkirim setelah giliran selesai
              </span>
              {sisipBisa ? (
                <span>
                  <kbd>Ctrl</kbd>+<kbd>Enter</kbd> sisipkan ke giliran ini
                </span>
              ) : (
                <span className="peringatan">
                  Sumber ini belum bisa menyisipkan pesan di tengah giliran.
                </span>
              )}
            </>
          )}
        </p>
      </footer>
    </div>
  )
}
