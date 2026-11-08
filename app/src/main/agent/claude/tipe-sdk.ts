/**
 * Acuan tipe pesan Claude CLI dari Agent SDK (K-59). HANYA `import type`: SDK tidak boleh ikut
 * jalan di aplikasi. Tujuannya satu: kalau SDK menambah jenis pesan baru, `npm run typecheck`
 * gagal di sini, jadi kita tahu ada fitur CLI baru yang belum dipikirkan (T-121).
 */
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk'

/** Seberapa jauh Fungu mengenali satu jenis pesan. */
export type Pengenalan =
  /** Sudah digambar di panel chat. */
  | 'tampil'
  /** Dipakai di balik layar (status, kuota, biaya), tidak digambar. */
  | 'dipakai'
  /** Tersimpan sebagai `sistem`/`lain` tapi tidak digambar dan tidak dipakai: celah (T-122). */
  | 'belum'

type Sistem = Extract<SDKMessage, { type: 'system' }>['subtype']
type NonSistem = Exclude<SDKMessage['type'], 'system'>

export const PENGENALAN_SISTEM: Record<Sistem, Pengenalan> = {
  init: 'dipakai',
  compact_boundary: 'belum',
  status: 'belum',
  api_retry: 'belum',
  control_request_progress: 'belum',
  model_refusal_fallback: 'belum',
  model_refusal_no_fallback: 'belum',
  local_command_output: 'belum',
  hook_started: 'belum',
  hook_progress: 'belum',
  hook_response: 'belum',
  plugin_install: 'belum',
  task_notification: 'belum',
  task_started: 'belum',
  task_updated: 'belum',
  task_progress: 'belum',
  background_tasks_changed: 'belum',
  thinking_tokens: 'belum',
  session_state_changed: 'belum',
  worker_shutting_down: 'belum',
  commands_changed: 'belum',
  notification: 'belum',
  files_persisted: 'belum',
  memory_recall: 'belum',
  elicitation_complete: 'belum',
  permission_denied: 'belum',
  mirror_error: 'belum',
  informational: 'belum',
  session_writes_lost: 'belum'
}

export const PENGENALAN_TIPE: Record<NonSistem, Pengenalan> = {
  assistant: 'tampil',
  user: 'tampil',
  result: 'dipakai',
  stream_event: 'tampil',
  rate_limit_event: 'dipakai',
  tool_progress: 'belum',
  auth_status: 'belum',
  tool_use_summary: 'belum',
  prompt_suggestion: 'belum',
  conversation_reset: 'belum'
}

/** Seberapa jauh pesan mentah ini dikenali. Tipe yang tidak ada di tabel dianggap `belum`. */
export function pengenalanPesan(mentah: Record<string, unknown>): Pengenalan {
  const tipe = mentah.type
  if (typeof tipe !== 'string') return 'belum'
  if (tipe === 'system') {
    const sub = mentah.subtype
    if (typeof sub !== 'string') return 'belum'
    return (PENGENALAN_SISTEM as Record<string, Pengenalan | undefined>)[sub] ?? 'belum'
  }
  return (PENGENALAN_TIPE as Record<string, Pengenalan | undefined>)[tipe] ?? 'belum'
}
