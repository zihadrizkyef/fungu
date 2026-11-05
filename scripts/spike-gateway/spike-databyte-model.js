/**
 * Uji nama model di lane `https://ai.databyte.co.id/anthropic` (semua dengan `tools`).
 *
 *   cd app && npx electron ../scripts/spike-gateway/spike-databyte-model.js
 */
'use strict'

const { app, safeStorage } = require('electron')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { DatabaseSync } = require('node:sqlite')

app.setName('fungu')

const DASAR = 'https://ai.databyte.co.id/anthropic'
const MODEL = [
  'MiniMax-M3',
  'minimax-m3',
  'DeepSeek-V4.1-Flash',
  'deepseek-v4.1-flash',
  'Claude-Sonnet-5.5',
  'claude-sonnet-5.5',
  'Kimi-K3',
  'GLM-5.3-Flash'
]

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

async function main() {
  const folder = app.getPath('userData')
  const db = new DatabaseSync(join(folder, 'fungu.db'), { readOnly: true })
  const p = db
    .prepare('SELECT ref_kunci FROM provider WHERE jenis = ? LIMIT 1')
    .get('openai_compat')
  db.close()
  const mentah = JSON.parse(readFileSync(join(folder, 'rahasia.bin'), 'utf8')).kunci[p.ref_kunci]
  const kunci = safeStorage.decryptString(Buffer.from(mentah, 'base64'))

  for (const model of MODEL) {
    try {
      const r = await fetch(`${DASAR}/v1/messages`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'anthropic-version': '2023-06-01',
          authorization: `Bearer ${kunci}`
        },
        body: JSON.stringify({
          model,
          max_tokens: 256,
          tools: ALAT,
          messages: [{ role: 'user', content: 'Baca C:\\tmp\\hello.txt pakai alat baca_berkas.' }]
        })
      })
      const d = await r.json().catch(() => null)
      const blok = Array.isArray(d?.content) ? d.content.map((b) => b.type) : null
      console.log(
        `${model.padEnd(22)} ${r.status}  blok=${JSON.stringify(blok)}  alat=${
          d?.content?.find?.((b) => b.type === 'tool_use')?.name ?? '-'
        }`
      )
    } catch (e) {
      console.log(`${model.padEnd(22)} gagal: ${e?.message ?? e}`)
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
