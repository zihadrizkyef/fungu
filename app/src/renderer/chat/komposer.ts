/**
 * Logika murni komposer panel chat (T-068): sumber AI mana yang dipakai dan kapan
 * pesan boleh dikirim. Tidak menyentuh React atau IPC.
 */
import type { ProviderTampil, Sesi } from '@shared/tipe'

/** Pilihan sumber AI untuk satu chat. `model` null = ikut CLI (provider bawaan). */
export interface Sumber {
  provider_id: number | null
  model: string | null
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
  if (milikSesi) return { provider_id: milikSesi.id, model: sesi?.model ?? null }
  const pertama = siap[0]
  return { provider_id: pertama?.id ?? null, model: modelBawaan(pertama) }
}

/** Pilihan model yang tetap sah untuk provider ini; kalau tidak, jatuh ke model bawaan. */
export function rapikanModel(p: ProviderTampil | undefined, model: string | null): string | null {
  if (!p) return null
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
