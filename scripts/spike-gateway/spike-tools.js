/**
 * Spike lanjutan: apakah gateway Databyte benar-benar meneruskan `tools`
 * di lane Anthropic? Dijalankan di Electron supaya bisa membaca kunci tersimpan.
 *
 *   cd app && npx electron ../scripts/spike-gateway/spike-tools.js
 */
'use strict'

const { app, safeStorage } = require('electron')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { DatabaseSync } = require('node:sqlite')

app.setName('fungu')

const ALAT = [
  {
    name: 'baca_berkas',
    description: 'Baca isi satu berkas teks dari disk.',
    input_schema: {
      type: 'object',
      properties: { path: { type: 'string', description: 'Jalur berkas' } },
      required: ['path']
    }
  }
]

const PESAN = [
  {
    role: 'user',
    content: 'Baca berkas C:\\tmp\\hello.txt. Gunakan alat baca_berkas, jangan menebak.'
  }
]

async function kirim(dasar, kunci, model, { denganAlat }) {
  const minta = {
    model,
    max_tokens: 512,
    messages: PESAN,
    ...(denganAlat ? { tools: ALAT } : {})
  }
  const jawab = await fetch(`${dasar}/v1/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'anthropic-version': '2023-06-01',
      authorization: `Bearer ${kunci}`
    },
    body: JSON.stringify(minta)
  })
  const teks = await jawab.text()
  let data = null
  try {
    data = JSON.parse(teks)
  } catch {
    // bukan JSON
  }
  const blok = Array.isArray(data?.content) ? data.content.map((b) => b.type) : null
  return {
    status: jawab.status,
    blok,
    stop: data?.stop_reason ?? null,
    model: data?.model ?? null,
    cuplikan:
      typeof data?.content?.[0]?.text === 'string' ? data.content[0].text.slice(0, 160) : null,
    galat: jawab.ok ? null : teks.slice(0, 300)
  }
}

async function main() {
  const folder = app.getPath('userData')
  const db = new DatabaseSync(join(folder, 'fungu.db'), { readOnly: true })
  const p = db
    .prepare('SELECT base_url, ref_kunci FROM provider WHERE jenis = ? LIMIT 1')
    .get('openai_compat')
  db.close()

  const mentah = JSON.parse(readFileSync(join(folder, 'rahasia.bin'), 'utf8')).kunci[p.ref_kunci]
  const kunci = safeStorage.decryptString(Buffer.from(mentah, 'base64'))
  const dasar = p.base_url
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/v1$/i, '')

  for (const model of ['anthropic/claude-sonnet-5.5', 'deepseek/deepseek-v4.1-flash']) {
    for (const denganAlat of [false, true]) {
      const label = `${model} · tools=${denganAlat ? 'ya' : 'tidak'}`
      try {
        console.log(`\n=== ${label} ===`)
        console.log(JSON.stringify(await kirim(dasar, kunci, model, { denganAlat }), null, 2))
      } catch (e) {
        console.log(`[gagal] ${e?.message ?? e}`)
      }
    }
  }

  // Apakah endpoint pendukung ada?
  for (const jalur of ['/v1/messages/count_tokens', '/v1/models']) {
    try {
      const r = await fetch(`${dasar}${jalur}`, {
        method: jalur.includes('count') ? 'POST' : 'GET',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${kunci}`,
          'anthropic-version': '2023-06-01'
        },
        body: jalur.includes('count') ? JSON.stringify({ model: 'anthropic/claude-sonnet-5.5', messages: PESAN }) : undefined
      })
      console.log(`[endpoint] ${jalur} -> ${r.status}`)
    } catch (e) {
      console.log(`[endpoint] ${jalur} -> gagal: ${e?.message ?? e}`)
    }
  }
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
