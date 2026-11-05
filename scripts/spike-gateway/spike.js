/**
 * Spike: apakah Claude CLI bisa diarahkan ke gateway Databyte (lane Anthropic)?
 *
 * Dijalankan lewat Electron supaya bisa membaca kunci API dari simpanan yang sama
 * dengan aplikasi (safeStorage/DPAPI). Kunci tidak pernah dicetak ke layar.
 *
 *   cd app && npx electron ../scripts/spike-gateway/spike.js
 */
'use strict'

const { app, safeStorage } = require('electron')
const { spawn } = require('node:child_process')
const { existsSync, readFileSync, writeFileSync, mkdtempSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { DatabaseSync } = require('node:sqlite')

// Nama aplikasi = nama folder data Fungu (`%APPDATA%\fungu`).
app.setName('fungu')

const BATAS_WAKTU = 180_000
const RAHASIA_BERKAS = 'RAHASIA-SPIKE-4821'

function bacaBerkasKunci(jalur) {
  try {
    const data = JSON.parse(readFileSync(jalur, 'utf8'))
    return typeof data?.kunci === 'object' && data.kunci !== null ? data.kunci : {}
  } catch {
    return {}
  }
}

/** Base URL gateway: buang bagian OpenAI (`/chat/completions`, `/v1`) — CLI menambah `/v1/messages`. */
function dasarAntropik(baseUrl) {
  return baseUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/v1$/i, '')
    .replace(/\/+$/, '')
}

function jalankan(args, { cwd, env }) {
  return new Promise((selesai) => {
    const anak = spawn('claude', args, { cwd, env, windowsHide: true })
    let keluar = ''
    let galat = ''
    const pengatur = setTimeout(() => anak.kill(), BATAS_WAKTU)
    anak.stdout.setEncoding('utf8')
    anak.stderr.setEncoding('utf8')
    anak.stdout.on('data', (t) => {
      keluar += t
    })
    anak.stderr.on('data', (t) => {
      galat += t
    })
    anak.on('error', (e) => {
      clearTimeout(pengatur)
      selesai({ kode: null, keluar, galat: `spawn gagal: ${e.message}` })
    })
    anak.on('close', (kode) => {
      clearTimeout(pengatur)
      selesai({ kode, keluar, galat })
    })
  })
}

function ringkas(hasil) {
  let data = null
  try {
    data = JSON.parse(hasil.keluar.trim().split('\n').pop())
  } catch {
    // bukan JSON, biarkan null
  }
  return {
    kode: hasil.kode,
    galat: hasil.galat.trim().slice(0, 500) || null,
    hasil: typeof data?.result === 'string' ? data.result.slice(0, 300) : null,
    error: data?.is_error ?? null,
    model: data?.model ?? null,
    giliran: data?.num_turns ?? null,
    biaya: data?.total_cost_usd ?? null
  }
}

async function main() {
  const folderData = app.getPath('userData')
  console.log(`[data] ${folderData}`)

  if (!safeStorage.isEncryptionAvailable()) {
    console.log('[gagal] safeStorage tidak tersedia; kunci tidak bisa dibaca')
    return
  }

  const db = new DatabaseSync(join(folderData, 'fungu.db'), { readOnly: true })
  const provider = db
    .prepare('SELECT id, nama, jenis, base_url, ref_kunci FROM provider WHERE jenis = ? LIMIT 1')
    .get('openai_compat')
  db.close()

  if (!provider) {
    console.log('[gagal] tidak ada provider openai_compat di database')
    return
  }
  console.log(`[provider] ${provider.nama} · ${provider.base_url}`)

  const mentah = bacaBerkasKunci(join(folderData, 'rahasia.bin'))[provider.ref_kunci]
  let kunci = null
  try {
    kunci = mentah ? safeStorage.decryptString(Buffer.from(mentah, 'base64')) : null
  } catch {
    kunci = null
  }
  if (!kunci) {
    console.log('[gagal] kunci API tidak bisa dibaca dari simpanan')
    return
  }
  console.log(`[kunci] terbaca (${kunci.length} karakter, tidak dicetak)`)

  const dasar = dasarAntropik(provider.base_url)
  console.log(`[base] ${dasar}`)

  const env = {
    ...process.env,
    ANTHROPIC_BASE_URL: dasar,
    ANTHROPIC_AUTH_TOKEN: kunci,
    ANTHROPIC_DEFAULT_HAIKU_MODEL: 'anthropic/claude-haiku-5.5',
    ANTHROPIC_DEFAULT_SONNET_MODEL: 'anthropic/claude-sonnet-5.5',
    ANTHROPIC_DEFAULT_OPUS_MODEL: 'anthropic/claude-opus-5.5',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    DISABLE_TELEMETRY: '1',
    DISABLE_ERROR_REPORTING: '1',
    DISABLE_AUTOUPDATER: '1'
  }
  delete env.ANTHROPIC_API_KEY

  const uji = async (judul, args, opsi = {}) => {
    const hasil = await jalankan(args, { cwd: opsi.cwd, env })
    console.log(`\n=== ${judul} ===`)
    console.log(JSON.stringify(ringkas(hasil), null, 2))
    return hasil
  }

  // 1. Lane Anthropic dengan model Claude.
  await uji('1. claude-sonnet via gateway', [
    '-p',
    'Balas satu kata: OK',
    '--model',
    'anthropic/claude-sonnet-5.5',
    '--output-format',
    'json'
  ])

  // 2. Model non-Claude di lane yang sama.
  await uji('2. deepseek via gateway', [
    '-p',
    'Balas satu kata: OK',
    '--model',
    'deepseek/deepseek-v4.1-flash',
    '--output-format',
    'json'
  ])

  // 3. Tool-use: apakah model bisa membaca berkas lewat tool bawaan CLI.
  const folder = mkdtempSync(join(tmpdir(), 'fungu-spike-'))
  writeFileSync(join(folder, 'hello.txt'), RAHASIA_BERKAS)
  for (const [nama, model] of [
    ['3a. tool Read · claude-sonnet', 'anthropic/claude-sonnet-5.5'],
    ['3b. tool Read · deepseek', 'deepseek/deepseek-v4.1-flash']
  ]) {
    const hasil = await uji(
      nama,
      [
        '-p',
        'Baca berkas hello.txt di folder ini, lalu sebutkan isinya persis.',
        '--model',
        model,
        '--allowedTools',
        'Read',
        '--output-format',
        'json'
      ],
      { cwd: folder }
    )
    console.log(
      `[tool] memakai alat: ${hasil.keluar.includes(RAHASIA_BERKAS) ? 'YA' : 'TIDAK'}`
    )
  }

  // 4. Effort: diteruskan, diabaikan, atau ditolak.
  await uji('4a. effort max · deepseek', [
    '-p',
    'Balas satu kata: OK',
    '--model',
    'deepseek/deepseek-v4.1-flash',
    '--effort',
    'max',
    '--output-format',
    'json'
  ])
  await uji('4b. effort low · claude-sonnet', [
    '-p',
    'Balas satu kata: OK',
    '--model',
    'anthropic/claude-sonnet-5.5',
    '--effort',
    'low',
    '--output-format',
    'json'
  ])
}

app.whenReady().then(async () => {
  try {
    await main()
  } catch (e) {
    console.log(`[gagal] ${e?.message ?? e}`)
  } finally {
    app.exit(0)
  }
})
