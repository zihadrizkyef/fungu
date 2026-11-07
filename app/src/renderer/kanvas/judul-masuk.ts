/** Animasi judul chat yang baru datang (T-098), dipakai kartu kanvas dan kepala panel chat. */
import { useEffect, useRef, useState } from 'react'
import { namaMasihBawaan } from '@shared/konstanta'

/** Nama berganti dari nama bawaan ("Chat baru") ke judul: saatnya animasi masuk. */
export const judulBaruDatang = (lama: string | null, baru: string | null): boolean =>
  lama !== null && baru !== null && lama !== baru && namaMasihBawaan(lama) && !namaMasihBawaan(baru)

/**
 * True setelah nama berganti dari nama bawaan ke judul (judul otomatis Claude atau ganti nama
 * pertama), supaya nama baru masuk dengan animasi. Nama yang sudah ada saat komponen muncul tidak.
 * `nama` null = bukan chat, tidak pernah dianimasikan.
 */
export function useJudulMasuk(nama: string | null): boolean {
  const sebelum = useRef(nama)
  const [masuk, setMasuk] = useState(false)
  useEffect(() => {
    const lama = sebelum.current
    sebelum.current = nama
    if (judulBaruDatang(lama, nama)) setMasuk(true)
  }, [nama])
  return masuk && nama !== null && !namaMasihBawaan(nama)
}
