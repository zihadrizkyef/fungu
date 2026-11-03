/** Tipe data inti Fungu, dipakai main dan renderer. */

export type JenisNode = 'grup' | 'chat'

export type StatusChat = 'jalan' | 'butuh_kamu' | 'nunggu' | 'beres' | 'kendala'

export type JenisProvider = 'cli_claude' | 'cli_opencode' | 'cli_commandcode' | 'openai_compat'

/** Satu kotak di kanvas. `jenis` grup boleh berisi, chat selalu ujung. */
export interface Node {
  id: number
  parent_id: number | null
  jenis: JenisNode
  nama: string
  ikon: string | null
  warna: string | null
  folder_kerja: string | null
  bintang: number
  dilipat: number
  urutan: number
  geser_x: number
  geser_y: number
  dibuat: string
  diarsip: string | null
}

export interface NodeBaru {
  parent_id?: number | null
  jenis: JenisNode
  nama: string
  ikon?: string | null
  warna?: string | null
  folder_kerja?: string | null
  bintang?: number
  dilipat?: number
  urutan?: number
}

/** Kolom yang boleh diubah setelah node dibuat. */
export interface NodeUbah {
  nama?: string
  ikon?: string | null
  warna?: string | null
  folder_kerja?: string | null
  bintang?: number
  dilipat?: number
  urutan?: number
  geser_x?: number
  geser_y?: number
  diarsip?: string | null
}

/** Data jalannya agent untuk satu node chat. */
export interface Sesi {
  node_id: number
  provider_id: number
  model: string | null
  status: StatusChat
  mode_izin: string
  engine_session_id: string | null
  worktree: string | null
  ringkasan: string | null
  biaya_usd: number
  aktif_terakhir: string | null
}

export interface SesiBaru {
  node_id: number
  provider_id: number
  model?: string | null
  status?: StatusChat
  mode_izin?: string
  engine_session_id?: string | null
  worktree?: string | null
  ringkasan?: string | null
}

export interface SesiUbah {
  provider_id?: number
  model?: string | null
  status?: StatusChat
  mode_izin?: string
  engine_session_id?: string | null
  worktree?: string | null
  ringkasan?: string | null
  biaya_usd?: number
  aktif_terakhir?: string | null
}

/** Satu kejadian di sebuah chat. `isi` = JSON mentah dari provider. */
export interface EventChat {
  id: number
  node_id: number
  jenis: string
  isi: string
  parent_tool_id: string | null
  waktu: string
}

export interface Provider {
  id: number
  nama: string
  jenis: JenisProvider
  base_url: string | null
  model_default: string | null
  ref_kunci: string | null
}
