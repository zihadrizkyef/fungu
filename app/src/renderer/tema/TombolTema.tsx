import { useEffect, useState, type JSX } from 'react'
import { bacaTema, simpanTema, terapkanTema } from './pasang-tema'
import { judulTema, labelTema, temaBerikut, type Tema } from './tema'

/** Tombol gelap/terang. Pilihan disimpan di perangkat ini (T-027). */
export function TombolTema(): JSX.Element {
  const [tema, setTema] = useState<Tema>(() => bacaTema())

  useEffect(() => {
    terapkanTema(tema)
    simpanTema(tema)
  }, [tema])

  return (
    <button
      type="button"
      className="kan-alat-tombol"
      title={judulTema(tema)}
      onClick={() => setTema(temaBerikut(tema))}
    >
      {labelTema(tema)}
    </button>
  )
}
