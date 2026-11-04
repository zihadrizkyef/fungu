/**
 * Contoh keluaran `opencode run --format json` (opencode v2.0.18). Bentuk `error` diambil dari
 * proses asli (sesi tidak ada, kode keluar 1); sisanya mengikuti ARSITEKTUR.md.
 */
export const BARIS_OC: Record<string, object> = {
  mulai: {
    type: 'step_start',
    timestamp: 1,
    sessionID: 'ses_abc',
    part: { type: 'step-start' }
  },
  teks: {
    type: 'text',
    timestamp: 2,
    sessionID: 'ses_abc',
    part: { type: 'text', text: 'Halo!', time: { start: 1, end: 2 } }
  },
  thinking: {
    type: 'reasoning',
    timestamp: 2,
    sessionID: 'ses_abc',
    part: { type: 'reasoning', text: 'hmm' }
  },
  tool: {
    type: 'tool_use',
    timestamp: 3,
    sessionID: 'ses_abc',
    part: {
      type: 'tool',
      id: 'call_1',
      tool: 'read',
      state: { status: 'completed', input: { filePath: 'a.txt' }, output: 'isi' }
    }
  },
  selesaiTool: {
    type: 'step_finish',
    timestamp: 4,
    sessionID: 'ses_abc',
    part: {
      type: 'step-finish',
      reason: 'tool-calls',
      cost: 0.01,
      tokens: { input: 10, output: 5, reasoning: 0, cache: { read: 0, write: 0 } }
    }
  },
  selesai: {
    type: 'step_finish',
    timestamp: 5,
    sessionID: 'ses_abc',
    part: {
      type: 'step-finish',
      reason: 'stop',
      cost: 0.02,
      tokens: { input: 20, output: 8, reasoning: 0, cache: { read: 0, write: 0 } }
    }
  },
  error: {
    type: 'error',
    timestamp: 1793760036010,
    sessionID: '',
    error: { type: 'unknown', message: 'Session not found' }
  }
}

export const ndjson = (...kunci: string[]): string =>
  kunci.map((k) => JSON.stringify(BARIS_OC[k])).join('\n') + '\n'
