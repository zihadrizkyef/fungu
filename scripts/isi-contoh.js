// Isi data contoh ke database Fungu supaya kanvas bisa dicoba tampilannya.
// Pakai:  node scripts/isi-contoh.js          → isi pohon contoh
//         node scripts/isi-contoh.js --bersih → hapus data contoh
//
// Tutup aplikasi Fungu dulu sebelum menjalankan ini.
// ID node yang dibuat dicatat di samping database (contoh.json) supaya bisa dibersihkan.
//
// Lokasi DB: aplikasi terpakai → %APPDATA%/fungu/fungu.db.
// Saat dev lewat binary Electron mentah, namanya %APPDATA%/Electron/fungu.db.

const { DatabaseSync } = require('node:sqlite')
const fs = require('node:fs')
const path = require('node:path')

const kandidat = [
  path.join(process.env.APPDATA, 'fungu', 'fungu.db'),
  path.join(process.env.APPDATA, 'Electron', 'fungu.db')
]
const berkasDb = kandidat.find((p) => fs.existsSync(p))

if (!berkasDb) {
  console.error('Database belum ada. Jalankan aplikasi Fungu sekali dulu.')
  process.exit(1)
}
const berkasCatatan = path.join(path.dirname(berkasDb), 'contoh.json')
console.log('Memakai database:', berkasDb)

const db = new DatabaseSync(berkasDb)

function bersihkan() {
  if (!fs.existsSync(berkasCatatan)) {
    console.log('Tidak ada catatan data contoh. Tidak ada yang dihapus.')
    return
  }
  const catatan = JSON.parse(fs.readFileSync(berkasCatatan, 'utf8'))
  const hapus = db.prepare('DELETE FROM node WHERE id = ?')
  for (const id of catatan.node_ids) hapus.run(id)
  db.prepare(
    'DELETE FROM provider WHERE id = ? AND NOT EXISTS (SELECT 1 FROM sesi WHERE provider_id = provider.id)'
  ).run(catatan.provider_id)
  fs.unlinkSync(berkasCatatan)
  console.log(`Data contoh dihapus (${catatan.node_ids.length} node).`)
}

function isi() {
  if (fs.existsSync(berkasCatatan)) {
    console.error('Data contoh masih ada. Jalankan --bersih dulu.')
    process.exit(1)
  }

  const provider = db
    .prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude (langganan)', 'cli_claude')")
    .run()

  const buat = db.prepare(
    'INSERT INTO node (parent_id, jenis, nama, ikon, warna, bintang, urutan) VALUES (?, ?, ?, ?, ?, ?, ?)'
  )
  const nodeIds = []
  const node = (parent_id, jenis, nama, ikon, warna, bintang, urutan) => {
    const { lastInsertRowid: id } = buat.run(parent_id, jenis, nama, ikon, warna, bintang, urutan)
    nodeIds.push(id)
    return id
  }

  // Struktur mirip mockup: Second Brain → 3 cabang.
  const sb = node(null, 'grup', 'Second Brain', '🧠', '#d39b4a', 0, 0)
  const kantor = node(sb, 'grup', 'Kerjaan Kantor', '🏢', '#c9b84a', 0, 0)
  const olsera = node(kantor, 'grup', 'Olsera POS', '🛒', '#7c6cf0', 1, 0)
  const sera = node(kantor, 'grup', 'Sera-App', '📋', null, 0, 1)
  const rumah = node(sb, 'grup', 'Kerjaan Rumah', '🏠', '#c9b84a', 0, 1)
  const side = node(sb, 'grup', 'Side project', '🧪', '#d6457a', 0, 2)
  const fungu = node(side, 'grup', 'Fungu', '🍄', '#d6457a', 1, 0)

  const chats = [
    [olsera, 'Diskon bertingkat', 'butuh_kamu', 'Boleh aku jalankan migrasi tabel discount_tiers?'],
    [olsera, 'Refactor keranjang', 'jalan', 'Memecah CartService jadi 3 bagian kecil…'],
    [olsera, 'Struk thermal 58mm', 'beres', 'Selesai. Lebar struk sudah pas di 58mm.'],
    [sera, 'Login SSO gagal', 'kendala', 'Kuota habis. Lanjut lagi jam 14.20.'],
    [sera, 'Rapikan backlog', 'beres', '12 task lama sudah diarsipkan.'],
    [rumah, 'Jadwal lampu teras', 'nunggu', 'Cron belum dites.'],
    [rumah, 'Notif pintu ke HP', 'jalan', 'Lagi pasang integrasi Telegram…'],
    [fungu, 'Mockup node tree', 'jalan', 'Bikin kanvas seperti Obsidian…']
  ]
  const sesi = db.prepare(
    'INSERT INTO sesi (node_id, provider_id, status, ringkasan) VALUES (?, ?, ?, ?)'
  )
  chats.forEach(([induk, nama, status, ringkasan], i) => {
    const id = node(induk, 'chat', nama, null, null, 0, i)
    sesi.run(id, provider.lastInsertRowid, status, ringkasan)
  })

  fs.writeFileSync(berkasCatatan, JSON.stringify({ node_ids: nodeIds, provider_id: provider.lastInsertRowid }))
  console.log(`Data contoh dibuat: ${nodeIds.length} node.`)
}

if (process.argv.includes('--bersih')) bersihkan()
else isi()

db.close()
