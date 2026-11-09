import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { JSX, KeyboardEvent as KunciReact, PointerEvent } from 'react'
import type {
  EventChat,
  ModelClaude,
  Node,
  PemakaianNode,
  ProviderTampil,
  Sesi
} from '@shared/tipe'
import { namaMasihBawaan } from '@shared/konstanta'
import { formatToken } from '../kanvas/pemakaian'
import { useJudulMasuk } from '../kanvas/judul-masuk'
import { Gelembung } from './Gelembung'
import type { InfoBerkasChat } from './berkas-chat'
import { PilihChip } from './PilihChip'
import { bacaModeIzin, daftarModeIzin, MODE_IZIN, type ModeIzin } from './mode-izin'
import { ChipIdChat } from './ChipIdChat'
import {
  bacaBerkasJadiLampiran,
  berkasDariPapanKlip,
  daftarPratinjau,
  gambarPratinjauLampiran,
  keLampiranUi,
  labelUkuran,
  lampiranMasuk,
  metaLampiran,
  tolakLampiran,
  type LampiranUi
} from './lampiran-ui'
import { PratinjauGambar } from './Markdown'
import type { GambarJawaban } from './galeri-gambar'
import {
  aksiEnter,
  alasanGalat,
  bacaDraf,
  bacaRiwayat,
  bacaTindakLanjut,
  bisaSisip,
  bolehAmbilRiwayat,
  buangAntre,
  cuplikGagal,
  drafTerlama,
  drafUntukDisimpan,
  effortBawaan,
  geserAntre,
  indeksJatuh,
  judulHapusAntre,
  kunciDraf,
  kunciRiwayat,
  kunciTindakLanjut,
  labelAntre,
  labelEffort,
  labelModel,
  labelWaktu,
  modeTindakLanjut,
  pilihanEffort,
  pilihanModel,
  pindahAntre,
  PREFIKS_DRAF,
  pindahRiwayat,
  providerTersambung,
  rapikanEffort,
  saranPrompt,
  sasaranEsc,
  saatnyaKirimAntre,
  sumberAwal,
  sumberUntukProvider,
  tambahAntre,
  tambahRiwayat,
  TINDAK_LANJUT_BAWAAN,
  ubahAntre,
  type EntriRiwayat,
  type ModeTindakLanjut,
  type PesanAntre,
  type Sumber
} from './komposer'
import { pesanBelumTerjawab, susunPesan, tambahDelta, uraiDelta, type ItemChat } from './pesan'
import { KUNCI_LEBAR_PANEL, batasiLebar, lebarSaatSeret, lebarTersimpan } from './lebar-panel'
import { diDasar } from './gulir'
import { MenuPemicu } from './MenuPemicu'
import { RiwayatPrompt } from './RiwayatPrompt'
import { DialogAntre } from './DialogAntre'
import { salinTeks } from './salin'
import { usePemicu } from './usePemicu'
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

/** Hasil satu percobaan kirim: berhasil, atau gagal dengan alasan siap tampil (A18). */
type HasilKirim = { ok: true } | { ok: false; alasan: string }

/** Lebar panel tersimpan (T-074); penyimpanan diblokir/rusak dianggap belum pernah diatur. */
function bacaLebarTersimpan(): string | null {
  try {
    return window.localStorage.getItem(KUNCI_LEBAR_PANEL)
  } catch {
    return null
  }
}

/**
 * Lapisan yang sedang terbuka di layar: dialog, pratinjau, menu, atau daftar pilihan.
 * Dipakai Esc (tutup lapisan dulu, A04) dan fokus otomatis (jangan mencuri fokus, A03).
 * Popover kanvas yang tertutup tetap ada di DOM (opacity 0 + `inert`), jadi yang begitu dilewati.
 */
const SELECTOR_LAPISAN =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], .chat-pemicu'

function adaLapisanTerbuka(): boolean {
  for (const el of document.querySelectorAll(SELECTOR_LAPISAN)) {
    if (!(el instanceof HTMLElement)) continue
    if (el.closest('[inert]') !== null) continue
    if (el.getAttribute('aria-hidden') === 'true') continue
    if (el.getClientRects().length === 0) continue
    return true
  }
  return false
}

/** Bacaan `localStorage` untuk draf dan riwayat prompt (A01/A02); gagal = dianggap kosong. */
function bacaSimpanan(kunci: string): string | null {
  try {
    return window.localStorage.getItem(kunci)
  } catch {
    return null
  }
}

/** Hapus satu catatan draf/riwayat; penyimpanan yang diblokir bukan masalah. */
function buangSimpanan(kunci: string): void {
  try {
    window.localStorage.removeItem(kunci)
  } catch {
    // diblokir: tidak ada yang bisa dilakukan.
  }
}

/** Draf milik chat lain (kecuali `kecuali`), untuk dibuang saat penyimpanan penuh. */
function drafLain(kecuali: string, sekarang: number): { kunci: string; waktu: number }[] {
  const hasil: { kunci: string; waktu: number }[] = []
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const kunci = window.localStorage.key(i)
      if (kunci === null || kunci === kecuali || !kunci.startsWith(PREFIKS_DRAF)) continue
      const draf = bacaDraf(bacaSimpanan(kunci), sekarang)
      // Draf rusak/kedaluwarsa diberi waktu 0 supaya dibuang paling awal.
      hasil.push({ kunci, waktu: draf?.waktu ?? 0 })
    }
  } catch {
    // Penyimpanan tidak terbaca: tidak ada yang bisa dibuang.
  }
  return hasil
}

/**
 * Tulis draf dengan aman: kalau penyimpanan penuh, buang draf terlama milik chat lain satu per
 * satu sampai muat. Gagal total tidak fatal — drafnya masih ada di kotak tulis.
 */
function simpanDrafAman(kunci: string, isi: string): void {
  try {
    window.localStorage.setItem(kunci, isi)
    return
  } catch {
    // Penuh: lanjut membuang draf lama.
  }
  for (const lama of drafTerlama(drafLain(kunci, Date.now()))) {
    try {
      window.localStorage.removeItem(lama)
      window.localStorage.setItem(kunci, isi)
      return
    } catch {
      // Masih penuh: buang yang berikutnya.
    }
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
  /** Pesan yang mengantre, dikirim otomatis setelah giliran selesai (T-086). */
  const [antre, setAntre] = useState<PesanAntre[]>([])
  /** Antrean ditahan setelah Hentikan atau galat: tidak terkirim sendiri, user yang memutuskan. */
  const [ditahan, setDitahan] = useState(false)
  const [ubahIdx, setUbahIdx] = useState<number | null>(null)
  const [ubahTeks, setUbahTeks] = useState('')
  const aliran = useRef<HTMLDivElement | null>(null)
  /** Gulir sedang menempel di dasar: balon baru ikut ke bawah. User yang menggeser ke atas mematikannya. */
  const tempelBawah = useRef(true)
  /** Lampiran yang menunggu ikut terkirim bersama pesan berikutnya (T-103). */
  const [lampiran, setLampiran] = useState<LampiranUi[]>([])
  /** Pratinjau gambar lampiran yang sedang dibuka (T-118). */
  const [pratinjauLampiran, setPratinjauLampiran] = useState<{
    daftar: GambarJawaban[]
    awal: number
  } | null>(null)
  /** Ada berkas yang sedang diseret di atas kotak tulis. */
  const [seretBerkas, setSeretBerkas] = useState(false)
  const inputBerkas = useRef<HTMLInputElement | null>(null)
  /** Mode izin warisan grup sebelum chat ini punya sesi sendiri (T-104). */
  const [modeWarisan, setModeWarisan] = useState<string | null>(null)
  /** Kapan draf chat ini terakhir tersimpan; null = tidak ada draf (A01). */
  const [waktuDraf, setWaktuDraf] = useState<number | null>(null)
  /** Riwayat prompt chat ini, terbaru di depan (A02). */
  const [riwayat, setRiwayat] = useState<EntriRiwayat[]>([])
  /** Salinan riwayat untuk `kirimTeks` yang tidak ikut dibuat ulang tiap render. */
  const riwayatRef = useRef<EntriRiwayat[]>([])
  const [riwayatBuka, setRiwayatBuka] = useState(false)
  /** Baris riwayat yang disorot; null = kotak tulis (draf). */
  const [riwayatPilih, setRiwayatPilih] = useState<number | null>(null)
  /** Pesan terakhir yang gagal terkirim; banner menahannya sampai berhasil atau dibuang (A18). */
  const [gagal, setGagal] = useState<{
    teks: string
    lampiran: LampiranUi[]
    alasan: string
  } | null>(null)
  /** Tombol Salin di banner sedang menunjukkan "Tersalin". */
  const [tersalinGagal, setTersalinGagal] = useState(false)
  /** Enter chat ini mengantre atau menyisip (A16); disimpan per chat di `localStorage`. */
  const [tindakLanjut, setTindakLanjut] = useState<ModeTindakLanjut>(TINDAK_LANJUT_BAWAAN)
  /**
   * Dialog "Hapus N pesan antrean?" (A15). `kosongkan` = tombol Kosongkan, `kirim` = user
   * mengirim pesan biasa padahal masih ada antrean.
   */
  const [dialogAntre, setDialogAntre] = useState<'kosongkan' | 'kirim' | null>(null)
  /** Item antre yang sedang diseret, indeks jatuhnya, dan posisi garis penanda (A14). */
  const [seretAntre, setSeretAntre] = useState<{
    dari: number
    ke: number
    y: number
  } | null>(null)
  /** Pegangan antre yang difokuskan lagi setelah dipindah dengan Alt+↑/↓ (A14). */
  const [fokusAntre, setFokusAntre] = useState<number | null>(null)
  const wadahAntre = useRef<HTMLElement | null>(null)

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

  /** Prompt yang berhasil terkirim masuk ke riwayat chat ini lalu disimpan (A02). */
  const simpanPrompt = useCallback(
    (isi: string): void => {
      const baru = tambahRiwayat(riwayatRef.current, isi, Date.now())
      riwayatRef.current = baru
      setRiwayat(baru)
      try {
        window.localStorage.setItem(kunciRiwayat(node.id), JSON.stringify(baru))
      } catch {
        // Penyimpanan penuh: riwayatnya tetap jalan untuk sesi ini.
      }
    },
    [node.id]
  )

  // Riwayat dimuat sekali per chat; sesi ikut diambil untuk label status.
  useEffect(() => {
    let hidup = true
    setEvents([])
    setDelta([])
    setJalan(false)
    setMemuat(true)
    // Chat lain dibuka lagi dari bawah: jangan tertahan di posisi gulir chat sebelumnya.
    tempelBawah.current = true
    // Draf yang belum terkirim dipulihkan; yang sudah lewat 30 hari dibuang saat dibaca (A01).
    const kunciDrafChat = kunciDraf(node.id)
    const draf = bacaDraf(bacaSimpanan(kunciDrafChat), Date.now())
    if (draf === null && bacaSimpanan(kunciDrafChat) !== null) buangSimpanan(kunciDrafChat)
    setTeks(draf?.teks ?? '')
    setWaktuDraf(draf?.waktu ?? null)
    // Riwayat prompt ikut chat, bukan lintas chat (A02).
    const riwayatChat = bacaRiwayat(bacaSimpanan(kunciRiwayat(node.id)))
    riwayatRef.current = riwayatChat
    setRiwayat(riwayatChat)
    setRiwayatBuka(false)
    setRiwayatPilih(null)
    setAntre([])
    setDitahan(false)
    setUbahIdx(null)
    setGalatKirim(null)
    setGagal(null)
    setTersalinGagal(false)
    setDialogAntre(null)
    setSeretAntre(null)
    setFokusAntre(null)
    setLampiran([])
    setSeretBerkas(false)
    // Mode Enter milik chat ini dipulihkan; chat baru mulai dari antre (A16).
    setTindakLanjut(bacaTindakLanjut(bacaSimpanan(kunciTindakLanjut(node.id))))
    void (async () => {
      try {
        const [riwayatEvent, dataSesi, providers, induk, modeGrup] = await Promise.all([
          window.fungu.event.daftar({ node_id: node.id }),
          window.fungu.sesi.ambil(node.id),
          window.fungu.provider.daftar(),
          window.fungu.node.sumberTerakhir(node.id),
          window.fungu.node.modeIzin(node.id)
        ])
        if (!hidup) return
        setEvents(riwayatEvent)
        setSesi(dataSesi)
        setJalan(dataSesi?.status === 'jalan')
        setDaftarProvider(providers)
        setSumber(sumberAwal(providers, dataSesi, induk))
        setModeWarisan(modeGrup)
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

  // Draf disimpan ber-debounce saat mengetik; kotak yang dikosongkan menghapus catatannya (A01).
  useEffect(() => {
    const kunci = kunciDraf(node.id)
    const tunda = window.setTimeout(() => {
      const sekarang = Date.now()
      const lama = bacaDraf(bacaSimpanan(kunci), sekarang)
      const isi = drafUntukDisimpan(teks, sekarang)
      if (isi === null) {
        if (lama !== null) buangSimpanan(kunci)
        setWaktuDraf(null)
        return
      }
      // Isinya sama dengan yang sudah tersimpan: waktunya dibiarkan apa adanya.
      if (lama?.teks === teks) return
      simpanDrafAman(kunci, isi)
      setWaktuDraf(sekarang)
    }, 400)
    return () => window.clearTimeout(tunda)
  }, [teks, node.id])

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

  // Balon baru menempel ke bawah hanya kalau user belum menggeser ke atas (T-114).
  useEffect(() => {
    if (!tempelBawah.current) return
    const el = aliran.current
    if (el) el.scrollTop = el.scrollHeight
  }, [items, jalan, memuat])

  // User menggulir sendiri: tempel lagi ke bawah begitu dia kembali ke dasar.
  const saatGulir = useCallback((): void => {
    const el = aliran.current
    if (el) tempelBawah.current = diDasar(el.scrollTop, el.scrollHeight, el.clientHeight)
  }, [])

  const providerSekarang = daftarProvider.find((p) => p.id === sumber.provider_id)
  const providerPilihan = providerTersambung(daftarProvider)
  const modelPilihan = pilihanModel(providerSekarang, sumber.model, modelClaude)
  const effortPilihan = pilihanEffort(providerSekarang, sumber.model, modelClaude)
  const labelModelSekarang =
    modelPilihan.find((m) => m.nilai === sumber.model)?.label ??
    (sumber.model === null ? 'Pilih model' : labelModel(sumber.model))

  /**
   * Kirim satu pesan ke agent: balon user langsung tampil, sisanya datang lewat `event:baru`.
   * Saat agent sedang jalan, pesan ini menyisip ke giliran berjalan (provider Claude).
   * Gagal = `{ ok: false, alasan }`; pemanggil yang memutuskan mau menaruhnya di mana (banner A18).
   */
  const kirimTeks = useCallback(
    async (isi: string, lampiranKirim: readonly LampiranUi[] = []): Promise<HasilKirim> => {
      setGalatKirim(null)
      setMengirim(true)
      // User baru mengirim: dia pasti ingin melihat jawabannya, jadi tempel lagi ke bawah.
      tempelBawah.current = true
      const meta = metaLampiran(lampiranKirim)
      // Tampilkan dulu: event dari main bisa datang sebelum IPC selesai.
      setEvents((lama) => [
        ...lama,
        {
          id: -Date.now(),
          node_id: node.id,
          jenis: 'pesan_user',
          isi: JSON.stringify({
            type: 'user',
            message: { role: 'user', content: isi },
            ...(meta.length > 0 ? { lampiran: meta } : {})
          }),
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
          effort: sumber.effort,
          ...(lampiranKirim.length > 0 ? { lampiran: lampiranMasuk(lampiranKirim) } : {})
        })
        // Baru setelah main menerimanya: prompt masuk riwayat ↑ (A02).
        simpanPrompt(isi)
        return { ok: true }
      } catch (err) {
        setJalan(false)
        setEvents((lama) => lama.filter((x) => x.id > 0))
        return { ok: false, alasan: alasanGalat(err) }
      } finally {
        setMengirim(false)
      }
    },
    [sumber, node.id, simpanPrompt]
  )

  /** Ada isi yang layak dikirim: teks atau setidaknya satu lampiran. */
  const adaIsi = teks.trim() !== '' || lampiran.length > 0

  const sisipBisa = bisaSisip(providerSekarang)
  const kotakTulis = useRef<HTMLTextAreaElement | null>(null)
  const pemicu = usePemicu({
    nodeId: node.id,
    teks,
    setTeks,
    kotak: kotakTulis,
    // `/` (skill, plugin, perintah) hanya dikenal Claude CLI; `@` berkas jalan di semua provider (T-106).
    claude:
      providerSekarang === undefined ||
      providerSekarang.jenis === 'cli_claude' ||
      providerSekarang.jenis === 'cli_claude_custom'
  })
  /** Menu `/` atau `@` sedang terbuka: panah ↑ milik menu, bukan riwayat (A02). */
  const pemicuTerbuka = pemicu.keadaan !== null
  /** Penutup menu pemicu, dipakai Esc panel (A04). */
  const tutupPemicu = pemicu.tutup

  /** Mode Enter yang benar-benar berlaku: sisip hanya untuk provider yang bisa (A16). */
  const modeEnter = modeTindakLanjut(tindakLanjut, sisipBisa)

  /** Ganti mode Enter chat ini lalu simpan per chat, pola sama dengan draf (K-61). */
  const gantiTindakLanjut = useCallback(
    (mode: ModeTindakLanjut): void => {
      setTindakLanjut(mode)
      try {
        window.localStorage.setItem(kunciTindakLanjut(node.id), mode)
      } catch {
        // Penyimpanan penuh/diblokir: pilihannya tetap berlaku untuk sesi ini.
      }
    },
    [node.id]
  )

  /** Titik tengah dan tepi tiap item antre di layar, untuk menghitung tempat jatuh (A14). */
  const ukurAntre = useCallback((): {
    tengah: number[]
    atas: number[]
    bawah: number[]
    wadahAtas: number
  } | null => {
    const wadah = wadahAntre.current
    if (wadah === null) return null
    const kotak = Array.from(wadah.querySelectorAll<HTMLElement>('[data-antre]')).map((el) =>
      el.getBoundingClientRect()
    )
    if (kotak.length === 0) return null
    return {
      tengah: kotak.map((r) => r.top + r.height / 2),
      atas: kotak.map((r) => r.top),
      bawah: kotak.map((r) => r.bottom),
      wadahAtas: wadah.getBoundingClientRect().top
    }
  }, [])

  /**
   * Seret pegangan: item tidak dipindah selagi diseret, hanya garis penanda yang ikut pointer,
   * jadi tidak ada jeda animasi (K-09). Urutan berubah saat pointer dilepas.
   */
  const mulaiSeretAntre = (e: PointerEvent<HTMLButtonElement>, i: number): void => {
    if (e.button !== 0) return
    const ukuran = ukurAntre()
    if (ukuran === null) return
    // Jangan sampai seret ikut memilih teks di sekitar pegangan.
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setSeretAntre({ dari: i, ke: i, y: (ukuran.bawah[i] ?? 0) - ukuran.wadahAtas })
  }

  const gerakSeretAntre = (e: PointerEvent<HTMLButtonElement>): void => {
    const ukuran = ukurAntre()
    if (ukuran === null) return
    setSeretAntre((s) => {
      if (s === null) return s
      const ke = indeksJatuh(e.clientY, ukuran.tengah)
      const akhir = ukuran.bawah.length - 1
      const garis =
        ke <= 0
          ? (ukuran.atas[0] ?? 0)
          : ke > akhir
            ? (ukuran.bawah[akhir] ?? 0)
            : ((ukuran.bawah[ke - 1] ?? 0) + (ukuran.atas[ke] ?? 0)) / 2
      return { dari: s.dari, ke, y: garis - ukuran.wadahAtas }
    })
  }

  const lepasSeretAntre = (e: PointerEvent<HTMLButtonElement>, terapkan: boolean): void => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    const s = seretAntre
    setSeretAntre(null)
    if (!terapkan || s === null) return
    setAntre((a) => pindahAntre(a, s.dari, s.ke))
    setFokusAntre(Math.max(0, Math.min(s.ke > s.dari ? s.ke - 1 : s.ke, antre.length - 1)))
  }

  /** Alt+↑/↓ pada pegangan: jalur papan ketik untuk mengubah urutan (A14). */
  const geserAntreKunci = (e: KunciReact<HTMLButtonElement>, i: number): void => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    const hasil = geserAntre(antre, i, e.key === 'ArrowUp' ? -1 : 1)
    setAntre(hasil.daftar)
    setFokusAntre(hasil.indeks)
  }

  // Setelah dipindah dengan papan ketik, fokus kembali ke pegangan item yang sama.
  useEffect(() => {
    if (fokusAntre === null) return
    const pegangan = wadahAntre.current?.querySelectorAll<HTMLElement>('.chat-pegangan-antre')
    pegangan?.[fokusAntre]?.focus()
    setFokusAntre(null)
  }, [fokusAntre, antre])

  /** Kirim ulang isi yang gagal; berhasil = banner hilang (A18). */
  const kirimUlangGagal = useCallback(async (): Promise<void> => {
    if (gagal === null || mengirim) return
    const g = gagal
    const hasil = await kirimTeks(g.teks, g.lampiran)
    if (hasil.ok) {
      setGagal(null)
      setTersalinGagal(false)
      return
    }
    setGagal({ ...g, alasan: hasil.alasan })
  }, [gagal, mengirim, kirimTeks])

  /** Salin isi pesan yang gagal, untuk ditempel sendiri kalau mau diubah dulu. */
  const salinGagal = useCallback((): void => {
    if (gagal === null) return
    void salinTeks(gagal.teks).then((ok) => {
      if (!ok) return
      setTersalinGagal(true)
      window.setTimeout(() => setTersalinGagal(false), 1400)
    })
  }, [gagal])

  // Chat dibuka: kursor langsung siap di kotak tulis, di akhir draf yang dipulihkan (A03).
  useEffect(() => {
    if (memuat) return
    const bingkai = window.requestAnimationFrame(() => {
      const kotak = kotakTulis.current
      if (kotak === null) return
      // Jendela tidak aktif atau ada dialog/pratinjau terbuka: jangan mencuri fokus.
      if (!document.hasFocus() || document.visibilityState !== 'visible') return
      if (adaLapisanTerbuka()) return
      // User baru memilih teks di balon: pilihannya dibiarkan.
      const pilihan = window.getSelection()
      if (pilihan !== null && pilihan.toString() !== '') return
      // User sedang mengetik di isian lain: jangan direbut.
      const aktif = document.activeElement as HTMLElement | null
      if (
        aktif !== null &&
        aktif !== document.body &&
        aktif !== kotak &&
        aktif.closest('input, textarea, select, [contenteditable]') !== null
      ) {
        return
      }
      if (document.activeElement !== kotak) kotak.focus({ preventScroll: true })
      kotak.setSelectionRange(kotak.value.length, kotak.value.length)
    })
    return () => window.cancelAnimationFrame(bingkai)
  }, [node.id, memuat])

  /** Isi kotak tulis lalu fokuskan, kursor di ujung teks (A02, A08). */
  const isikanKotak = useCallback((isi: string): void => {
    setTeks(isi)
    setRiwayatBuka(false)
    setRiwayatPilih(null)
    requestAnimationFrame(() => {
      const kotak = kotakTulis.current
      if (kotak === null) return
      kotak.focus()
      kotak.setSelectionRange(isi.length, isi.length)
    })
  }, [])

  /** Tombol daftar riwayat di kotak tulis (A02); true = tombolnya sudah terpakai. */
  const riwayatTanganiKunci = useCallback(
    (e: KunciReact<HTMLTextAreaElement>): boolean => {
      if (e.nativeEvent.isComposing) return false
      if (!riwayatBuka) {
        // ↑ hanya mengambil alih bila caret di awal baris pertama dan menu `/` `@` tertutup.
        if (e.key !== 'ArrowUp' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false
        const kotak = e.currentTarget
        const mulai = kotak.selectionStart ?? 0
        const panjangPilihan = (kotak.selectionEnd ?? mulai) - mulai
        if (riwayat.length === 0) return false
        if (!bolehAmbilRiwayat(mulai, panjangPilihan, pemicuTerbuka)) return false
        e.preventDefault()
        setRiwayatBuka(true)
        setRiwayatPilih(0)
        return true
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setRiwayatBuka(false)
        setRiwayatPilih(null)
        return true
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        const hasil = pindahRiwayat(riwayatPilih, e.key === 'ArrowUp' ? 1 : -1, riwayat.length)
        setRiwayatPilih(hasil === 'tutup' ? null : hasil)
        if (hasil === 'tutup') setRiwayatBuka(false)
        return true
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        const entri = riwayatPilih === null ? undefined : riwayat[riwayatPilih]
        if (entri === undefined) return false
        e.preventDefault()
        isikanKotak(entri.teks)
        return true
      }
      return false
    },
    [riwayatBuka, riwayat, riwayatPilih, pemicuTerbuka, isikanKotak]
  )

  /** Tambah berkas jadi lampiran. Yang kebesaran/kelewat batas dilaporkan, bukan dibuang diam-diam. */
  const tambahBerkas = useCallback(
    async (berkas: File[]): Promise<void> => {
      if (berkas.length === 0) return
      const galat: string[] = []
      const baru: LampiranUi[] = []
      let jumlah = lampiran.length
      for (const b of berkas) {
        const tolak = tolakLampiran(jumlah, b.size)
        if (tolak !== null) {
          galat.push(`“${b.name || 'lampiran'}”: ${tolak}`)
          continue
        }
        try {
          baru.push(await bacaBerkasJadiLampiran(b))
          jumlah++
        } catch (err) {
          galat.push(
            `“${b.name || 'lampiran'}” tidak bisa dibaca${err instanceof Error ? `: ${err.message}` : ''}`
          )
        }
      }
      if (baru.length > 0) setLampiran((l) => [...l, ...baru])
      setGalatKirim(galat.length > 0 ? galat.join(' ') : null)
    },
    [lampiran.length]
  )

  /**
   * Kirim sekarang: langsung ke agent saat diam, atau masuk antrean saat agent jalan.
   * Gagal = isinya ditahan banner "Pesan gagal terkirim" (A18), bukan hilang.
   */
  const kirimSekarang = useCallback(
    async (isi: string, siap: readonly LampiranUi[]): Promise<void> => {
      setTeks('')
      setLampiran([])
      if (jalan) {
        setAntre((a) => tambahAntre(a, isi, lampiranMasuk(siap)))
        return
      }
      setDitahan(false)
      const hasil = await kirimTeks(isi, siap)
      if (!hasil.ok) {
        setGagal({ teks: isi, lampiran: [...siap], alasan: hasil.alasan })
        setTersalinGagal(false)
      }
    },
    [jalan, kirimTeks]
  )

  /** Enter / tombol kirim: kirim biasa saat diam, mengantre saat agent jalan. */
  const kirimAtauAntre = useCallback(async (): Promise<void> => {
    const isi = teks.trim()
    if ((isi === '' && lampiran.length === 0) || mengirim) return
    // Ada antrean yang belum terkirim: kirim biasa bisa membuangnya, jadi tanya dulu (A15).
    if (!jalan && antre.length > 0) {
      setDialogAntre('kirim')
      return
    }
    await kirimSekarang(isi, lampiran)
  }, [teks, lampiran, mengirim, jalan, antre.length, kirimSekarang])

  /** Jawaban dialog hapus antrean (A15). Batal = tidak ada yang berubah. */
  const jawabDialogAntre = useCallback(
    (hapus: boolean): void => {
      const cara = dialogAntre
      setDialogAntre(null)
      if (!hapus) return
      setAntre([])
      if (cara === 'kirim') void kirimSekarang(teks.trim(), lampiran)
    },
    [dialogAntre, teks, lampiran, kirimSekarang]
  )

  /** Ctrl+Enter: sisipkan ke giliran yang sedang jalan. */
  const sisipkan = useCallback(
    async (isi: string, dariAntre: number | null): Promise<void> => {
      const dariAntreIsi = dariAntre === null ? null : antre[dariAntre]
      const siap =
        dariAntreIsi === null
          ? lampiran
          : dariAntreIsi.lampiran.length > 0
            ? keLampiranUi(dariAntreIsi.lampiran)
            : []
      if ((isi.trim() === '' && siap.length === 0) || mengirim || !jalan || !sisipBisa) return
      if (dariAntre === null) {
        setTeks('')
        setLampiran([])
      } else setAntre((a) => buangAntre(a, dariAntre))
      const hasil = await kirimTeks(isi.trim(), siap)
      if (hasil.ok) return
      // Sisip yang gagal mengembalikan isinya ke tempat asalnya, jadi tidak ada yang hilang.
      setGalatKirim(hasil.alasan)
      if (dariAntre === null) {
        setTeks(isi)
        setLampiran(siap)
      } else if (dariAntreIsi !== null) {
        setAntre((a) => [dariAntreIsi, ...a])
      }
    },
    [lampiran, antre, mengirim, jalan, sisipBisa, kirimTeks]
  )

  // Agent selesai satu giliran: pesan antre berikutnya terkirim otomatis.
  useEffect(() => {
    if (!saatnyaKirimAntre({ jalan, mengirim, ditahan, jumlah: antre.length })) return
    const [depan, ...sisa] = antre
    if (!depan) return
    setAntre(sisa)
    void kirimTeks(depan.teks, keLampiranUi(depan.lampiran)).then((hasil) => {
      if (hasil.ok) return
      // Gagal: antrean ditahan dan pesannya pindah ke banner kirim ulang, tidak dikirim
      // sendiri-sendiri (A18). Sisa antrean tetap menunggu.
      setDitahan(true)
      setGagal({
        teks: depan.teks,
        lampiran: keLampiranUi(depan.lampiran),
        alasan: hasil.alasan
      })
      setTersalinGagal(false)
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

  // Esc: tutup lapisan yang terbuka dulu, baru hentikan agent yang sedang jalan (A04).
  useEffect(() => {
    const saatKunci = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const sasaran = e.target instanceof HTMLElement ? e.target : null
      // Isian lain (ganti nama, ubah antrean) mengurus Esc sendiri.
      if (
        sasaran !== null &&
        sasaran !== kotakTulis.current &&
        sasaran.closest('input, textarea, select, [contenteditable]') !== null
      ) {
        return
      }
      const aksi = sasaranEsc({
        pemicu: pemicuTerbuka,
        riwayat: riwayatBuka,
        // Dialog, pratinjau, menu, dan daftar pilihan menutup dirinya sendiri.
        dialog: adaLapisanTerbuka(),
        jalan
      })
      if (aksi === 'pemicu') tutupPemicu()
      else if (aksi === 'riwayat') {
        setRiwayatBuka(false)
        setRiwayatPilih(null)
      } else if (aksi === 'hentikan') {
        e.preventDefault()
        e.stopPropagation()
        void hentikan()
      }
    }
    window.addEventListener('keydown', saatKunci)
    return () => window.removeEventListener('keydown', saatKunci)
  }, [tutupPemicu, pemicuTerbuka, riwayatBuka, jalan, hentikan])

  /** Mode izin chat ini; sebelum ada sesi, tampilkan warisan grup (T-104). */
  const modeIzin: ModeIzin = bacaModeIzin(sesi?.mode_izin ?? modeWarisan)
  const modeDariGrup = sesi === null && modeWarisan !== null
  /** Mode yang bisa dipilih untuk provider sekarang; kosong = provider tanpa aturan izin (T-114). */
  const modeIzinPilihan = daftarModeIzin(providerSekarang?.jenis, modeIzin)
  /** Ganti mode izin; main meneruskannya ke proses hidup dan mencatatnya di grup (T-102, T-104). */
  const gantiModeIzin = useCallback(
    async (mode: ModeIzin): Promise<void> => {
      try {
        if (sesi === null) {
          await window.fungu.node.simpanModeIzin(node.id, mode)
          setModeWarisan(mode)
          return
        }
        setSesi(await window.fungu.sesi.ubah(node.id, { mode_izin: mode }))
      } catch (err) {
        setGalatKirim(err instanceof Error ? err.message : String(err))
      }
    },
    [node.id, sesi]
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
            <span className="chat-chip">{formatToken(pemakaian.token)} token</span>
          </div>
        )}
      </header>

      <div className="chat-aliran" ref={aliran} onScroll={saatGulir}>
        {memuat ? (
          <div className="chat-kosong">Memuat percakapan…</div>
        ) : items.length === 0 && !jalan ? (
          <div className="chat-mulai">
            <div className="chat-mulai-kepala">
              <b>Belum ada pesan</b>
              <span>Mulai dari salah satu ini, atau tulis sendiri di bawah.</span>
            </div>
            {/* Kartu saran hanya saat kotak tulis kosong, supaya draf tidak tertimpa (A08). */}
            {!adaIsi && (
              <div className="chat-saran">
                {saranPrompt(folderKerja !== null).map((s) => (
                  <button
                    key={s.judul}
                    type="button"
                    className="chat-saran-kartu"
                    onClick={() => isikanKotak(s.teks)}
                  >
                    <b>{s.judul}</b>
                    <small>{s.ket}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          items.map((item, i) => (
            <Gelembung
              key={item.id}
              item={item}
              onJawab={jawab}
              berkas={berkasChat}
              login={{
                nodeId: node.id,
                // Tombol hanya di kartu paling akhir; pesan sesudahnya berarti urusan login sudah lewat.
                aktif: i === items.length - 1,
                pesanTerakhir: pesanBelumTerjawab(items, i),
                onKirimUlang: (isi) => {
                  setDitahan(false)
                  void kirimTeks(isi).then((hasil) => {
                    if (!hasil.ok) setGagal({ teks: isi, lampiran: [], alasan: hasil.alasan })
                  })
                }
              }}
            />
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
          <section className="chat-antrean" aria-label="Pesan yang mengantre" ref={wadahAntre}>
            <div className="chat-antrean-judul">
              <span>
                Antre ({antre.length}){ditahan ? ' · ditahan' : ''}
              </span>
              {ditahan && !jalan && (
                <button type="button" onClick={() => setDitahan(false)}>
                  Kirim sekarang
                </button>
              )}
              <button type="button" onClick={() => setDialogAntre('kosongkan')}>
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
                <div
                  className={`chat-antri${seretAntre?.dari === i ? ' diseret' : ''}`}
                  key={`${i}-${t.teks}`}
                  data-antre={i}
                >
                  <button
                    type="button"
                    className="chat-pegangan-antre"
                    title="Seret untuk mengubah urutan · Alt+↑/↓ juga bisa"
                    aria-label={`Urutkan pesan antre nomor ${i + 1}. Seret, atau Alt+↑/↓ untuk memindahkan`}
                    onPointerDown={(e) => mulaiSeretAntre(e, i)}
                    onPointerMove={gerakSeretAntre}
                    onPointerUp={(e) => lepasSeretAntre(e, true)}
                    onPointerCancel={(e) => lepasSeretAntre(e, false)}
                    onKeyDown={(e) => geserAntreKunci(e, i)}
                  >
                    {/* Glyph 6 titik, bukan emoji (K-50). */}
                    <svg width="10" height="14" viewBox="0 0 10 14" aria-hidden="true">
                      <g fill="currentColor">
                        <circle cx="3" cy="2" r="1.1" />
                        <circle cx="7" cy="2" r="1.1" />
                        <circle cx="3" cy="7" r="1.1" />
                        <circle cx="7" cy="7" r="1.1" />
                        <circle cx="3" cy="12" r="1.1" />
                        <circle cx="7" cy="12" r="1.1" />
                      </g>
                    </svg>
                  </button>
                  <span className="chat-antri-no">{i + 1}</span>
                  <span className="chat-antri-isi">{labelAntre(t)}</span>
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
                      onClick={() => void sisipkan(t.teks, i)}
                    >
                      ⤵
                    </button>
                    <button
                      type="button"
                      className="chat-ib"
                      title="Ubah"
                      onClick={() => {
                        setUbahIdx(i)
                        setUbahTeks(t.teks)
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
            {seretAntre !== null && (
              <div className="chat-antre-jatuh" style={{ top: seretAntre.y }} aria-hidden="true" />
            )}
          </section>
        )}
        {lampiran.length > 0 && (
          <div className="chat-lampiran" aria-label="Lampiran yang akan dikirim">
            {lampiran.map((l, i) => (
              <div className="chat-lampiran-satu" key={l.id}>
                {l.thumb !== null ? (
                  <button
                    type="button"
                    className="chat-lampiran-gambar"
                    title={`${l.nama}\nKlik untuk memperbesar`}
                    aria-label={`Perbesar gambar: ${l.nama}`}
                    onClick={() =>
                      setPratinjauLampiran(daftarPratinjau(lampiran, gambarPratinjauLampiran, i))
                    }
                  >
                    <img src={l.thumb} alt={l.nama} />
                  </button>
                ) : (
                  <span className="chat-lampiran-ikon" aria-hidden="true">
                    📄
                  </span>
                )}
                <span className="chat-lampiran-isi">
                  <b title={l.nama}>{l.nama}</b>
                  <small>{labelUkuran(l.ukuran)}</small>
                </span>
                <button
                  type="button"
                  className="chat-lampiran-buang"
                  title="Buang lampiran"
                  onClick={() => setLampiran((d) => d.filter((x) => x.id !== l.id))}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
        {gagal !== null && (
          <div className="chat-gagal" role="alert">
            <div className="chat-gagal-isi">
              <b>Pesan gagal terkirim</b>
              <small>{gagal.alasan}</small>
              <div className="chat-gagal-cuplik" title={gagal.teks}>
                {cuplikGagal(gagal.teks)}
                {gagal.lampiran.length > 0 && (
                  <span className="chat-gagal-lampiran">
                    {' '}
                    · {gagal.lampiran.length} lampiran ikut
                  </span>
                )}
              </div>
            </div>
            <div className="chat-gagal-aksi">
              <button
                type="button"
                className="utama"
                disabled={mengirim}
                onClick={() => void kirimUlangGagal()}
              >
                Kirim ulang
              </button>
              <button type="button" onClick={salinGagal}>
                {tersalinGagal ? 'Tersalin' : 'Salin'}
              </button>
              <button
                type="button"
                className="buang"
                title="Buang banner"
                aria-label="Buang banner"
                onClick={() => setGagal(null)}
              >
                ✕
              </button>
            </div>
          </div>
        )}
        <div
          className={`chat-bungkus${seretBerkas ? ' seret' : ''}`}
          onDragOver={(e) => {
            if (!Array.from(e.dataTransfer.types).includes('Files')) return
            e.preventDefault()
            setSeretBerkas(true)
          }}
          onDragLeave={() => setSeretBerkas(false)}
          onDrop={(e) => {
            if (!Array.from(e.dataTransfer.types).includes('Files')) return
            e.preventDefault()
            setSeretBerkas(false)
            void tambahBerkas(Array.from(e.dataTransfer.files))
          }}
        >
          <input
            ref={inputBerkas}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              const berkas = Array.from(e.currentTarget.files ?? [])
              e.currentTarget.value = ''
              void tambahBerkas(berkas)
            }}
          />
          {pemicu.keadaan !== null && (
            <MenuPemicu
              jenis={pemicu.keadaan.pemicu.jenis}
              kueri={pemicu.keadaan.pemicu.kueri}
              perintah={pemicu.keadaan.perintah}
              berkas={pemicu.keadaan.berkas}
              memuat={pemicu.keadaan.memuat}
              catatan={pemicu.keadaan.catatan}
              pilih={pemicu.keadaan.pilih}
              onPilih={pemicu.masukkan}
              onSorot={pemicu.sorot}
            />
          )}
          {riwayatBuka && riwayat.length > 0 && (
            <RiwayatPrompt
              daftar={riwayat}
              pilih={riwayatPilih}
              onPilih={isikanKotak}
              onSorot={setRiwayatPilih}
            />
          )}
          <textarea
            ref={kotakTulis}
            className="chat-kotak"
            placeholder="Tulis pesan ..."
            autoFocus={fokusAwal}
            value={teks}
            rows={2}
            onChange={(e) => {
              setTeks(e.target.value)
              pemicu.ikutiKursor()
              // Mengetik berarti sudah lepas dari riwayat: daftarnya ditutup.
              if (riwayatBuka) {
                setRiwayatBuka(false)
                setRiwayatPilih(null)
              }
            }}
            onSelect={pemicu.ikutiKursor}
            onPaste={(e) => {
              // Gambar dari papan klip (tangkapan layar) jadi lampiran; teks tetap ditempel biasa.
              const berkas = berkasDariPapanKlip(e.clipboardData)
              if (berkas.length === 0) return
              e.preventDefault()
              void tambahBerkas(berkas)
            }}
            onKeyDown={(e) => {
              if (pemicu.tanganiKunci(e)) return
              if (riwayatTanganiKunci(e)) return
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
              const aksi = aksiEnter(
                { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey },
                jalan,
                sisipBisa,
                tindakLanjut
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
                className="chat-ib chat-lampir-tombol"
                title="Unggah berkas (bisa juga tempel gambar dengan Ctrl+V atau seret berkas ke kotak)"
                aria-label="Unggah berkas"
                onClick={() => inputBerkas.current?.click()}
              >
                {/* Klip kertas: ikon SVG supaya bahasa visualnya sama dengan aksi gambar (K-50). */}
                <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                  <path
                    d="M21 11.5 12.5 20a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.9 1.9 0 0 1-2.6-2.6l7.8-7.8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              {modeIzinPilihan.length > 0 && (
                <PilihChip
                  judul={
                    modeDariGrup
                      ? 'Mode izin chat ini, diwarisi dari grup. Pilihan di sini jadi bawaan chat baru di grup itu.'
                      : providerSekarang?.jenis === 'openai_compat'
                        ? 'Mode izin: kapan agent boleh mengubah berkas atau menjalankan perintah tanpa bertanya. Di chat ini Fungu sendiri yang menjalankan alatnya.'
                        : 'Mode izin: kapan agent perlu bertanya sebelum mengubah berkas atau menjalankan perintah. Pilihan ini jadi bawaan chat baru di grup ini.'
                  }
                  label={MODE_IZIN[modeIzin].nama}
                  nilai={modeIzin}
                  opsi={modeIzinPilihan.map((m) => ({ nilai: m, label: MODE_IZIN[m].nama }))}
                  onPilih={(m) => void gantiModeIzin(m as ModeIzin)}
                />
              )}
              {/* Jarak lebih lebar: memisahkan kelompok "aturan kerja" dari kelompok "sumber AI". */}
              <span className="chat-chip-jarak" aria-hidden="true" />
              <PilihChip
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
              {effortPilihan.length > 0 && (
                <PilihChip
                  judul="Effort: seberapa dalam agent berpikir"
                  label={sumber.effort === null ? 'Pilih effort' : labelEffort(sumber.effort)}
                  nilai={sumber.effort ?? ''}
                  opsi={effortPilihan.map((l) => ({ nilai: l, label: labelEffort(l) }))}
                  onPilih={(effort) => setSumber((s) => ({ ...s, effort }))}
                />
              )}
              {/* Mode Enter chat ini (A16): antre atau sisip. Sisip hanya untuk Claude CLI. */}
              <span className="chat-seg-baris">
                <span className="chat-seg-label">Enter</span>
                <span className="chat-seg" role="group" aria-label="Mode tindak lanjut bawaan">
                  <button
                    type="button"
                    aria-pressed={modeEnter === 'antre'}
                    title="Enter mengantre; pesannya terkirim setelah giliran selesai"
                    onClick={() => gantiTindakLanjut('antre')}
                  >
                    Antre
                  </button>
                  <button
                    type="button"
                    aria-pressed={modeEnter === 'sisip'}
                    disabled={!sisipBisa}
                    title={
                      sisipBisa
                        ? 'Enter menyisip ke giliran yang sedang berjalan'
                        : 'Sumber AI ini belum bisa menyisipkan pesan di tengah giliran'
                    }
                    onClick={() => gantiTindakLanjut('sisip')}
                  >
                    Sisip
                  </button>
                </span>
              </span>
            </div>
            <div className="chat-tombol">
              {jalan && sisipBisa && adaIsi && (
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
                disabled={!adaIsi || mengirim}
                onClick={() => void kirimAtauAntre()}
              >
                ↑
              </button>
            </div>
          </div>
        </div>
        {waktuDraf !== null && teks.trim() !== '' && (
          <p className="chat-draf">
            <b>Draf tersimpan</b>
            <span>· {labelWaktu(waktuDraf, Date.now())}</span>
            <button
              type="button"
              className="chat-draf-buang"
              onClick={() => {
                setTeks('')
                setWaktuDraf(null)
                buangSimpanan(kunciDraf(node.id))
              }}
            >
              Buang draf
            </button>
          </p>
        )}
        {galatKirim && <p className="chat-galat chat-galat-kirim">{galatKirim}</p>}
        <p className="chat-hint">
          {!jalan ? (
            <>
              <span>
                <kbd>Enter</kbd> kirim
              </span>
              <span>
                <kbd>Shift</kbd>+<kbd>Enter</kbd> baris baru
              </span>
              <span>
                <kbd>Ctrl</kbd>+<kbd>V</kbd> tempel gambar
              </span>
            </>
          ) : (
            <>
              <span>
                <kbd>Enter</kbd>{' '}
                {modeEnter === 'sisip'
                  ? 'sisipkan ke giliran ini'
                  : 'antre, terkirim setelah giliran selesai'}
              </span>
              {sisipBisa ? (
                <span>
                  <kbd>Ctrl</kbd>+<kbd>Enter</kbd>{' '}
                  {modeEnter === 'sisip' ? 'antre' : 'sisipkan ke giliran ini'}
                </span>
              ) : (
                <span className="peringatan">
                  Sumber ini belum bisa menyisipkan pesan di tengah giliran.
                </span>
              )}
              <span>
                <kbd>Esc</kbd> hentikan
              </span>
            </>
          )}
        </p>
      </footer>
      {dialogAntre !== null && (
        <DialogAntre
          judul={judulHapusAntre(antre.length)}
          cara={dialogAntre}
          onBatal={() => jawabDialogAntre(false)}
          onHapus={() => jawabDialogAntre(true)}
        />
      )}
      {pratinjauLampiran !== null && pratinjauLampiran.daftar.length > 0 && (
        <PratinjauGambar
          daftar={pratinjauLampiran.daftar}
          awal={pratinjauLampiran.awal}
          onTutup={() => setPratinjauLampiran(null)}
          berkas={berkasChat}
        />
      )}
    </div>
  )
}
