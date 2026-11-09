import type { JSX } from 'react'

/** Ikon garis kecil untuk aksi di kartu node (T-090). Warna mengikuti teks sekitarnya. */
const BENTUK = {
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  node: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <path d="M7 11v5a3 3 0 0 0 3 3h3" />
      <rect x="14" y="14" width="7" height="7" rx="2" />
    </>
  ),
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  fokus: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
    </>
  ),
  beres: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  hapus: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  bintang: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
  pindah: <path d="M5 12h14M13 6l6 6-6 6" />,
  lipat: <path d="M6 9l6 6 6-6" />,
  pensil: <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />,
  arsip: (
    <>
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v11h14V8M10 12h4" />
    </>
  ),
  tutup: <path d="M6 6l12 12M18 6L6 18" />
} as const

export type NamaIkonKartu = keyof typeof BENTUK

export function IkonKartu({ nama }: { nama: NamaIkonKartu }): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {BENTUK[nama]}
    </svg>
  )
}
