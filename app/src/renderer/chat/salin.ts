/**
 * Salin teks ke clipboard; `navigator.clipboard` bisa tak tersedia di halaman `file://`,
 * jadi ada cadangan `execCommand`. Tidak pernah melempar: gagal salin cukup `false`,
 * supaya UI tidak menampilkan error hanya karena clipboard diblokir.
 */
export async function salinTeks(teks: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(teks)
    return true
  } catch {
    // Lanjut ke cara lama di bawah.
  }
  try {
    const kotak = document.createElement('textarea')
    kotak.value = teks
    kotak.style.position = 'fixed'
    kotak.style.opacity = '0'
    document.body.append(kotak)
    kotak.select()
    const berhasil = document.execCommand('copy')
    kotak.remove()
    return berhasil
  } catch {
    return false
  }
}
