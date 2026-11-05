/**
 * Uji cepat: apakah gateway yang dipakai sehari-hari (providers.cmd → KENARI_URL)
 * meneruskan `tools` di lane Anthropic dan lane OpenAI?
 *
 *   node scripts/spike-gateway/spike-kenari.mjs
 *
 * Kunci dibaca dari providers.cmd dan tidak pernah dicetak.
 */
import { readFileSync } from 'node:fs'

const BERKAS = 'C:/Users/LENOVO/AppData/Local/customairouter/claude/providers.cmd'
const isi = readFileSync(BERKAS, 'utf8')
const ambil = (nama) => {
  const m = isi.match(new RegExp(`set "${nama}=([^"]*)"`, 'i'))
  return m ? m[1].trim() : null
}

const url = ambil('KENARI_URL')
const kunci = ambil('ZIHAD_KEY')
const model = ambil('KENARI_MODELS').split(',')[0]

if (!url || !kunci) {
  console.log('[gagal] URL/kunci Kenari tidak terbaca')
  process.exit(1)
}
console.log(`[url] ${url} · model ${model} · kunci ${kunci.length} karakter`)

const ALAT_ANTROPIK = [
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
const PESAN = 'Baca berkas C:\\tmp\\hello.txt pakai alat baca_berkas, jangan menebak.'

const dasar = url.replace(/\/+$/, '')

// 1. Lane Anthropic
for (const jalur of ['/v1/messages']) {
  try {
    const r = await fetch(dasar + jalur, {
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
        tools: ALAT_ANTROPIK,
        messages: [{ role: 'user', content: PESAN }]
      })
    })
    const d = await r.json().catch(() => null)
    console.log(`\n[anthropic] ${jalur} -> ${r.status}`)
    console.log(
      JSON.stringify(
        {
          blok: Array.isArray(d?.content) ? d.content.map((b) => b.type) : null,
          alat: d?.content?.find?.((b) => b.type === 'tool_use')?.name ?? null,
          stop: d?.stop_reason ?? null,
          teks: typeof d?.content?.[0]?.text === 'string' ? d.content[0].text.slice(0, 120) : null,
          galat: r.ok ? null : JSON.stringify(d).slice(0, 200)
        },
        null,
        2
      )
    )
  } catch (e) {
    console.log(`[anthropic] ${jalur} -> gagal: ${e.message}`)
  }
}

// 2. Lane OpenAI
for (const jalur of ['/v1/chat/completions']) {
  try {
    const r = await fetch(dasar + jalur, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${kunci}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: PESAN }],
        tools: [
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
      })
    })
    const d = await r.json().catch(() => null)
    console.log(`\n[openai] ${jalur} -> ${r.status}`)
    console.log(
      JSON.stringify(
        {
          tool_calls: d?.choices?.[0]?.message?.tool_calls?.map((t) => t.function?.name) ?? null,
          finish: d?.choices?.[0]?.finish_reason ?? null,
          galat: r.ok ? null : JSON.stringify(d).slice(0, 200)
        },
        null,
        2
      )
    )
  } catch (e) {
    console.log(`[openai] ${jalur} -> gagal: ${e.message}`)
  }
}
