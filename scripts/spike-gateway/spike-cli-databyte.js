/**
 * Uji ujung-ke-ujung: Claude CLI diarahkan ke `https://ai.databyte.co.id/anthropic`
 * dengan model Databyte, lalu diminta membaca berkas lewat tool `Read`.
 *
 *   cd app && npx electron ../scripts/spike-gateway/spike-cli-databyte.js
 */
'use strict'

const { app, safeStorage } = require('electron')
const { spawn } = require('node:child_process')
const { readFileSync, writeFileSync, mkdtempSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { DatabaseSync } = require('node:sqlite')

app.setName('fungu')

const DASAR = 'https://ai.databyte.co.id/anthropic'
const MODEL = 'MiniMax-M3'
const RAHASIA = 'RAHASIA-CLI-9931'

function jalankan(args, env, cwd) {
  return new Promise((selesai) => {
    const anak = spawn('claude', args, { cwd, env, windowsHide: true })
    let keluar = ''
    let galat = ''
    const t = setTimeout(() => anak.kill(), 180_000)
    anak.stdout.setEncoding('utf8')
    anak.stderr.setEncoding('utf8')
    anak.stdout.on('data', (x) => (keluar += x))
    anak.stderr.on('data', (x) => (galat += x))
    anak.on('close', (kode) => {
      clearTimeout(t)
      selesai({ kode, keluar, galat })
    })
    anak.on('error', (e) => {
      clearTimeout(t)
      selesai({ kode: null, keluar, galat: e.message })
    })
  })
}

async function main() {
  const folder = app.getPath('userData')
  const db = new DatabaseSync(join(folder, 'fungu.db'), { readOnly: true })
  const p = db
    .prepare('SELECT ref_kunci FROM provider WHERE jenis = ? LIMIT 1')
    .get('openai_compat')
  db.close()
  const mentah = JSON.parse(readFileSync(join(folder, 'rahasia.bin'), 'utf8')).kunci[p.ref_kunci]
  const kunci = safeStorage.decryptString(Buffer.from(mentah, 'base64'))

  const env = {
    ...process.env,
    ANTHROPIC_BASE_URL: DASAR,
    ANTHROPIC_AUTH_TOKEN: kunci,
    ANTHROPIC_MODEL: MODEL,
    ANTHROPIC_SMALL_FAST_MODEL: MODEL,
    ANTHROPIC_DEFAULT_SONNET_MODEL: MODEL,
    ANTHROPIC_DEFAULT_OPUS_MODEL: MODEL,
    ANTHROPIC_DEFAULT_HAIKU_MODEL: MODEL,
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    DISABLE_TELEMETRY: '1',
    DISABLE_ERROR_REPORTING: '1',
    DISABLE_AUTOUPDATER: '1'
  }
  delete env.ANTHROPIC_API_KEY

  const kerja = mkdtempSync(join(tmpdir(), 'fungu-cli-'))
  writeFileSync(join(kerja, 'hello.txt'), RAHASIA)

  const hasil = await jalankan(
    [
      '-p',
      'Baca hello.txt di folder ini lalu sebutkan isinya persis.',
      '--model',
      MODEL,
      '--allowedTools',
      'Read',
      '--output-format',
      'json'
    ],
    env,
    kerja
  )

  let d = null
  try {
    d = JSON.parse(hasil.keluar.trim().split('\n').pop())
  } catch {
    /* bukan JSON */
  }
  console.log(
    JSON.stringify(
      {
        kode: hasil.kode,
        hasil: typeof d?.result === 'string' ? d.result.slice(0, 200) : null,
        is_error: d?.is_error ?? null,
        giliran: d?.num_turns ?? null,
        alat_dipakai: hasil.keluar.includes(RAHASIA),
        galat: hasil.galat.trim().slice(0, 300) || null
      },
      null,
      2
    )
  )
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
