/**
 * Contoh keluaran `commandcode -p --output-format json` (v1.47.0).
 * ASLI (direkam dari proses nyata, belum login): `mulai`, `turn`, `pesanMulai`, `modelMulai`,
 * `jejak`, `runError`, `runEndGalat`, `hasilGalat`.
 * BELUM DIVERIFIKASI dengan CLI asli (disusun dari ARSITEKTUR.md / kode cli.mjs, perlu login):
 * `delta`, `thinking`, `toolAntre`, `toolJalan`, `toolSelesai`, `toolGalat`, `runEndOk`, `hasilOk`.
 */
const event = (e: object): object => ({ type: 'event', event: e })

export const BARIS_CC: Record<string, object> = {
  mulai: event({ type: 'run_start', sessionId: 'ses-1' }),
  turn: event({ type: 'turn_start', turnNumber: 1 }),
  pesanMulai: event({ type: 'message_start' }),
  modelMulai: event({ type: 'model_request_start', model: 'meituan/LongCat-2.0:free' }),
  jejak: event({ type: 'model_trace', traceId: 'abc' }),
  runError: event({
    type: 'run_error',
    error: {
      name: 'TransportError',
      message: "POST /alpha/generate → 401 error: Invalid 'Authorization' header or token."
    }
  }),
  runEndGalat: event({
    type: 'run_end',
    result: {
      finalText: '',
      stopReason: 'run_error',
      turnCount: 1,
      usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
      nextState: { sessionId: 'ses-1', messages: [{ role: 'user', content: 'halo' }] }
    }
  }),
  hasilGalat: {
    type: 'result',
    subtype: 'error',
    sessionId: 'ses-1',
    usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
    durationMs: 1076,
    finalText: '',
    error: 'Error: Authentication failed. Please run "cmdc login" first.'
  },
  delta: event({ type: 'text_delta', delta: 'Hal' }),
  thinking: event({ type: 'thinking_delta', delta: 'hmm' }),
  toolAntre: event({ type: 'tool_queued', toolCallId: 't1', toolName: 'read_file', input: {} }),
  toolJalan: event({ type: 'tool_running', toolCallId: 't1', toolName: 'read_file' }),
  toolSelesai: event({
    type: 'tool_completed',
    toolCallId: 't1',
    toolName: 'read_file',
    result: 'isi',
    isError: false
  }),
  toolGalat: event({ type: 'tool_errored', toolCallId: 't1', toolName: 'read_file' }),
  runEndOk: event({
    type: 'run_end',
    result: { finalText: 'Halo!', stopReason: 'end_turn', turnCount: 1 }
  }),
  hasilOk: {
    type: 'result',
    subtype: 'success',
    sessionId: 'ses-1',
    usage: { inputTokens: 5, outputTokens: 3, cacheReadTokens: 0, cacheWriteTokens: 0 },
    durationMs: 900,
    finalText: 'Halo!'
  }
}

export const ndjson = (...kunci: string[]): string =>
  kunci.map((k) => JSON.stringify(BARIS_CC[k])).join('\n') + '\n'
