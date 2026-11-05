import type { JSX } from 'react'

/** Keadaan saringan kanvas (T-026). Semua mati secara bawaan. */
export interface Saringan {
  fokus: boolean
  beres: boolean
  perlu: boolean
}

export const SARINGAN_AWAL: Saringan = { fokus: false, beres: false, perlu: false }

interface Props {
  nilai: Saringan
  /** Jumlah chat `butuh_kamu` yang belum diarsip. */
  butuhKamu: number
  onUbah: (baru: Saringan) => void
  /** Buka pencarian cepat (Ctrl K, T-052). */
  onCari: () => void
}

/** Tiga chip saringan di bawah breadcrumb: fokus hari ini, tampilkan beres, butuh kamu. */
export function SaringanKanvas({ nilai, butuhKamu, onUbah, onCari }: Props): JSX.Element {
  const chip = (kunci: keyof Saringan, label: string, tambahan = ''): JSX.Element => (
    <button
      key={kunci}
      type="button"
      className={`kan-chip${nilai[kunci] ? ' aktif' : ''}${tambahan}`}
      aria-pressed={nilai[kunci]}
      onClick={() => onUbah({ ...nilai, [kunci]: !nilai[kunci] })}
    >
      {label}
    </button>
  )
  return (
    <div className="kan-saringan">
      <button
        type="button"
        className="kan-chip"
        onClick={onCari}
        title="Cari grup, chat, dan isi percakapan"
      >
        🔍 Cari <kbd>Ctrl K</kbd>
      </button>
      {chip('fokus', '⭐ Fokus hari ini')}
      {chip('beres', '✓ Tampilkan yang beres')}
      {chip(
        'perlu',
        `🙋 ${butuhKamu.toLocaleString('id-ID')} butuh kamu`,
        ` kan-chip-butuh${butuhKamu ? '' : ' nol'}`
      )}
    </div>
  )
}
