/**
 * Spike terakhir: apakah lane OpenAI (`/chat/completions`) menerima `tools`
 * dan mengembalikan `tool_calls`? Ini yang dipakai adapter openai_compat.
 *
 *   cd app && npx electron ../scripts/spike-gateway/spike-openai.js
 */
'use strict'

const { app, safeStorage } = require('electron')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { DatabaseSync } = require('node:sqlite')

app.setName('fungu')

const ALAT = [
  {
    type: 'function',
    function: {
      name: 'baca_berkas',
      description: 'Baca isi satu berkas teks dari disk.',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string' } },
        required: ['path']
      }
    }
  }
]

async function main() {
  const folder = app.getPath('userData')
  const db = new DatabaseSync(join(folder, 'fungu.db'), { readOnly: true })
  const p = db
    .prepare('SELECT base_url, ref_kunci FROM provider WHERE jenis = ? LIMIT 1')
    .get('openai_compat')
  db.close()

  const mentah = JSON.parse(readFileSync(join(folder, 'rahasia.bin'), 'utf8')).kunci[p.ref_kunci]
  const kunci = safeStorage.decryptString(Buffer.from(mentah, 'base64'))
  const dasar = p.base_url.trim().replace(/\/+$/, '')

  for (const model of ['anthropic/claude-sonnet-5.5', 'deepseek/deepseek-v4.1-flash']) {
    for (const denganAlat of [true]) {
      const r = await fetch(dasar, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${kunci}` },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'user',
              content: 'Baca berkas C:\\tmp\\hello.txt pakai alat baca_berkas, jangan menebak.'
            }
          ],
          ...(denganAlat ? { tools: ALAT } : {})
        })
      })
      const data = await r.json().catch(() => null)
      const pesan = data?.choices?.[0]?.message
      console.log(`\n=== ${model} · tools=${denganAlat ? 'ya' : 'tidak'} ===`)
      console.log(
        JSON.stringify(
          {
            status: r.status,
            tool_calls: pesan?.tool_calls?.map((t) => t.function?.name) ?? null,
            finish: data?.choices?.[0]?.finish_reason ?? null,
            teks: typeof pesan?.content === 'string' ? pesan.content.slice(0, 160) : null,
            galat: r.ok ? null : JSON.stringify(data).slice(0, 300)
          },
          null,
          2
        )
      )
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
