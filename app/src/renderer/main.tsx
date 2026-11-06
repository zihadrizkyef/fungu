import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { bacaTema, ikutiTemaSistem, terapkanTema } from './tema/pasang-tema'
import './tema/dasar.css'

// Pasang tema sebelum React menggambar, supaya tidak ada kedip putih (T-027).
terapkanTema(bacaTema())
ikutiTemaSistem()

const akar = document.getElementById('akar')
if (!akar) throw new Error('Elemen #akar tidak ditemukan di index.html')

createRoot(akar).render(
  <StrictMode>
    <App />
  </StrictMode>
)
