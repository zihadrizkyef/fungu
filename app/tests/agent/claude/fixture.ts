/** Contoh keluaran stream-json (bentuk mengikuti claude 2.1.x), dipakai test parser dan adapter. */
export const BARIS_FIXTURE: Record<string, object> = {
  init: {
    type: 'system',
    subtype: 'init',
    session_id: 'ses-abc',
    model: 'claude-sonnet-5-5',
    tools: ['Read']
  },
  delta: {
    type: 'stream_event',
    session_id: 'ses-abc',
    event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Ha' } }
  },
  teks: {
    type: 'assistant',
    session_id: 'ses-abc',
    message: { role: 'assistant', content: [{ type: 'text', text: 'Halo!' }] }
  },
  thinking: {
    type: 'assistant',
    session_id: 'ses-abc',
    message: { role: 'assistant', content: [{ type: 'thinking', thinking: 'hmm' }] }
  },
  toolUse: {
    type: 'assistant',
    session_id: 'ses-abc',
    message: {
      role: 'assistant',
      content: [
        { type: 'text', text: 'Saya baca file.' },
        { type: 'tool_use', id: 'toolu_1', name: 'Read', input: { file_path: 'a.ts' } }
      ]
    }
  },
  toolResult: {
    type: 'user',
    session_id: 'ses-abc',
    message: {
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: 'isi' }]
    }
  },
  subagent: {
    type: 'assistant',
    session_id: 'ses-abc',
    parent_tool_use_id: 'toolu_9',
    message: { role: 'assistant', content: [{ type: 'text', text: 'dari subagent' }] }
  },
  kuota: { type: 'rate_limit_event', rate_limit_info: { status: 'allowed' } },
  hasil: {
    type: 'result',
    subtype: 'success',
    is_error: false,
    session_id: 'ses-abc',
    total_cost_usd: 0.01
  }
}

export const ndjson = (...kunci: string[]): string =>
  kunci.map((k) => JSON.stringify(BARIS_FIXTURE[k])).join('\n') + '\n'
