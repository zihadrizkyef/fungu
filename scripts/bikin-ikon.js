// Bikin ikon Fungu: render design/ikon/fungu-ikon.svg ke PNG berbagai ukuran + app/build/icon.ico.
// Cara jalan (dari root repo): app/node_modules/.bin/electron scripts/bikin-ikon.js
const { app, BrowserWindow } = require('electron')
const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const svg = fs.readFileSync(path.join(root, 'design/ikon/fungu-ikon.svg'), 'utf8')
const ukuranIco = [16, 24, 32, 48, 64, 128, 256]
const ukuranPratinjau = [16, 32, 48, 128, 256]
const keluar = path.join(root, 'app/build')

let jendela
async function render(ukuran) {
  // Gambar SVG ke canvas pada ukuran target (penghalusan browser), lalu ambil PNG-nya.
  const b64 = await jendela.webContents.executeJavaScript(`new Promise((ok) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = ${ukuran}
      c.getContext('2d').drawImage(img, 0, 0, ${ukuran}, ${ukuran})
      ok(c.toDataURL('image/png').split(',')[1])
    }
    img.src = 'data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}'
  })`)
  return Buffer.from(b64, 'base64')
}

function bungkusIco(daftar) {
  const kepala = Buffer.alloc(6)
  kepala.writeUInt16LE(1, 2)
  kepala.writeUInt16LE(daftar.length, 4)
  const entri = []
  let offset = 6 + 16 * daftar.length
  for (const { ukuran, png } of daftar) {
    const e = Buffer.alloc(16)
    e[0] = ukuran >= 256 ? 0 : ukuran
    e[1] = ukuran >= 256 ? 0 : ukuran
    e.writeUInt16LE(1, 4)
    e.writeUInt16LE(32, 6)
    e.writeUInt32LE(png.length, 8)
    e.writeUInt32LE(offset, 12)
    offset += png.length
    entri.push(e)
  }
  return Buffer.concat([kepala, ...entri, ...daftar.map((d) => d.png)])
}

app.whenReady().then(async () => {
  jendela = new BrowserWindow({ show: false })
  await jendela.loadURL('about:blank')
  fs.mkdirSync(keluar, { recursive: true })
  const hasil = []
  for (const u of ukuranIco) hasil.push({ ukuran: u, png: await render(u) })
  fs.writeFileSync(path.join(keluar, 'icon.ico'), bungkusIco(hasil))
  fs.writeFileSync(path.join(keluar, 'icon.png'), await render(512))
  for (const u of ukuranPratinjau) fs.writeFileSync(path.join(root, `design/ikon/pratinjau-${u}.png`), hasil.find((h) => h.ukuran === u).png)
  console.log('ikon selesai')
  app.quit()
})
