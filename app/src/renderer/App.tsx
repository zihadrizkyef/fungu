import type { JSX } from 'react'
import './App.css'

/**
 * Layar sementara sampai kanvas node tree ada (T-020).
 * Isinya hanya membuktikan bahwa renderer, preload, dan main sudah tersambung.
 */
export default function App(): JSX.Element {
  const { namaApp, platform, versiElectron } = window.fungu

  return (
    <main className="pembuka">
      <section className="kartu">
        <span className="tanda">🌱</span>
        <h1>{namaApp}</h1>
        <p>Kerangka aplikasi siap. Kanvas node tree menyusul.</p>
        <p className="rincian">
          Electron {versiElectron} · {platform}
        </p>
      </section>
    </main>
  )
}
