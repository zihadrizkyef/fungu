/**
 * Uji lane Anthropic Databyte yang "benar": `https://ai.databyte.co.id/anthropic`.
 * Dijalankan di Electron supaya kunci diambil dari simpanan Fungu (tidak dicetak).
 *
 *   cd app && npx electron ../scripts/spike-gateway/spike-databyte-anthropic.js
 */
'use strict'

const { app, safeStorage } = require('electron')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { DatabaseSync } = require('node:sqlite')

app.setName('fungu')

const DASAR = 'https://ai.databyte.co.id/anthropic'

const ALAT = [
  {
    name: 'baca_berkas',
    description: 'Baca isi satu berkas teks dari disk.',
    input_schema: {
      type: 'object',
      properties: { path: { type: 'string' } },
      required: ['path']
    }
  }
]
const PESAN = [{ role: 'user', content: 'Baca C:\\tmp\\hello.txt pakai alat baca_berkas.' }]

async function minta(kunci, model, denganAlat) {
  const r = await fetch(`${DASAR}/v1/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'anthropic-version': '2023-06-01',
      authorization: `Bearer ${kunci}`,
      'x-api-key': kunci
    },
    body: JSON.stringify({
      model,
      max_tokens: 512,
      messages: PESAN,
      ...(denganAlat ? { tools: ALAT } : {})
    })
  })
  const t = await r.text()
  let d = null
  try {
    d = JSON.parse(t)
  } catch {
    /* bukan JSON */
  }
  return {
    status: r.status,
    blok: Array.isArray(d?.content) ? d.content.map((b) => b.type) : null,
    alat: d?.content?.find?.((b) => b.type === 'tool_use')?.name ?? null,
    stop: d?.stop_reason ?? null,
    teks: typeof d?.content?.[0]?.text === 'string' ? d.content[0].text.slice(0, 110) : null,
    galat: r.ok ? null : t.slice(0, 240)
  }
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

  for (const model of ['MiniMax-M3', 'minimax/minimax-m3', 'deepseek/deepseek-v4.1-flash']) {
    for (const denganAlat of [false, true]) {
      try {
        console.log(`\n=== ${model} · tools=${denganAlat ? 'ya' : 'tidak'} ===`)
        console.log(JSON.stringify(await minta(kunci, model, denganAlat), null, 2))
      } catch (e) {
        console.log(`[gagal] ${e?.message ?? e}`)
      }
    }
  }

  for (const jalur of ['/v1/messages/count_tokens']) {
    const r = await fetch(`${DASAR}${jalur}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${kunci}`,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({ model: 'MiniMax-M3', messages: PESAN })
    })
    console.log(`\n[endpoint] ${jalur} -> ${r.status}`)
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
