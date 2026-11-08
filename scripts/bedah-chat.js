// Bedah chat: baca riwayat dan status satu chat dari database Fungu (read-only) untuk debugging.
// Aplikasi boleh tetap jalan: yang dibaca salinan DB (+ -wal/-shm) di folder sementara, DB asli tidak disentuh.
//
// Pakai:
//   node scripts/bedah-chat.js 42                 chat dengan node id 42
//   node scripts/bedah-chat.js "judul chat"       cari berdasarkan potongan nama (kalau cocok banyak, ditampilkan daftarnya)
//   node scripts/bedah-chat.js --terakhir         chat yang paling baru aktif
//   node scripts/bedah-chat.js --daftar [N]       N chat terakhir aktif (bawaan 15) beserta id-nya
//   node scripts/bedah-chat.js --log [N]          N entri log proses utama terakhir (bawaan 80), dari %APPDATA%\fungu\logs
//   node scripts/bedah-chat.js --ui [N]           N jejak UI terakhir (toast, klik tombol, aksi ditolak; T-111), bawaan 40
// Opsi:
//   --akhir N     tampilkan N event terakhir (bawaan 60)
//   --semua       tampilkan semua event
//   --panjang N   potong isi tiap event di N karakter (bawaan 400)
//   --mentah      tampilkan JSON asli tiap event, tanpa diringkas
//   --db <jalur>  pakai berkas fungu.db lain (bawaan: %APPDATA%\fungu\fungu.db)
//
// Catatan: isi chat bisa memuat data sensitif. Keluaran hanya untuk dibaca di sesi debug, jangan ditempel ke tempat lain.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')

const args = process.argv.slice(2)
const opsi = (nama, bawaan) => {
  const i = args.indexOf(nama)
  if (i < 0) return bawaan
  const nilai = args[i + 1]
  args.splice(i, 2)
  return nilai
}
const bendera = (nama) => {
  const i = args.indexOf(nama)
  if (i < 0) return false
  args.splice(i, 1)
  return true
}

const akhir = Number(opsi('--akhir', 60))
const panjang = Number(opsi('--panjang', 400))
const jalurDb =
  opsi('--db') || path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'fungu', 'fungu.db')
const semua = bendera('--semua')
const mentah = bendera('--mentah')
const terakhir = bendera('--terakhir')
const daftar = bendera('--daftar')
const modeLog = bendera('--log')
const modeUi = bendera('--ui')
const cari = args[0]

// Log proses utama (T-097): satu berkas per hari di folder `logs` sebelah fungu.db. Satu entri = baris berawalan
// waktu ISO + baris lanjutan berindentasi. Rahasia sudah disamarkan saat penulisan.
const folderLog = path.join(path.dirname(jalurDb), 'logs')
function entriLog() {
  if (!fs.existsSync(folderLog)) return []
  const entri = []
  const berkas = fs.readdirSync(folderLog).filter((n) => /^fungu-\d{4}-\d{2}-\d{2}\.log$/.test(n)).sort()
  for (const nama of berkas) {
    for (const baris of fs.readFileSync(path.join(folderLog, nama), 'utf8').split('\n')) {
      if (/^\d{4}-\d{2}-\d{2}T/.test(baris)) entri.push(baris)
      else if (baris && entri.length) entri[entri.length - 1] += `\n${baris}`
    }
  }
  return entri
}

// Jejak UI (T-111): renderer menulis `[INFO] ui  <aksi> …` atau `[INFO] ui chat #id  <aksi> …` ke log yang sama.
const jejakUi = (e) => /^\S+ \[INFO\] ui(?: chat #\d+)?  /.test(e)

if (modeUi) {
  const n = Number(args[0]) || 40
  const ui = entriLog().filter(jejakUi)
  console.log(ui.length ? `${Math.min(n, ui.length)} dari ${ui.length} jejak UI terakhir:
` : `Belum ada jejak UI di ${folderLog}`)
  for (const e of ui.slice(-n)) console.log(potongLog(e))
  process.exit(0)
}

if (modeLog) {
  const n = Number(args[0]) || 80
  const semuaEntri = entriLog()
  if (!semuaEntri.length) {
    console.log(`Belum ada log di ${folderLog}`)
  } else {
    console.log(`${Math.min(n, semuaEntri.length)} dari ${semuaEntri.length} entri log terakhir (${folderLog}):\n`)
    for (const e of semuaEntri.slice(-n)) console.log(potongLog(e))
  }
  process.exit(0)
}
function potongLog(e) {
  return e.length > panjang * 3 ? `${e.slice(0, panjang * 3)}… [+${e.length - panjang * 3}]` : e
}

if (!fs.existsSync(jalurDb)) {
  console.error(`DB tidak ditemukan: ${jalurDb}`)
  process.exit(1)
}

// Salin DB beserta -wal/-shm supaya data terbaru ikut terbaca tanpa mengunci DB asli.
const sementara = fs.mkdtempSync(path.join(os.tmpdir(), 'fungu-bedah-'))
const salinan = path.join(sementara, 'fungu.db')
for (const akhiran of ['', '-wal', '-shm']) {
  if (fs.existsSync(jalurDb + akhiran)) fs.copyFileSync(jalurDb + akhiran, salinan + akhiran)
}
const db = new DatabaseSync(salinan, { readOnly: false }) // buka biasa agar WAL terbaca; salinan ini boleh berubah
process.on('exit', () => {
  try {
    db.close()
    fs.rmSync(sementara, { recursive: true, force: true })
  } catch {
    // salinan sementara, aman ditinggal bila gagal dihapus
  }
})

// Ringkas isi event (JSON stream-json) jadi satu baris yang enak dibaca; bentuk tak dikenal ditampilkan mentah.
function ringkas(e) {
  let j
  try {
    j = JSON.parse(e.isi)
  } catch {
    return e.isi
  }
  const isi = j?.message?.content
  const bagian = Array.isArray(isi) ? isi : []
  if (e.jenis === 'teks') return bagian.filter((b) => b.type === 'text').map((b) => b.text).join(' ') || e.isi
  if (e.jenis === 'thinking') return bagian.filter((b) => b.type === 'thinking').map((b) => b.thinking).join(' ') || e.isi
  if (e.jenis === 'tool_use')
    return bagian.filter((b) => b.type === 'tool_use').map((b) => `${b.name} ${JSON.stringify(b.input)}`).join(' | ') || e.isi
  if (e.jenis === 'tool_result')
    return (
      bagian
        .filter((b) => b.type === 'tool_result')
        .map((b) => `${b.is_error ? '[GALAT] ' : ''}${typeof b.content === 'string' ? b.content : JSON.stringify(b.content)}`)
        .join(' | ') || e.isi
    )
  if (e.jenis === 'pesan_user') return typeof j.text === 'string' ? j.text : typeof isi === 'string' ? isi : e.isi
  if (e.jenis === 'hasil')
    return `subtype=${j.subtype ?? '-'} stop=${j.stop_reason ?? '-'} is_error=${j.is_error ?? '-'} biaya=$${j.total_cost_usd ?? '-'} ${j.result ? `hasil=${j.result}` : ''}`
  if (e.jenis === 'sistem') return `${j.subtype ?? ''} ${j.status ?? ''}`.trim() || e.isi
  return e.isi
}

const potong = (t, n) => (t.length > n ? `${t.slice(0, n)}… [+${t.length - n}]` : t)

function jalurNode(id) {
  const bagian = []
  let sekarang = id
  while (sekarang != null) {
    const n = db.prepare('SELECT nama, parent_id FROM node WHERE id = ?').get(sekarang)
    if (!n) break
    bagian.unshift(n.nama)
    sekarang = n.parent_id
  }
  return bagian.join(' › ')
}

const baris = (r) =>
  `#${String(r.id).padEnd(5)} ${(r.status || '(belum ada sesi)').padEnd(11)} ${String(r.aktif_terakhir || r.dibuat).padEnd(19)} ${jalurNode(r.id)}`
const SELECT_CHAT = `
  SELECT n.id, n.nama, n.dibuat, n.diarsip, s.status, s.aktif_terakhir
  FROM node n LEFT JOIN sesi s ON s.node_id = n.id
  WHERE n.jenis = 'chat'`

if (daftar) {
  const n = Number(args[0]) || 15
  const rows = db.prepare(`${SELECT_CHAT} ORDER BY COALESCE(s.aktif_terakhir, n.dibuat) DESC LIMIT ?`).all(n)
  console.log(`${rows.length} chat terakhir aktif:\n`)
  for (const r of rows) console.log(baris(r))
  process.exit(0)
}

let node
if (terakhir) {
  node = db.prepare(`${SELECT_CHAT} ORDER BY COALESCE(s.aktif_terakhir, n.dibuat) DESC LIMIT 1`).get()
} else if (cari && /^\d+$/.test(cari)) {
  node = db.prepare(`${SELECT_CHAT} AND n.id = ?`).get(Number(cari))
} else if (cari) {
  const rows = db.prepare(`${SELECT_CHAT} AND n.nama LIKE ? ORDER BY COALESCE(s.aktif_terakhir, n.dibuat) DESC`).all(`%${cari}%`)
  if (rows.length > 1) {
    console.log(`Nama "${cari}" cocok dengan ${rows.length} chat. Pilih salah satu id:\n`)
    for (const r of rows) console.log(baris(r))
    process.exit(0)
  }
  node = rows[0]
} else {
  console.error('Isi id chat, potongan nama, --terakhir, atau --daftar. Lihat komentar di baris atas skrip.')
  process.exit(1)
}
if (!node) {
  console.error('Chat tidak ditemukan.')
  process.exit(1)
}

const sesi = db.prepare('SELECT * FROM sesi WHERE node_id = ?').get(node.id)
const info = db.prepare('SELECT folder_kerja FROM node_folder WHERE node_id = ?').get(node.id)
console.log(`=== Chat #${node.id}: ${node.nama}${node.diarsip ? ' (diarsip)' : ''}`)
console.log(`Letak     : ${jalurNode(node.id)}`)
console.log(`Dibuat    : ${node.dibuat}`)
console.log(`Folder    : ${info?.folder_kerja ?? '(tidak ada)'}`)
if (!sesi) {
  console.log('Sesi      : belum ada (belum pernah kirim pesan)')
  process.exit(0)
}
const prov = db.prepare('SELECT nama, jenis FROM provider WHERE id = ?').get(sesi.provider_id)
console.log(`Sesi      : status=${sesi.status} · provider=${prov?.nama} (${prov?.jenis}) · model=${sesi.model ?? '-'} · effort=${sesi.effort ?? '-'}`)
console.log(`            mode_izin=${sesi.mode_izin} · engine_session_id=${sesi.engine_session_id ? 'ada' : 'kosong'} · biaya=$${sesi.biaya_usd} · aktif_terakhir=${sesi.aktif_terakhir}`)

const hitung = db.prepare('SELECT jenis, COUNT(*) AS n FROM event WHERE node_id = ? GROUP BY jenis ORDER BY n DESC').all(node.id)
console.log(`Event     : ${hitung.map((h) => `${h.jenis}=${h.n}`).join(', ') || '(kosong)'}`)

const galat = db.prepare("SELECT id, waktu, isi FROM event WHERE node_id = ? AND jenis = 'error' ORDER BY id").all(node.id)
if (galat.length) {
  console.log(`\n--- ${galat.length} event error ---`)
  for (const g of galat) console.log(`#${g.id} ${g.waktu}  ${potong(g.isi, 1200)}`)
}

const semuaLog = entriLog()
const punyaChat = (e) => e.includes(`chat #${node.id} `) || e.includes(`chat #${node.id}\n`)
const entriChat = semuaLog.filter((e) => punyaChat(e) && !jejakUi(e))
if (entriChat.length) {
  console.log(`\n--- ${entriChat.length} entri log proses utama untuk chat ini (10 terakhir) ---`)
  for (const e of entriChat.slice(-10)) console.log(potongLog(e))
}

// Jejak UI: milik chat ini, ditambah jejak tanpa id (mis. toast) supaya urutan kejadiannya utuh.
const uiChat = semuaLog.filter((e) => jejakUi(e) && (punyaChat(e) || !/ui chat #\d+/.test(e.split('\n')[0])))
if (uiChat.length) {
  console.log(`\n--- jejak UI chat ini + toast umum (15 terakhir dari ${uiChat.length}) ---`)
  for (const e of uiChat.slice(-15)) console.log(potongLog(e))
} else {
  console.log('\n--- jejak UI: belum ada (aplikasi belum dijalankan dengan T-111, atau belum ada aksi tercatat) ---')
}

const total = db.prepare('SELECT COUNT(*) AS n FROM event WHERE node_id = ?').get(node.id).n
const rows = semua
  ? db.prepare('SELECT * FROM event WHERE node_id = ? ORDER BY id').all(node.id)
  : db.prepare('SELECT * FROM (SELECT * FROM event WHERE node_id = ? ORDER BY id DESC LIMIT ?) ORDER BY id').all(node.id, akhir)
console.log(`\n--- ${rows.length} dari ${total} event${semua ? '' : ' terakhir'} ---`)
for (const e of rows) {
  console.log(`#${e.id} ${e.waktu} [${e.jenis}]${e.parent_tool_id ? ' (subagent)' : ''} ${potong((mentah ? e.isi : ringkas(e)).replace(/\s+/g, ' '), panjang)}`)
}
