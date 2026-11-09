import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import { useJudulMasuk } from '../kanvas/judul-masuk'
import { Gelembung, type IzinProyek } from './Gelembung'
import type { InfoBerkasChat } from './berkas-chat'
import { PilihChip } from './PilihChip'
import { IndikatorKonteks } from './IndikatorKonteks'
import { DialogKonteks } from './DialogKonteks'
import {
  bolehTetapGanti,
  hitungKonteks,
  konteksDariRiwayat,
  perluPengaman,
  type AngkaKonteks
} from './konteks'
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
import { PratinjauLampiran, type BerkasPratinjau } from './PratinjauLampiran'
import { BarisKutipan, PopoverKutip } from './KutipanKomposer'
import {
  adaIsiKirim,
  buangKutipan,
  gabungKutipan,
  idEventDariItem,
  rapikanKutipan,
  tambahKutipan,
  waktuEventKeMs,
  type Kutipan,
  type PeranKutip
} from './kutipan'
import {
  MIME_TEMPELAN,
  NAMA_TEMPELAN,
  catatanTempelan,
  jenisPratinjau,
  kenaTeksTempelan,
  labelJenisBerkas
} from './pratinjau-lampiran'
import { namaLampiranAman } from '@shared/lampiran'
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
  EVENT_DRAF_UBAH,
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
import { teksProgres, todosTerakhir } from './todo'
import {
  jumlahJalanTugas,
  labelDurasiTugas,
  tugasDariItems,
  teksChipTugas
} from './subagent'
import { galatTerakhir } from './banner-galat'
import { BannerGalat } from './BannerGalat'
import { ringkasanPerGiliran } from './checkpoint'
import { KartuCheckpoint } from './KartuCheckpoint'
import { aksiBalon, teksFork, type AksiPesan } from './aksi-pesan'
import { DialogFork } from './DialogFork'
import { KUNCI_LEBAR_PANEL, batasiLebar, lebarSaatSeret, lebarTersimpan } from './lebar-panel'
import { diDasar, TOLERANSI_DASAR } from './gulir'
import { labelDurasi, labelJam, waktuKerjaChat } from './waktu-chat'
import { BATAS_RAIL_PBIH, petaGiliran } from './peta-giliran'
import { cariDiChat, geserIndeksCari } from './cari-chat'
import { kunciGulir, posisiTersimpan } from './gulir-simpan'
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

/** Beri tahu kanvas bahwa draf satu chat berubah, supaya penanda drafnya ikut segar (T-161). */
function umumkanDrafUbah(): void {
  try {
    window.dispatchEvent(new Event(EVENT_DRAF_UBAH))
  } catch {
    // Lingkungan tanpa DOM: tidak ada yang bisa disiarkan.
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

  // — Navigasi percakapan (T-133, B06–B10) —
  /** Jumlah event yang dimuat sekali buka, dan per batch "Muat pesan sebelumnya" (B09). */
  const BATAS_MUAT_EVENT = 50
  /** Masih ada event lama yang belum dimuat: tampilkan tombol "Muat pesan sebelumnya" (B09). */
  const [adaLama, setAdaLama] = useState(false)
  /** Tinggi aliran sebelum batch lama masuk, dipakai menjaga posisi gulir (B09). */
  const tinggiSebelumMuat = useRef<number | null>(null)
  /** Bilah cari di kepala panel (B08). */
  const [cariBuka, setCariBuka] = useState(false)
  const [cariTeks, setCariTeks] = useState('')
  // Panel todo agent (T-138, C12): terbuka bawaan, bisa ditutup lewat chip atau tombol ✕.
  const [todoBuka, setTodoBuka] = useState(true)
  // Panel subagent & tugas latar (T-139, C19/C20): tertutup bawaan, dibuka lewat chip.
  const [tugasBuka, setTugasBuka] = useState(false)
  const [cariIdx, setCariIdx] = useState(0)
  const kotakCari = useRef<HTMLInputElement | null>(null)
  /** Titik rail peta giliran yang sedang di-hover, untuk pratinjau potongannya (B07). */
  const [titikHov, setTitikHov] = useState<number | null>(null)
  /** Lampiran yang menunggu ikut terkirim bersama pesan berikutnya (T-103). */
  const [lampiran, setLampiran] = useState<LampiranUi[]>([])
  /** Pratinjau gambar lampiran yang sedang dibuka (T-118). */
  const [pratinjauLampiran, setPratinjauLampiran] = useState<{
    daftar: GambarJawaban[]
    awal: number
  } | null>(null)
  /** Ada berkas yang sedang diseret di atas kotak tulis. */
  const [seretBerkas, setSeretBerkas] = useState(false)
  /** Lampiran non-gambar yang sedang dipratinjau (A23): PDF, video, atau teks. */
  const [pratinjauBerkas, setPratinjauBerkas] = useState<BerkasPratinjau | null>(null)
  /** Chip lampiran teks yang namanya sedang diganti (A24). */
  const [gantiNama, setGantiNama] = useState<{ id: string; nilai: string } | null>(null)
  /** Kutipan percakapan yang menunggu ikut terkirim (A29). */
  const [kutipan, setKutipan] = useState<Kutipan[]>([])
  /** Popover "Tambah ke komposer" di balon; posisinya relatif terhadap panel. */
  const [pilihKutip, setPilihKutip] = useState<{
    x: number
    y: number
    teks: string
    peran: PeranKutip
    waktu: number | null
    pesan: string | null
  } | null>(null)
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
  /**
   * Aksi pesan (T-132): balon yang tombol Salinnya baru menunjukkan "✓", pesan user yang
   * sedang diedit inline (B01), dan pesan sumber dialog fork (B03).
   */
  const [aksiTersalin, setAksiTersalin] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [editTeks, setEditTeks] = useState('')
  const [forkSumber, setForkSumber] = useState<{ id: string } | null>(null)
  const [membuatFork, setMembuatFork] = useState(false)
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
  /** Model yang menunggu jawaban pengaman konteks hampir penuh (A44); null = tidak ada dialog. */
  const [dialogKonteks, setDialogKonteks] = useState<{ model: string; label: string } | null>(null)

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

  /**
   * Checkpoint berkas (B21/B22): ringkasan berkas berubah per giliran dari kartu diff tool
   * yang berhasil. Kuncinya id pesan user penutup giliran, `null` = giliran terakhir.
   */
  const checkpoint = useMemo(() => ringkasanPerGiliran(items), [items])

  /**
   * Todo agent (T-138, C12): cermin tool `TodoWrite` terakhir di riwayat. `null` = belum ada
   * todo, chip & panelnya tidak tampil. Riwayat tetap menyimpan kartu tool biasa.
   */
  const todo = useMemo(() => todosTerakhir(items), [items])
  const progresTodo = todo === null ? null : teksProgres(todo)

  /**
   * Banner galat di ujung aliran (B23/B24): event `error` terakhir yang belum ditutup `result`
   * atau pesan user baru. Balon galat mentah yang digantikan banner disembunyikan lewat id-nya.
   */
  const bannerGalat = useMemo(() => galatTerakhir(events), [events])
  const idBalonGalat = bannerGalat === null ? null : `e${bannerGalat.id}`
  /** Pesan user terakhir yang belum terjawab: isi tombol ↻ Coba lagi (B24). */
  const pesanUlang = useMemo(
    () => (bannerGalat?.terputus ? pesanBelumTerjawab(items, items.length) : null),
    [bannerGalat, items]
  )

  /** Urungkan giliran terakhir (B22): pulihkan isi berkas dari checkpoint di main. */
  const urungkanGiliran = useCallback(async (): Promise<void> => {
    await window.fungu.sesi.urungkan(node.id)
  }, [node.id])

  /**
   * Pemakaian jendela konteks dari riwayat (A45). Angkanya nyata: token prompt giliran terakhir
   * dan ukuran jendela yang dilaporkan CLI; sesudah `/compact` angkanya dari `compact_boundary`.
   * Provider tanpa angka itu → null, dan indikator/pengaman tidak dipaksakan (A44).
   */
  const konteks = useMemo<AngkaKonteks | null>(() => {
    const jendela = konteksDariRiwayat(events)
    return jendela === null ? null : hitungKonteks(jendela)
  }, [events])

  /** Waktu tiap event tersimpan (id event → ms), untuk label sumber kutipan `Kamu · 14.02` (A29). */
  const waktuPeta = useMemo(() => {
    const peta = new Map<number, number>()
    for (const e of events) {
      const ms = waktuEventKeMs(e.waktu)
      if (ms !== null) peta.set(e.id, ms)
    }
    return peta
  }, [events])

  /**
   * Subagent & tugas latar (T-139, C19/C20): cermin kartu `Task` dan `Bash` latar di
   * riwayat yang sudah dimuat. Panelnya hanya daftar — CLI tidak punya kanal hentikan
   * per tugas, jadi tidak ada tombol stop per baris (hentikan agent tetap di bawah).
   */
  const tugas = useMemo(() => tugasDariItems(items, waktuPeta), [items, waktuPeta])
  const jalanTugas = jumlahJalanTugas(tugas)

  /** Waktu pesan sumber satu item chat; `null` untuk balon yang masih bertumbuh. */
  const waktuItem = useCallback(
    (id: string): number | null => {
      const nomor = idEventDariItem(id)
      return nomor === null ? null : (waktuPeta.get(nomor) ?? null)
    },
    [waktuPeta]
  )

  /** Chat + folder kerja efektif: batas tautan berkas di jawaban agent (T-082). */
  const berkasChat = useMemo<InfoBerkasChat>(
    () => ({ nodeId: node.id, folderKerja }),
    [node.id, folderKerja]
  )

  /** Konteks proyek untuk opsi "Selalu izinkan" di kartu izin (T-137, C03/C10). */
  const izinProyek = useMemo<IzinProyek>(
    () => ({ nodeId: node.id, folder: folderKerja }),
    [node.id, folderKerja]
  )

  // — Navigasi percakapan (T-133, B06–B08) —
  /** Waktu mulai & durasi kerja dari event yang dimuat (B06). */
  const waktu = useMemo(() => waktuKerjaChat(events), [events])

  /** Titik rail peta giliran: satu titik per pesan user (B07). */
  const titikGiliran = useMemo(() => petaGiliran(items), [items])

  /** Hasil cari di pesan yang dimuat (B08). Kueri kosong → kosong juga. */
  const hasilCari = useMemo(() => cariDiChat(items, cariTeks), [items, cariTeks])

  /** Gulir halus ke balon dengan `data-chat-item` tertentu; hormati prefers-reduced-motion. */
  const gulirKeItem = useCallback((idItem: string, tengah = false): void => {
    const el = aliran.current
    if (!el) return
    const balon = el.querySelector<HTMLElement>(`[data-chat-item="${CSS.escape(idItem)}"]`)
    if (!balon) return
    balon.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
      block: tengah ? 'center' : 'start'
    })
  }, [])

  /** Lompat ke titik giliran ke-N di rail (B07). */
  const lompatGiliran = useCallback(
    (urutan: number): void => {
      const titik = titikGiliran[urutan]
      if (titik) gulirKeItem(titik.id)
    },
    [titikGiliran, gulirKeItem]
  )

  /** Buka/tutup bilah cari (B08); saat membuka, kotaknya langsung fokus. */
  const setelCariBuka = useCallback((buka: boolean): void => {
    setCariBuka(buka)
    setCariIdx(0)
    if (buka) window.setTimeout(() => kotakCari.current?.focus(), 0)
  }, [])

  /** Pindah hasil cari: ↑/↓ atau tombol; melingkar, lalu balon yang cocok ikut digulir. */
  const geserCari = useCallback(
    (arah: 1 | -1): void => {
      setCariIdx((lama) => geserIndeksCari(lama, hasilCari.length, arah))
    },
    [hasilCari.length]
  )

  // Sorot & gulir balon hasil cari yang aktif (B08). Kelas dipasang lewat DOM supaya
  // render markdown di balon tidak perlu diubah — outline, bukan `<mark>` di dalam teks.
  useEffect(() => {
    const wadah = aliran.current
    if (!wadah) return
    wadah.querySelectorAll('.chat-cari-kena').forEach((el) => el.classList.remove('chat-cari-kena'))
    if (!cariBuka || hasilCari.length === 0) return
    const aman = Math.min(cariIdx, hasilCari.length - 1)
    const idItem = hasilCari[aman]?.idItem
    if (idItem === undefined) return
    const balon = wadah.querySelector<HTMLElement>(`[data-chat-item="${CSS.escape(idItem)}"]`)
    if (balon) {
      balon.classList.add('chat-cari-kena')
      balon.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
        block: 'center'
      })
    }
  }, [cariBuka, cariIdx, hasilCari])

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
    if (draf === null && bacaSimpanan(kunciDrafChat) !== null) {
      buangSimpanan(kunciDrafChat)
      umumkanDrafUbah()
    }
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
    setDialogKonteks(null)
    setLampiran([])
    setSeretBerkas(false)
    setTugasBuka(false)
    // Lampiran pratinjau, ganti nama, dan kutipan milik chat sebelumnya: jangan dibawa (A29).
    setPratinjauBerkas(null)
    setGantiNama(null)
    setKutipan([])
    setPilihKutip(null)
    // Aksi pesan (T-132) milik chat sebelumnya: jangan dibawa.
    setAksiTersalin(null)
    setEditId(null)
    setForkSumber(null)
    setMembuatFork(false)
    // Navigasi percakapan (T-133) milik chat sebelumnya: jangan dibawa.
    setAdaLama(false)
    setCariBuka(false)
    setCariTeks('')
    setCariIdx(0)
    setTitikHov(null)
    // Mode Enter milik chat ini dipulihkan; chat baru mulai dari antre (A16).
    setTindakLanjut(bacaTindakLanjut(bacaSimpanan(kunciTindakLanjut(node.id))))
    void (async () => {
      try {
        const [riwayatEvent, dataSesi, providers, induk, modeGrup] = await Promise.all([
          // Muat bertahap (B09, T-133): cukup N event terakhir saat buka, sisanya menyusul
          // kalau user minta lewat tombol "Muat pesan sebelumnya".
          window.fungu.event.daftar({
            node_id: node.id,
            akhir: true,
            batas: BATAS_MUAT_EVENT
          }),
          window.fungu.sesi.ambil(node.id),
          window.fungu.provider.daftar(),
          window.fungu.node.sumberTerakhir(node.id),
          window.fungu.node.modeIzin(node.id)
        ])
        if (!hidup) return
        setEvents(riwayatEvent)
        // Batch kurang dari batas berarti semuanya sudah termuat.
        setAdaLama(riwayatEvent.length === BATAS_MUAT_EVENT)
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
        if (lama !== null) {
          buangSimpanan(kunci)
          umumkanDrafUbah()
        }
        setWaktuDraf(null)
        return
      }
      // Isinya sama dengan yang sudah tersimpan: waktunya dibiarkan apa adanya.
      if (lama?.teks === teks) return
      simpanDrafAman(kunci, isi)
      umumkanDrafUbah()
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
    if (el) {
      tempelBawah.current = diDasar(el.scrollTop, el.scrollHeight, el.clientHeight)
      // Ingat posisi gulir chat ini (B10, T-133); dibaca lagi saat chat dibuka.
      try {
        window.localStorage.setItem(kunciGulir(node.id), String(Math.round(el.scrollTop)))
      } catch {
        // Penyimpanan penuh/diblokir: posisi tetap jalan untuk sesi ini, cuma tidak diingat.
      }
    }
    // Popover kutipan menempel di posisi layar; setelah digulir tempatnya tidak lagi benar.
    setPilihKutip(null)
  }, [node.id])

  // Pulihkan posisi gulir chat ini (B10, T-133). Jalan setelah pemuatan selesai, dan dipasang
  // SETELAH efek tempel-bawah di atas supaya posisi tersimpan menang bila tidak di dasar.
  useEffect(() => {
    if (memuat) return
    const el = aliran.current
    if (!el) return
    const y = posisiTersimpan(bacaSimpanan(kunciGulir(node.id)))
    if (y !== null && y < el.scrollHeight - el.clientHeight - TOLERANSI_DASAR) {
      el.scrollTop = y
      tempelBawah.current = false
    }
  }, [memuat, node.id])

  /**
   * Muat batch event sebelumnya (B09, T-133). Posisi gulir dijaga: tinggi aliran dicatat
   * sebelum menambah event, lalu scrollTop digeser sebesar selisihnya supaya layar
   * tidak melompat.
   */
  const muatSebelumnya = useCallback(async (): Promise<void> => {
    const termua = events[0]
    if (termua === undefined) return
    setAdaLama(false)
    try {
      const batch = await window.fungu.event.daftar({
        node_id: node.id,
        sebelum: termua.id,
        batas: BATAS_MUAT_EVENT
      })
      if (batch.length === 0) return
      const el = aliran.current
      tinggiSebelumMuat.current = el ? el.scrollHeight - el.scrollTop : null
      tempelBawah.current = false
      setEvents((lama) => [...batch, ...lama.filter((x) => x.id < batch[0]!.id)])
      setAdaLama(batch.length === BATAS_MUAT_EVENT)
    } catch (galat) {
      console.error('Gagal memuat pesan lama', galat)
      setAdaLama(true)
    }
  }, [events, node.id])

  // Batch lama sudah masuk: kembalikan jendela pandangan ke tempat yang tadinya dilihat user.
  useEffect(() => {
    const selisih = tinggiSebelumMuat.current
    if (selisih === null) return
    tinggiSebelumMuat.current = null
    const el = aliran.current
    if (el) el.scrollTop = Math.max(0, el.scrollHeight - selisih)
  }, [events])

  /** Balon percakapan (bukan kartu tool) yang memuat titik DOM ini. */
  const balonDari = useCallback((titik: globalThis.Node | null): HTMLElement | null => {
    const el =
      titik instanceof Element ? titik : ((titik as globalThis.Node | null)?.parentElement ?? null)
    const balon = el?.closest<HTMLElement>('.chat-bot, .chat-saya') ?? null
    if (balon === null) return null
    if (balon.closest('.chat-md-pratinjau') !== null) return null
    return balon
  }, [])

  /**
   * Selesai menyeret pilihan di balon: munculkan popover "Tambah ke komposer" (A29).
   * Pilihan baru rapi setelah mouseup, jadi pembacaan ditunda satu tick.
   */
  const saatPilihTeks = useCallback((): void => {
    window.setTimeout(() => {
      const pilihan = window.getSelection()
      if (pilihan === null || pilihan.isCollapsed || pilihan.rangeCount === 0) {
        setPilihKutip(null)
        return
      }
      const teks = rapikanKutipan(pilihan.toString())
      const balon = balonDari(pilihan.anchorNode)
      if (teks === '' || balon === null) {
        setPilihKutip(null)
        return
      }
      const aliranEl = aliran.current
      const dasar = akar.current?.getBoundingClientRect()
      if (aliranEl === null || dasar === undefined || !aliranEl.contains(balon)) {
        setPilihKutip(null)
        return
      }
      // Item chat dicari lewat `data-chat-item`, bukan indeks anak: baris aksi di bawah balon
      // (T-132) juga jadi anak `.chat-aliran`, jadi hitungan indeks bisa meleset.
      const idItem = balon.dataset.chatItem
      const item = idItem === undefined ? undefined : items.find((x) => x.id === idItem)
      const kotak = pilihan.getRangeAt(0).getBoundingClientRect()
      setPilihKutip({
        x: Math.max(6, Math.min(kotak.left - dasar.left, dasar.width - 206)),
        y: Math.min(kotak.bottom - dasar.top + 6, dasar.height - 104),
        teks,
        peran: balon.classList.contains('chat-saya') ? 'kamu' : 'agent',
        waktu: item === undefined ? null : waktuItem(item.id),
        pesan: null
      })
    }, 0)
  }, [balonDari, items, waktuItem])

  /** Tutup popover kutipan saat user menekan di luar popover. */
  useEffect(() => {
    if (pilihKutip === null) return
    const tutup = (e: globalThis.PointerEvent): void => {
      const t = e.target
      if (t instanceof Element && t.closest('.chat-kutip-pop') !== null) return
      setPilihKutip(null)
    }
    window.addEventListener('pointerdown', tutup)
    return () => window.removeEventListener('pointerdown', tutup)
  }, [pilihKutip])

  /** "Tambah ke komposer": potongan pilihan jadi chip kutipan (maks 8). */
  const tambahKutip = useCallback((): void => {
    const p = pilihKutip
    if (p === null) return
    const hasil = tambahKutipan(kutipan, {
      id: `k${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      teks: p.teks,
      peran: p.peran,
      waktu: p.waktu
    })
    setKutipan(hasil.daftar)
    if (hasil.pesan !== null) {
      setPilihKutip({ ...p, pesan: hasil.pesan })
      return
    }
    window.getSelection()?.removeAllRanges()
    setPilihKutip(null)
  }, [pilihKutip, kutipan])

  const providerSekarang = daftarProvider.find((p) => p.id === sumber.provider_id)
  const providerPilihan = providerTersambung(daftarProvider)
  const modelPilihan = pilihanModel(providerSekarang, sumber.model, modelClaude)
  const effortPilihan = pilihanEffort(providerSekarang, sumber.model, modelClaude)
  const labelModelSekarang =
    modelPilihan.find((m) => m.nilai === sumber.model)?.label ??
    (sumber.model === null ? 'Pilih model' : labelModel(sumber.model))

  /** Label tampilan satu nilai model dari daftar yang sedang tampil (A43). */
  const labelModelOpsi = useCallback(
    (nilai: string): string =>
      modelPilihan.find((m) => m.nilai === nilai)?.label ?? labelModel(nilai),
    [modelPilihan]
  )

  /**
   * Ganti model sekarang dan tinggalkan satu baris catatan di percakapan (A43). Catatannya
   * ditulis lewat `event` biasa, jadi ikut terbaca lagi saat chat dibuka, dan tidak pernah ikut
   * ke pesan yang dikirim ke agent.
   */
  const terapkanModel = useCallback(
    (model: string, label: string): void => {
      const nilaiLama = sumber.model
      const labelLama = nilaiLama === null ? null : labelModelOpsi(nilaiLama)
      setSumber((s) => ({
        ...s,
        model,
        effort:
          rapikanEffort(providerSekarang, model, s.effort, modelClaude) ??
          effortBawaan(providerSekarang, model, modelClaude)
      }))
      if (sesi === null || nilaiLama === model) return
      const isi = {
        subtype: 'ganti_model',
        dari: labelLama,
        ke: label,
        nilai_dari: nilaiLama,
        nilai_ke: model
      }
      // Tampilkan dulu; id sementara ditukar dengan baris `event` asli setelah main menyimpannya.
      const sementara: EventChat = {
        id: -Date.now(),
        node_id: node.id,
        jenis: 'sistem',
        isi: JSON.stringify(isi),
        parent_tool_id: null,
        waktu: ''
      }
      setEvents((lama) => [...lama, sementara])
      window.fungu.sesi
        .catat(node.id, { jenis: 'ganti_model', ...isi })
        .then((asli) => {
          setEvents((lama) =>
            asli === null
              ? lama.filter((x) => x.id !== sementara.id)
              : lama.map((x) => (x.id === sementara.id ? asli : x))
          )
        })
        .catch(() => setEvents((lama) => lama.filter((x) => x.id !== sementara.id)))
    },
    [sumber.model, sesi, node.id, labelModelOpsi, providerSekarang, modelClaude]
  )

  /** Pilih model dari dropdown: model sama = tidak ada apa-apa, konteks penuh = tanya dulu (A44). */
  const gantiModel = useCallback(
    (model: string, label: string): void => {
      if (model === sumber.model) return
      if (perluPengaman(konteks?.persen ?? null)) {
        setDialogKonteks({ model, label })
        return
      }
      terapkanModel(model, label)
    },
    [sumber.model, konteks, terapkanModel]
  )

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

  /** Ada isi yang layak dikirim: ketikan, lampiran, atau kutipan percakapan (A29). */
  const adaIsi = adaIsiKirim(teks, lampiran.length, kutipan.length)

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

  /** Posisi pesan user terakhir di `items` (syarat aksi "ulangi giliran"); -1 bila tidak ada. */
  const indeksUserTerakhir = useMemo(() => {
    for (let i = items.length - 1; i >= 0; i--) {
      if (items[i]?.jenis === 'user') return i
    }
    return -1
  }, [items])
  /** Edit dan ulangi hanya ditawarkan saat agent diam; salin dan fork boleh kapan pun. */
  const diamAksi = !jalan && !mengirim

  /** Jalankan aksi satu balon (T-132). Salin memakai pola banner A18; sisanya kirim pesan. */
  const jalankanAksi = useCallback(
    (item: ItemChat, aksi: AksiPesan): void => {
      if (aksi === 'salin') {
        const teks = item.jenis === 'user' || item.jenis === 'teks' ? item.teks : ''
        void salinTeks(teks).then((ok) => {
          if (!ok) return
          setAksiTersalin(item.id)
          window.setTimeout(() => setAksiTersalin((s) => (s === item.id ? null : s)), 1400)
        })
        return
      }
      if (item.jenis !== 'user' && item.jenis !== 'teks') return
      if (aksi === 'edit') {
        // Hanya pesan user yang bisa diedit; teks agent tidak ada gunanya dikirim ulang.
        if (item.jenis !== 'user') return
        setEditId(item.id)
        setEditTeks(item.teks)
        return
      }
      if (aksi === 'ulangi') {
        // Ulangi giliran (B02): kirim ulang teksnya sebagai giliran baru.
        void kirimTeks(item.teks).then((hasil) => {
          if (!hasil.ok) setGagal({ teks: item.teks, lampiran: [], alasan: hasil.alasan })
        })
        return
      }
      setForkSumber({ id: item.id })
    },
    [kirimTeks]
  )

  /** Simpan edit (B01): kirim hasil edit sebagai pesan baru; riwayat lama tidak ditulis ulang. */
  const simpanEdit = useCallback((): void => {
    if (editId === null) return
    const teksBaru = editTeks.trim()
    setEditId(null)
    if (teksBaru === '') return
    void kirimTeks(teksBaru).then((hasil) => {
      if (!hasil.ok) setGagal({ teks: teksBaru, lampiran: [], alasan: hasil.alasan })
    })
  }, [editId, editTeks, kirimTeks])

  /**
   * Fork dari pesan (B03): buat node chat baru di bawah chat ini (sebaya; jatuh otomatis di
   * bawah asli karena tata letak kanvas mengikuti urutan), lalu sisipkan potongan percakapan
   * sampai titik fork sebagai konteks pertamanya. CLI `--resume` melanjutkan seluruh sesi
   * (tidak bisa dipotong di pesan tertentu), jadi inilah jalan yang jujur dan sederhana.
   */
  const buatFork = useCallback(async (): Promise<void> => {
    if (forkSumber === null || membuatFork) return
    setMembuatFork(true)
    try {
      const ringkasan = teksFork(node.nama, items, forkSumber.id)
      const baru = await window.fungu.node.buat({
        parent_id: node.parent_id ?? node.id,
        jenis: 'chat',
        nama: `${node.nama} (fork)`
      })
      if (ringkasan !== null) {
        await window.fungu.sesi.kirim({
          node_id: baru.id,
          teks: ringkasan,
          provider_id: sumber.provider_id ?? undefined,
          model: sumber.model,
          effort: sumber.effort
        })
      }
      setForkSumber(null)
    } catch (err) {
      setGalatKirim(err instanceof Error ? err.message : String(err))
    } finally {
      setMembuatFork(false)
    }
  }, [forkSumber, membuatFork, items, node, sumber])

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

  /**
   * "Jalankan /compact" dari pengaman konteks (A44): kirim sebagai pesan tersendiri, karena CLI
   * hanya menjalankan perintah kalau ia seluruh isi pesan. Saat agent masih bekerja, perintahnya
   * ditaruh di kotak tulis dulu supaya tidak menyisip ke giliran yang sedang jalan.
   */
  const jalankanCompact = useCallback((): void => {
    setDialogKonteks(null)
    if (jalan) {
      isikanKotak('/compact')
      return
    }
    void kirimTeks('/compact').then((hasil) => {
      if (!hasil.ok) setGagal({ teks: '/compact', lampiran: [], alasan: hasil.alasan })
    })
  }, [jalan, isikanKotak, kirimTeks])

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
   * Teks panjang yang ditempel jadi lampiran "Teks tempelan" (A24), bukan mengisi kotak tulis.
   * Jalur penyimpanannya sama dengan lampiran berkas lain (T-103) — tidak ada sistem kedua.
   */
  const tambahTempelan = useCallback(
    async (teks: string): Promise<void> => {
      const isi = teks.replace(/\r\n?/g, '\n')
      const berkas = new File([isi], NAMA_TEMPELAN, { type: MIME_TEMPELAN })
      const tolak = tolakLampiran(lampiran.length, berkas.size)
      if (tolak !== null) {
        setGalatKirim(`Teks tempelan tidak bisa ditambahkan: ${tolak}`)
        return
      }
      try {
        const l = await bacaBerkasJadiLampiran(berkas)
        setLampiran((d) => [...d, { ...l, catatan: catatanTempelan(isi) }])
        setGalatKirim(null)
      } catch (err) {
        setGalatKirim(
          `Teks tempelan tidak bisa dibaca${err instanceof Error ? `: ${err.message}` : ''}`
        )
      }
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
    if (!adaIsiKirim(isi, lampiran.length, kutipan.length) || mengirim) return
    // Ada antrean yang belum terkirim: kirim biasa bisa membuangnya, jadi tanya dulu (A15).
    if (!jalan && antre.length > 0) {
      setDialogAntre('kirim')
      return
    }
    // Kutipan disisipkan sebagai blok Markdown di atas pesan, lalu chipnya dibersihkan (A29).
    const gabung = gabungKutipan(isi, kutipan)
    setKutipan([])
    await kirimSekarang(gabung, lampiran)
  }, [teks, lampiran, kutipan, mengirim, jalan, antre.length, kirimSekarang])

  /** Jawaban dialog hapus antrean (A15). Batal = tidak ada yang berubah. */
  const jawabDialogAntre = useCallback(
    (hapus: boolean): void => {
      const cara = dialogAntre
      setDialogAntre(null)
      if (!hapus) return
      setAntre([])
      if (cara === 'kirim') {
        const gabung = gabungKutipan(teks.trim(), kutipan)
        setKutipan([])
        void kirimSekarang(gabung, lampiran)
      }
    },
    [dialogAntre, teks, lampiran, kutipan, kirimSekarang]
  )

  /** Ctrl+Enter: sisipkan ke giliran yang sedang jalan (dari komposer atau item antrean). */
  const sisipkan = useCallback(
    async (dariAntre: number | null): Promise<void> => {
      const dariAntreIsi = dariAntre === null ? null : antre[dariAntre]
      const isi = dariAntreIsi === null ? gabungKutipan(teks.trim(), kutipan) : dariAntreIsi.teks
      const siap =
        dariAntreIsi === null
          ? lampiran
          : dariAntreIsi.lampiran.length > 0
            ? keLampiranUi(dariAntreIsi.lampiran)
            : []
      if ((isi.trim() === '' && siap.length === 0) || mengirim || !jalan || !sisipBisa) return
      const sebelumKutipan = kutipan
      if (dariAntre === null) {
        setTeks('')
        setLampiran([])
        setKutipan([])
      } else setAntre((a) => buangAntre(a, dariAntre))
      const hasil = await kirimTeks(isi, siap)
      if (hasil.ok) return
      // Sisip yang gagal mengembalikan isinya ke tempat asalnya, jadi tidak ada yang hilang.
      setGalatKirim(hasil.alasan)
      if (dariAntre === null) {
        setTeks(teks)
        setLampiran(lampiran)
        setKutipan(sebelumKutipan)
      } else if (dariAntreIsi !== null) {
        setAntre((a) => [dariAntreIsi, ...a])
      }
    },
    [lampiran, antre, mengirim, jalan, sisipBisa, kirimTeks, teks, kutipan]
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
  // Dipasang di fase capture supaya lapisan panel ditutup **sebelum** pendengar Esc kanvas
  // (yang melepas pilihan node dan bisa menutup panel). Selama ada lapisan, Esc tidak
  // diteruskan; Esc saat diam tanpa lapisan dibiarkan lewat apa adanya.
  useEffect(() => {
    const saatKunci = (e: KeyboardEvent): void => {
      // Ctrl+F / ⌘F saat fokus ada di panel chat: buka bilah cari (B08, T-133).
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && !e.defaultPrevented) {
        const fokus = document.activeElement
        if (fokus instanceof Node && akar.current?.contains(fokus)) {
          e.preventDefault()
          e.stopPropagation()
          setelCariBuka(true)
          return
        }
      }
      if (e.key !== 'Escape' || e.defaultPrevented) return
      // Bilah cari paling atas: ditutup duluan sebelum lapisan lain (B08).
      if (cariBuka) {
        e.preventDefault()
        e.stopPropagation()
        setelCariBuka(false)
        return
      }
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
        kutipan: pilihKutip !== null,
        // Dialog, pratinjau, menu, dan daftar pilihan menutup dirinya sendiri.
        dialog: adaLapisanTerbuka(),
        jalan
      })
      if (aksi === 'pemicu' || aksi === 'riwayat' || aksi === 'kutipan') {
        e.preventDefault()
        e.stopPropagation()
      }
      if (aksi === 'pemicu') tutupPemicu()
      else if (aksi === 'riwayat') {
        setRiwayatBuka(false)
        setRiwayatPilih(null)
      } else if (aksi === 'kutipan') {
        setPilihKutip(null)
      } else if (aksi === 'hentikan') {
        e.preventDefault()
        e.stopPropagation()
        void hentikan()
      }
    }
    window.addEventListener('keydown', saatKunci, true)
    return () => window.removeEventListener('keydown', saatKunci, true)
  }, [tutupPemicu, pemicuTerbuka, riwayatBuka, pilihKutip, jalan, hentikan, cariBuka, setelCariBuka])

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
          {/* Chip todo (T-138, C12): hanya saat agent punya daftar todo aktif. */}
          {todo !== null && (
            <button
              type="button"
              className={`chat-chip-todo${todoBuka ? ' buka' : ''}`}
              onClick={() => setTodoBuka(!todoBuka)}
              title="Tampilkan/sembunyikan todo agent"
            >
              📋 <span>{progresTodo}</span>
            </button>
          )}
          {/* Chip subagent & tugas latar (T-139, C19/C20): hanya saat ada tugas di riwayat. */}
          {tugas.length > 0 && (
            <button
              type="button"
              className={`chat-chip-tugas${tugasBuka ? ' buka' : ''}`}
              onClick={() => setTugasBuka(!tugasBuka)}
              title="Subagent & tugas latar"
            >
              🤖 <span>{teksChipTugas(tugas)}</span>
              {jalanTugas > 0 && <i className="titik" aria-hidden="true" />}
            </button>
          )}
          <button
            type="button"
            className={`chat-ib${cariBuka ? ' aktif' : ''}`}
            onClick={() => setelCariBuka(!cariBuka)}
            title="Cari di pesan yang dimuat (Ctrl+F)"
          >
            🔍
          </button>
          <button type="button" className="chat-tutup" onClick={onTutup} title="Tutup panel">
            ✕
          </button>
        </div>
        {jalur !== '' && <div className="chat-jalur">{jalur}</div>}
        <ChipIdChat id={node.id} />
        {/* Chip waktu & durasi kerja (B06, T-133) — dari event yang dimuat. */}
        {waktu.mulai !== null && (
          <div className="chat-chip-waktu">
            <i className="titik" aria-hidden="true" />
            <span>
              Mulai <b>{labelJam(waktu.mulai)}</b>
              {waktu.durasi !== null && (
                <>
                  <span className="pisah">·</span> bekerja <b>{labelDurasi(waktu.durasi)}</b>
                </>
              )}
            </span>
          </div>
        )}
        {/* Bilah cari di kepala panel (B08, T-133). */}
        {cariBuka && (
          <div className="chat-cari">
            <input
              ref={kotakCari}
              value={cariTeks}
              placeholder="Cari di pesan yang dimuat…"
              onChange={(e) => {
                setCariTeks(e.target.value)
                setCariIdx(0)
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' || e.key === 'Enter') {
                  e.preventDefault()
                  geserCari(1)
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault()
                  geserCari(-1)
                }
              }}
              aria-label="Cari di pesan yang dimuat"
            />
            {cariTeks.trim() !== '' && (
              <span className="chat-cari-hitung">
                {hasilCari.length === 0 ? '0/0' : `${cariIdx + 1}/${hasilCari.length}`}
              </span>
            )}
            <button
              type="button"
              className="chat-cari-nav"
              disabled={hasilCari.length === 0}
              onClick={() => geserCari(-1)}
              title="Hasil sebelumnya (Shift+Enter)"
            >
              ↑
            </button>
            <button
              type="button"
              className="chat-cari-nav"
              disabled={hasilCari.length === 0}
              onClick={() => geserCari(1)}
              title="Hasil berikutnya (Enter)"
            >
              ↓
            </button>
            <button
              type="button"
              className="chat-cari-nav tutup"
              onClick={() => setelCariBuka(false)}
              title="Tutup cari (Esc)"
            >
              ✕
            </button>
          </div>
        )}
        {cariBuka && (
          <div className="chat-cari-ket">
            {cariTeks.trim() === '' ? 'Cari hanya pada pesan yang sudah dimuat.' : undefined}
            {cariTeks.trim() !== '' &&
              (hasilCari.length === 0 ? 'Tidak ada hasil di pesan yang dimuat.' : undefined)}
          </div>
        )}
      </header>

      <div className="chat-aliran-wadah">
        <div className="chat-aliran" ref={aliran} onScroll={saatGulir} onMouseUp={saatPilihTeks}>
          {adaLama && !memuat && items.length > 0 && (
            <button type="button" className="chat-muat-lama" onClick={() => void muatSebelumnya()}>
              Muat pesan sebelumnya
            </button>
          )}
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
          items.map((item, i) => {
            // Galat terbaru digantikan banner di ujung aliran (B23); galat lama tetap balon kecil.
            if (item.id === idBalonGalat) return null
            const daftarAksi = aksiBalon(item, {
              pesanTerakhir: i === indeksUserTerakhir,
              diam: diamAksi
            })
            // Kartu checkpoint (B21/B22): ringkasan berkas giliran yang ditutup pesan user ini.
            const ringkasan = item.jenis === 'user' ? checkpoint.get(item.id) : undefined
            return (
            <Fragment key={item.id}>
              {ringkasan !== undefined && (
                <KartuCheckpoint
                  ringkasan={ringkasan}
                  bisaUrungkan={false}
                  sedangJalan={jalan}
                  onUrungkan={urungkanGiliran}
                />
              )}
              <Gelembung
                item={item}
                onJawab={jawab}
                izinProyek={izinProyek}
                berkas={berkasChat}
                aksi={
                  daftarAksi.length > 0
                    ? {
                        daftar: daftarAksi,
                        tersalin: aksiTersalin === item.id,
                        onAksi: (a) => jalankanAksi(item, a)
                      }
                    : undefined
                }
                edit={
                  editId === item.id
                    ? {
                        teks: editTeks,
                        onChange: setEditTeks,
                        onSimpan: simpanEdit,
                        onBatal: () => setEditId(null)
                      }
                    : undefined
                }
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
            </Fragment>
            )
          })
        )}
        {/* Banner galat kaya / proses terputus (B23/B24): ujung aliran, sesudah balon terakhir. */}
        {bannerGalat !== null && (
          <BannerGalat
            info={bannerGalat}
            adaPesanUlang={pesanUlang !== null}
            prosesHidup={jalan}
            onCobaLagi={() => {
              if (pesanUlang === null) return
              setDitahan(false)
              void kirimTeks(pesanUlang).then((hasil) => {
                if (!hasil.ok) setGagal({ teks: pesanUlang, lampiran: [], alasan: hasil.alasan })
              })
            }}
            onHentikan={() => void hentikan()}
          />
        )}
        {/* Giliran terakhir (belum ditutup pesan user): kartu checkpoint-nya di ujung, bisa diurungkan. */}
        {(() => {
          const terakhir = checkpoint.get(null)
          return terakhir !== undefined ? (
            <KartuCheckpoint
              ringkasan={terakhir}
              bisaUrungkan
              sedangJalan={jalan}
              onUrungkan={urungkanGiliran}
            />
          ) : null
        })()}
        {jalan && (
          <div className="chat-ngetik">
            <i />
            <i />
            <i />
            sedang mengerjakan…
          </div>
        )}
      </div>
        {titikGiliran.length > 0 && !memuat && (
          <div
            className={`chat-rail${titikGiliran.length > BATAS_RAIL_PBIH ? ' pipih' : ''}`}
            role="navigation"
            aria-label="Peta giliran percakapan"
          >
            {titikGiliran.map((t, i) => (
              <button
                key={t.id}
                type="button"
                className="chat-rail-titik"
                aria-label={`Giliran ${i + 1}: ${t.potongan}`}
                onMouseEnter={() => setTitikHov(i)}
                onMouseLeave={() => setTitikHov((lama) => (lama === i ? null : lama))}
                onFocus={() => setTitikHov(i)}
                onBlur={() => setTitikHov((lama) => (lama === i ? null : lama))}
                onClick={() => lompatGiliran(i)}
              >
                {/* Pratinjau potongan pesan user saat hover/fokus (B07, T-133). */}
                {titikHov === i && (
                  <span className="chat-rail-pratinjau">
                    <b>Kamu · giliran {i + 1}</b>
                    <span>{t.potongan}</span>
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
        {/* Panel todo mengambang (T-138, C12): cermin tool TodoWrite terakhir. */}
        {todo !== null && (
          <aside className={`chat-todo${todoBuka ? '' : ' tutup'}`} aria-label="Todo agent">
            <div className="chat-todo-kepala">
              <span>📋</span>
              <span className="chat-todo-judul">Todo agent</span>
              <span className="chat-todo-hitung">{progresTodo}</span>
              <button
                type="button"
                className="chat-todo-tutup"
                onClick={() => setTodoBuka(false)}
                title="Sembunyikan"
              >
                ✕
              </button>
            </div>
            <div className="chat-todo-bar" aria-hidden="true">
              <i
                style={{
                  width: `${
                    todo.length === 0
                      ? 0
                      : (todo.filter((t) => t.status === 'completed').length / todo.length) * 100
                  }%`
                }}
              />
            </div>
            <div className="chat-todo-daftar">
              {todo.map((t, i) => (
                <div
                  key={i}
                  className={`chat-todo-item ${
                    t.status === 'in_progress'
                      ? 'berjalan'
                      : t.status === 'completed'
                        ? 'selesai'
                        : ''
                  }`}
                >
                  <span className="chat-todo-mark" aria-hidden="true">
                    {t.status === 'completed' ? '✅' : t.status === 'in_progress' ? '🔄' : '⬜'}
                  </span>
                  <span className="chat-todo-konten">{t.konten}</span>
                </div>
              ))}
            </div>
          </aside>
        )}
        {/* Panel subagent & tugas latar (T-139, C19/C20): cermin kartu Task / Bash latar. */}
        {tugas.length > 0 && (
          <aside
            className={`chat-tugas${tugasBuka ? '' : ' tutup'}`}
            aria-label="Subagent dan tugas latar"
          >
            <div className="chat-tugas-kepala">
              <span>🤖</span>
              <span className="chat-tugas-judul">Subagent &amp; tugas latar</span>
              <span className="chat-tugas-hitung">
                {jalanTugas > 0 ? `${jalanTugas}/${tugas.length} jalan` : `${tugas.length} beres`}
              </span>
              <button
                type="button"
                className="chat-tugas-tutup"
                onClick={() => setTugasBuka(false)}
                title="Sembunyikan"
              >
                ✕
              </button>
            </div>
            <div className="chat-tugas-daftar">
              {tugas.map((t) => (
                <div key={t.id} className={`chat-tugas-item ${t.status}`}>
                  <div className="chat-tugas-baris">
                    <span className="chat-tugas-ikon" aria-hidden="true">
                      {t.jenis === 'subagent' ? '🤖' : '$'}
                    </span>
                    <span className="chat-tugas-nama" title={t.nama}>
                      {t.nama}
                    </span>
                    <span className="chat-tugas-durasi">
                      {labelDurasiTugas(t, Date.now()) ?? '–'}
                    </span>
                    <span className="chat-tugas-st">{t.status}</span>
                  </div>
                  {t.hasil !== null && <div className="chat-tugas-hasil">{t.hasil}</div>}
                </div>
              ))}
            </div>
            <div className="chat-tugas-kaki">
              <span>CLI belum bisa menghentikan satu tugas —</span>
              {jalan && (
                <button type="button" onClick={() => void hentikan()} title="Esc / tombol ■ juga bisa">
                  ■ Hentikan agent
                </button>
              )}
            </div>
          </aside>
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
                      onClick={() => void sisipkan(i)}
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
            {lampiran.map((l, i) => {
              const jenis = jenisPratinjau(l.mime, l.nama)
              const bukaPratinjau = (): void =>
                setPratinjauBerkas({
                  nama: l.nama,
                  mime: l.mime,
                  data: l.data,
                  ukuran: l.ukuran
                })
              return (
                <div className="chat-lampiran-satu" key={l.id}>
                  {l.thumb !== null && jenis === 'gambar' ? (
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
                    // Jenis berkas sebagai tombol pratinjau (A23): PDF, MP4, TXT, …
                    <button
                      type="button"
                      className="chat-lampiran-jenis"
                      title={`Lihat isi ${l.nama}`}
                      aria-label={`Pratinjau lampiran: ${l.nama}`}
                      onClick={bukaPratinjau}
                    >
                      {labelJenisBerkas(l.mime, l.nama)}
                    </button>
                  )}
                  <span className="chat-lampiran-isi">
                    {gantiNama?.id === l.id ? (
                      <input
                        className="chat-lampiran-ganti"
                        value={gantiNama.nilai}
                        autoFocus
                        aria-label="Nama lampiran"
                        onChange={(e) => setGantiNama({ id: l.id, nilai: e.target.value })}
                        onBlur={() => {
                          setLampiran((d) =>
                            d.map((x) =>
                              x.id === l.id
                                ? { ...x, nama: namaLampiranAman(gantiNama.nilai, x.mime) }
                                : x
                            )
                          )
                          setGantiNama(null)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            e.currentTarget.blur()
                          } else if (e.key === 'Escape') {
                            // Esc di sini hanya membatalkan ganti nama, bukan menghentikan agent.
                            // Nama dikembalikan dulu, baru isiannya dilepas.
                            e.preventDefault()
                            e.stopPropagation()
                            const isian = e.currentTarget
                            setGantiNama({ id: l.id, nilai: l.nama })
                            window.setTimeout(() => isian.blur(), 0)
                          }
                        }}
                      />
                    ) : jenis === 'teks' ? (
                      // Nama lampiran teks bisa diganti (A24); klik jenisnya untuk membaca isi.
                      <button
                        type="button"
                        className="chat-lampiran-nama ubah"
                        title={`${l.nama}\nKlik untuk ganti nama`}
                        onClick={() => setGantiNama({ id: l.id, nilai: l.nama })}
                      >
                        {l.nama}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="chat-lampiran-nama"
                        title={`${l.nama}\nKlik untuk melihat isinya`}
                        onClick={bukaPratinjau}
                      >
                        {l.nama}
                      </button>
                    )}
                    <small>{l.catatan ?? labelUkuran(l.ukuran)}</small>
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
              )
            })}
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
        {kutipan.length > 0 && (
          <BarisKutipan
            daftar={kutipan}
            sekarang={Date.now()}
            onBuang={(id) => setKutipan((d) => buangKutipan(d, id))}
          />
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
              entri={pemicu.keadaan.entri}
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
              // Gambar dari papan klip (tangkapan layar) jadi lampiran.
              const berkas = berkasDariPapanKlip(e.clipboardData)
              if (berkas.length > 0) {
                e.preventDefault()
                void tambahBerkas(berkas)
                return
              }
              // Teks panjang jadi lampiran "Teks tempelan", bukan membanjiri kotak tulis (A24).
              const tempel = e.clipboardData.getData('text/plain')
              if (!kenaTeksTempelan(tempel)) return
              e.preventDefault()
              void tambahTempelan(tempel)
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
              if (aksi === 'sisip') void sisipkan(null)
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
                  cari={false}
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
                  satuan="model"
                  onPilih={(model) => gantiModel(model, labelModelOpsi(model))}
                />
              )}
              {/* Jendela konteks (A45): persen dari `result` giliran terakhir, bukan tebakan. */}
              {konteks !== null && (
                <IndikatorKonteks
                  angka={konteks}
                  labelModel={labelModelSekarang}
                  tokenChat={pemakaian?.token ?? null}
                />
              )}
              {effortPilihan.length > 0 && (
                <PilihChip
                  judul="Effort: seberapa dalam agent berpikir"
                  label={sumber.effort === null ? 'Pilih effort' : labelEffort(sumber.effort)}
                  nilai={sumber.effort ?? ''}
                  opsi={effortPilihan.map((l) => ({ nilai: l, label: labelEffort(l) }))}
                  satuan="level"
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
                  onClick={() => void sisipkan(null)}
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
                // Kutipan yang belum terkirim ikut hilang bersama drafnya (K-61, A29).
                setKutipan([])
                buangSimpanan(kunciDraf(node.id))
                umumkanDrafUbah()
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
                <kbd>Ctrl</kbd>+<kbd>V</kbd> tempel gambar atau teks panjang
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
      {pilihKutip !== null && (
        <PopoverKutip
          x={pilihKutip.x}
          y={pilihKutip.y}
          teks={pilihKutip.teks}
          pesan={pilihKutip.pesan}
          onTambah={tambahKutip}
          onTutup={() => setPilihKutip(null)}
        />
      )}
      {dialogAntre !== null && (
        <DialogAntre
          judul={judulHapusAntre(antre.length)}
          cara={dialogAntre}
          onBatal={() => jawabDialogAntre(false)}
          onHapus={() => jawabDialogAntre(true)}
        />
      )}
      {forkSumber !== null && (
        <DialogFork
          namaSumber={node.nama}
          sibuk={membuatFork}
          onBatal={() => setForkSumber(null)}
          onBuat={() => void buatFork()}
        />
      )}
      {dialogKonteks !== null && konteks?.persen != null && (
        <DialogKonteks
          persen={konteks.persen}
          modelKe={dialogKonteks.label}
          bolehTetap={bolehTetapGanti(konteks.persen)}
          onBatal={() => setDialogKonteks(null)}
          onCompact={jalankanCompact}
          onTetap={() => {
            const m = dialogKonteks
            setDialogKonteks(null)
            terapkanModel(m.model, m.label)
          }}
        />
      )}
      {pratinjauBerkas !== null && (
        <PratinjauLampiran berkas={pratinjauBerkas} onTutup={() => setPratinjauBerkas(null)} />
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
