import type { JSX } from 'react'
import type { TataLetak } from './tata-letak'
import { jalurKurva } from './tata-letak'

/** Lapisan SVG berisi kurva + mata panah dari induk ke anak, di bawah kartu. */
export function GarisSambung({ tata }: { tata: TataLetak }): JSX.Element {
  return (
    <svg className="kan-garis" width="1" height="1">
      <defs>
        <marker
          id="kan-panah"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <path d="M0,0 L10,5 L0,10 z" fill="var(--edge)" stroke="none" />
        </marker>
      </defs>
      {tata.sambungan.map(([induk, anak]) => {
        const a = tata.kotak.get(induk)
        const b = tata.kotak.get(anak)
        if (!a || !b) return null
        return (
          <path
            key={`${induk}-${anak}`}
            // Lewat style supaya bentuk garis ikut bergeser halus (transisi `d` di CSS).
            style={{ d: `path("${jalurKurva(a, b)}")` }}
            markerEnd="url(#kan-panah)"
          />
        )
      })}
    </svg>
  )
}
