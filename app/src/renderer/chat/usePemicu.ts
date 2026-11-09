import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, RefObject } from 'react'
import type { PerintahClaude } from '@shared/tipe'
import { bacaPemicu, saringPerintah, sisipkanPilihan, type Pemicu } from './pemicu'

interface Opsi {
  nodeId: number
  teks: string
  setTeks: (teks: string) => void
  kotak: RefObject<HTMLTextAreaElement | null>
  /** Chat ini dijalankan lewat Claude CLI: hanya itu yang kenal skill, plugin, dan `/perintah`. */
  claude: boolean
}

export interface KeadaanPemicu {
  pemicu: Pemicu
  perintah: PerintahClaude[]
  berkas: string[]
  memuat: boolean
  catatan: string | null
  pilih: number
}

/** Berkas bernama dengan spasi ditulis berkutip supaya tetap satu sebutan `@`. */
const sebutBerkas = (jalur: string): string => (/\s/.test(jalur) ? `"${jalur}"` : jalur)

/**
 * Menu `/` dan `@` di kotak tulis (T-106). Tidak menyentuh isi pesan sampai user memilih;
 * `siapkanKunci` dipasang di `onKeyDown` kotak dan mengembalikan `true` bila tombolnya terpakai
 * oleh menu (panah, Enter/Tab, Esc).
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
  const [berkas, setBerkas] = useState<{ kueri: string; daftar: string[] } | null>(null)
  const [pilihMentah, setPilih] = useState(0)

  const pemicu = useMemo(() => bacaPemicu(teks, kursor), [teks, kursor])
  const terbuka = pemicu !== null && pemicu.awal !== ditutupDi && (pemicu.jenis === '@' || claude)
  const jenis = terbuka ? pemicu.jenis : null
  const kueri = terbuka ? pemicu.kueri : ''

  useEffect(() => setSemuaPerintah(null), [nodeId])

  useEffect(() => {
    if (jenis !== '/' || semuaPerintah !== null) return
    let batal = false
    void window.fungu.pemicu
      .perintah(nodeId)
      .then((d) => !batal && setSemuaPerintah(d))
      .catch(() => !batal && setSemuaPerintah([]))
    return () => {
      batal = true
    }
  }, [jenis, nodeId, semuaPerintah])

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

  const perintah = useMemo(
    () => (jenis === '/' ? saringPerintah(semuaPerintah ?? [], kueri) : []),
    [jenis, semuaPerintah, kueri]
  )
  const daftarBerkas = jenis === '@' && berkas !== null ? berkas.daftar : []
  const jumlah = jenis === '/' ? perintah.length : daftarBerkas.length
  const pilih = Math.min(pilihMentah, Math.max(jumlah - 1, 0))

  const keadaan: KeadaanPemicu | null =
    terbuka && pemicu !== null
      ? {
          pemicu,
          perintah,
          berkas: daftarBerkas,
          memuat: jenis === '/' ? semuaPerintah === null : berkas === null,
          catatan:
            jenis === '@' && kueri === ''
              ? 'Chat ini belum punya folder kerja, atau foldernya kosong.'
              : jenis === '/' && kueri === ''
                ? 'Claude CLI belum menjawab daftar perintah.'
                : null,
          pilih
        }
      : null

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
      const nama = keadaan.pemicu.jenis === '/' ? keadaan.perintah[i]?.nama : keadaan.berkas[i]
      if (nama === undefined) return
      const hasil = sisipkanPilihan(
        teks,
        keadaan.pemicu,
        kotak.current?.selectionStart ?? kursor,
        keadaan.pemicu.jenis === '@' ? sebutBerkas(nama) : nama
      )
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
