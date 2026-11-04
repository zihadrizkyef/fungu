import { useMemo, type JSX } from 'react'
import { WARNA_STATUS, type Kartu } from './pohon'
import { jalurKurva, susunTataLetak } from './tata-letak'

/** Ukuran kotak pratinjau di dalam kartu grup yang dilipat (mengikuti mockup). */
const LEBAR_MAKS = 212
const TINGGI_MAKS = 70

/** Gambar mini isi grup yang dilipat: "canvas di dalam canvas". Hanya baca, tanpa interaksi. */
export function PratinjauMini({ kartu }: { kartu: Kartu }): JSX.Element | null {
  const tata = useMemo(
    () => susunTataLetak([{ ...kartu, dilipat: false, anak: kartu.pratinjau }]),
    [kartu]
  )
  const warna = useMemo(() => {
    const peta = new Map<number, string>()
    const telusuri = (k: Kartu): void => {
      peta.set(k.node.id, k.node.jenis === 'chat' && k.status ? WARNA_STATUS[k.status] : k.warna)
      k.anak.forEach(telusuri)
    }
    telusuri({ ...kartu, anak: kartu.pratinjau })
    return peta
  }, [kartu])

  if (tata.lebar === 0 || tata.tinggi === 0) return null
  const skala = Math.min(LEBAR_MAKS / tata.lebar, TINGGI_MAKS / tata.tinggi)

  return (
    <svg
      width={tata.lebar * skala}
      height={tata.tinggi * skala}
      viewBox={`0 0 ${tata.lebar} ${tata.tinggi}`}
      aria-hidden="true"
    >
      {tata.sambungan.map(([a, b]) => (
        <path
          key={`${a}-${b}`}
          d={jalurKurva(tata.kotak.get(a)!, tata.kotak.get(b)!)}
          stroke="var(--edge)"
          strokeWidth={1 / skala}
          fill="none"
        />
      ))}
      {[...tata.kotak].map(([id, k]) => (
        <rect
          key={id}
          x={k.x}
          y={k.y + k.h * 0.3}
          width={k.w}
          height={k.h * 0.4}
          rx={k.h * 0.2}
          fill={warna.get(id) ?? 'var(--idle)'}
        />
      ))}
    </svg>
  )
}
