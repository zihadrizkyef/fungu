/**
 * Logika murni komposer panel chat (T-068): sumber AI mana yang dipakai dan kapan
 * pesan boleh dikirim. Tidak menyentuh React atau IPC.
 */
import type { ProviderTampil, Sesi } from '@shared/tipe'

/** Pilihan sumber AI untuk satu chat. `model` null = ikut CLI (provider bawaan). */
export interface Sumber {
  provider_id: number | null
  model: string | null
  /** Level effort pilihan; null = bawaan model. */
  effort: string | null
}

/** Model Claude yang ditawarkan (alias `--model`); nama penuh lama tetap tampil bila sudah tercatat. */
export const MODEL_CLAUDE: readonly { nilai: string; label: string }[] = [
  { nilai: 'opus', label: 'Opus' },
  { nilai: 'sonnet', label: 'Sonnet' },
  { nilai: 'haiku', label: 'Haiku' }
]

/** Level effort yang dikenal `claude --effort`. */
export const EFFORT_CLAUDE: readonly string[] = ['low', 'medium', 'high', 'xhigh', 'max']

export interface PilihanModel {
  /** Nilai yang dikirim; '' = bawaan CLI. */
  nilai: string
  label: string
}

/**
 * Isi dropdown model. Claude: bawaan CLI + alias (+ model tercatat bila bukan alias).
 * Provider lain: model milik provider itu.
 */
export function pilihanModel(
  p: ProviderTampil | undefined,
  sekarang: string | null
): PilihanModel[] {
  if (!p) return []
  if (p.jenis === 'cli_claude') {
    const daftar: PilihanModel[] = [{ nilai: '', label: 'Model bawaan' }, ...MODEL_CLAUDE]
    if (sekarang && !MODEL_CLAUDE.some((m) => m.nilai === sekarang)) {
      daftar.push({ nilai: sekarang, label: sekarang })
    }
    return daftar
  }
  return p.model.map((m) => ({ nilai: m.nama, label: m.nama }))
}

/** Level effort yang boleh dipilih untuk model ini; kosong = tidak ada pilihan effort. */
export function pilihanEffort(p: ProviderTampil | undefined, model: string | null): string[] {
  if (!p) return []
  if (p.jenis === 'cli_claude') {
    // Haiku tidak punya level effort.
    return model?.toLowerCase().includes('haiku') ? [] : [...EFFORT_CLAUDE]
  }
  if (p.jenis === 'openai_compat') return p.model.find((m) => m.nama === model)?.effort ?? []
  return []
}

/** Effort tetap sah untuk model ini; kalau tidak, kembali ke bawaan (null). */
export function rapikanEffort(
  p: ProviderTampil | undefined,
  model: string | null,
  effort: string | null
): string | null {
  return effort !== null && pilihanEffort(p, model).includes(effort) ? effort : null
}

/** Provider yang boleh dipakai chat: hanya yang tersambung (K-25). */
export function providerTersambung(daftar: ProviderTampil[]): ProviderTampil[] {
  return daftar.filter((p) => p.aktif === 1)
}

/** Model bawaan satu provider: `model_default`, atau model pertama provider custom. */
export function modelBawaan(p: ProviderTampil | undefined): string | null {
  if (!p) return null
  if (p.model_default) return p.model_default
  if (p.jenis === 'openai_compat') return p.model[0]?.nama ?? null
  return null
}

/**
 * Sumber awal panel: ikut sesi bila provider-nya masih tersambung, selain itu provider
 * tersambung pertama. Chat baru (belum punya sesi) langsung dapat pilihan pertama.
 */
export function sumberAwal(daftar: ProviderTampil[], sesi: Sesi | null): Sumber {
  const siap = providerTersambung(daftar)
  const milikSesi = siap.find((p) => p.id === sesi?.provider_id)
  if (milikSesi) {
    return { provider_id: milikSesi.id, model: sesi?.model ?? null, effort: sesi?.effort ?? null }
  }
  const pertama = siap[0]
  return { provider_id: pertama?.id ?? null, model: modelBawaan(pertama), effort: null }
}

/** Pilihan model yang tetap sah untuk provider ini; kalau tidak, jatuh ke model bawaan. */
export function rapikanModel(p: ProviderTampil | undefined, model: string | null): string | null {
  if (!p) return null
  if (p.jenis === 'cli_claude') {
    return model !== null && MODEL_CLAUDE.some((m) => m.nilai === model) ? model : null
  }
  if (model !== null && p.model.some((m) => m.nama === model)) return model
  if (p.jenis !== 'openai_compat') return p.model_default
  return modelBawaan(p)
}

/** Nama pendek folder kerja untuk chip, mis. `D:/kerja/proyek` → "proyek". */
export function namaFolder(path: string): string {
  const bersih = path.replace(/[/\\]+$/, '')
  const bagian = bersih.split(/[/\\]/).filter(Boolean)
  return bagian[bagian.length - 1] ?? path
}

/** Pesan boleh dikirim bila ada isi dan agent tidak sedang bekerja. */
export function bolehKirim(teks: string, jalan: boolean): boolean {
  return !jalan && teks.trim() !== ''
}
