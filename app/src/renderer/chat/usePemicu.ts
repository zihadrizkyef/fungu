import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, RefObject } from 'react'
import type { ChatRujukan, PerintahClaude, SubagentClaude } from '@shared/tipe'
import {
  bacaPemicu,
  entriChat,
  entriPerintah,
  entriSkill,
  sisipkanKata,
  susunMention,
  type EntriMenu,
  type Pemicu
} from './pemicu'

interface Opsi {
  nodeId: number
  teks: string
  setTeks: (teks: string) => void
  kotak: RefObject<HTMLTextAreaElement | null>
  /** Chat ini dijalankan lewat Claude CLI: hanya itu yang kenal skill, plugin, subagent, dan `/perintah`. */
  claude: boolean
}

export interface KeadaanPemicu {
  pemicu: Pemicu
  entri: EntriMenu[]
  memuat: boolean
  catatan: string | null
  pilih: number
}

/**
 * Menu pemicu di kotak tulis: `/` perintah/skill/plugin, `$` skill saja, `@` berkas + subagent +
 * plugin, `#` chat lain (T-106, T-130). Tidak menyentuh isi pesan sampai user memilih;
 * `tanganiKunci` dipasang di `onKeyDown` kotak dan mengembalikan `true` bila tombolnya terpakai oleh
 * menu (panah, Enter/Tab, Esc).
 */
export function usePemicu({ nodeId, teks, setTeks, kotak, claude }: Opsi): {
  keadaan: KeadaanPemicu | null
  ikutiKursor: () => void
  tanganiKunci: (e: KeyboardEvent<HTMLTextAreaElement>) => boolean
  masukkan: (i: number) => void
  sorot: (i: number) => void
  tutup: () => void
} {
  const [kursor, setKursor] = useState(0)
  const [ditutupDi, setDitutupDi] = useState<number | null>(null)
  const [semuaPerintah, setSemuaPerintah] = useState<PerintahClaude[] | null>(null)
  const [subagent, setSubagent] = useState<SubagentClaude[] | null>(null)
  const [chats, setChats] = useState<ChatRujukan[] | null>(null)
  const [berkas, setBerkas] = useState<{ kueri: string; daftar: string[] } | null>(null)
  const [pilihMentah, setPilih] = useState(0)

  const pemicu = useMemo(() => bacaPemicu(teks, kursor), [teks, kursor])
  // `/` dan `$` hanya dikenal Claude CLI; `@` (berkas) dan `#` (rujukan chat) jalan di semua provider (T-106, T-130).
  const boleh =
    pemicu !== null &&
    (pemicu.jenis === '@' ||
      pemicu.jenis === '#' ||
      ((pemicu.jenis === '/' || pemicu.jenis === '$') && claude))
  const terbuka = boleh && pemicu !== null && pemicu.awal !== ditutupDi
  const jenis = terbuka && pemicu !== null ? pemicu.jenis : null
  const kueri = terbuka && pemicu !== null ? pemicu.kueri : ''

  useEffect(() => {
    setSemuaPerintah(null)
    setSubagent(null)
    setChats(null)
    setBerkas(null)
  }, [nodeId])

  // Perintah, skill, dan plugin datang dari satu balasan CLI yang sama; `@` juga butuh daftarnya.
  const butuhPerintah = jenis === '/' || jenis === '$' || (jenis === '@' && claude)
  useEffect(() => {
    if (!butuhPerintah || semuaPerintah !== null) return
    let batal = false
    void window.fungu.pemicu
      .perintah(nodeId)
      .then((d) => !batal && setSemuaPerintah(d))
      .catch(() => !batal && setSemuaPerintah([]))
    return () => {
      batal = true
    }
  }, [butuhPerintah, nodeId, semuaPerintah])

  useEffect(() => {
    if (jenis !== '@' || !claude) return
    let batal = false
    void window.fungu.pemicu
      .subagent(nodeId)
      .then((d) => !batal && setSubagent(d))
      .catch(() => !batal && setSubagent([]))
    return () => {
      batal = true
    }
  }, [jenis, nodeId, claude])

  useEffect(() => {
    if (jenis !== '#') return
    let batal = false
    void window.fungu.pemicu
      .chat(nodeId)
      .then((d) => !batal && setChats(d))
      .catch(() => !batal && setChats([]))
    return () => {
      batal = true
    }
  }, [jenis, nodeId])

  useEffect(() => {
    if (jenis !== '@') return
    let batal = false
    void window.fungu.pemicu
      .berkas(nodeId, kueri)
      .then((d) => !batal && setBerkas({ kueri, daftar: d }))
      .catch(() => !batal && setBerkas({ kueri, daftar: [] }))
    return () => {
      batal = true
    }
  }, [jenis, nodeId, kueri])

  // Mengetik lagi di kata yang sama mengembalikan pilihan ke baris pertama.
  useEffect(() => setPilih(0), [jenis, kueri])

  const daftarBerkas = jenis === '@' && berkas !== null ? berkas.daftar : []
  const entri = useMemo((): EntriMenu[] => {
    if (jenis === '/') return entriPerintah(semuaPerintah ?? [], kueri)
    if (jenis === '$') return entriSkill(semuaPerintah ?? [], kueri)
    if (jenis === '#') return entriChat(chats ?? [], kueri)
    if (jenis === '@')
      return susunMention(
        {
          berkas: daftarBerkas,
          subagent: subagent ?? [],
          plugin: (semuaPerintah ?? []).filter((p) => p.grup === 'plugin'),
          claude
        },
        kueri
      )
    return []
  }, [jenis, semuaPerintah, chats, kueri, daftarBerkas, subagent, claude])

  const jumlah = entri.length
  const pilih = Math.min(pilihMentah, Math.max(jumlah - 1, 0))

  const memuat =
    jenis === '#'
      ? chats === null
      : jenis === '@'
        ? berkas === null || (claude && subagent === null)
        : semuaPerintah === null

  const catatan =
    kueri !== ''
      ? null
      : jenis === '#'
        ? 'Belum ada chat lain yang bisa dirujuk.'
        : jenis === '@'
          ? 'Chat ini belum punya folder kerja, atau foldernya kosong.'
          : jenis === '/'
            ? 'Claude CLI belum menjawab daftar perintah.'
            : jenis === '$'
              ? 'Claude CLI belum menjawab daftar skill.'
              : null

  const keadaan: KeadaanPemicu | null =
    terbuka && pemicu !== null ? { pemicu, entri, memuat, catatan, pilih } : null

  const ikutiKursor = useCallback((): void => {
    setKursor(kotak.current?.selectionStart ?? 0)
  }, [kotak])

  // Esc hanya menutup menu untuk kata itu; pindah ke kata lain membukanya lagi.
  useEffect(() => {
    if (ditutupDi !== null && pemicu?.awal !== ditutupDi) setDitutupDi(null)
  }, [pemicu, ditutupDi])

  // Ditutup dari luar kotak tulis (Esc di panel chat, A04): sama seperti Esc di kotak.
  const pemicuKini = useRef<Pemicu | null>(pemicu)
  pemicuKini.current = pemicu
  const tutup = useCallback((): void => {
    const p = pemicuKini.current
    if (p !== null) setDitutupDi(p.awal)
  }, [])

  const masukkan = useCallback(
    (i: number): void => {
      if (keadaan === null) return
      const isi = keadaan.entri[i]?.sisip
      if (isi === undefined) return
      const hasil = sisipkanKata(teks, keadaan.pemicu, kotak.current?.selectionStart ?? kursor, isi)
      setTeks(hasil.teks)
      setKursor(hasil.kursor)
      requestAnimationFrame(() => {
        kotak.current?.focus()
        kotak.current?.setSelectionRange(hasil.kursor, hasil.kursor)
      })
    },
    [keadaan, teks, kursor, kotak, setTeks]
  )

  const tanganiKunci = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>): boolean => {
      if (keadaan === null || e.nativeEvent.isComposing) return false
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setDitutupDi(keadaan.pemicu.awal)
        return true
      }
      if (jumlah === 0) return false
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const langkah = e.key === 'ArrowDown' ? 1 : -1
        setPilih((pilih + langkah + jumlah) % jumlah)
        return true
      }
      if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        masukkan(pilih)
        return true
      }
      return false
    },
    [keadaan, jumlah, pilih, masukkan]
  )

  return { keadaan, ikutiKursor, tanganiKunci, masukkan, sorot: setPilih, tutup }
}
