/**
 * Checkpoint berkas untuk tombol urungkan (B22).
 *
 * Saat satu giliran mulai (pesan user dikirim dengan folder kerja jelas), isi folder kerja
 * disalin ke memori — dipindai sekali di awal, sebelum agent sempat mengubah apa pun.
 * Tombol "Urungkan" di panel chat memulihkan isi berkas dari salinan itu.
 *
 * Aturan aman:
 * - hanya berkas yang ADA di snapshot yang dipulihkan; berkas baru buatan agent dibiarkan;
 * - snapshot hanya menyimpan giliran terakhir per chat, dan diganti saat giliran baru mulai;
 * - folder berat dilewati (node_modules, .git, dsb.) dan ada batas ukuran supaya memori aman;
 * - perubahan lewat perintah shell (Bash) tidak dilacak — ini snapshot folder, bukan log tool.
 *
 * Tanpa Electron: dipasang dari `pengelola-tunggal.ts`, bisa diuji dengan folder sementara.
 */
import fs from 'node:fs/promises'
import path from 'node:path'

/** Folder yang tidak pernah disalin (berat / bukan kerja user). */
const DIR_ABAIKAN = new Set([
  'node_modules',
  '.git',
  '.hg',
  '.svn',
  'dist',
  'build',
  'out',
  'coverage',
  '__pycache__',
  '.venv',
  'venv',
  '.next',
  'target'
])

/** Satu berkas lebih besar dari ini tidak disalin (ganti isi sedikit demi sedikit saja). */
const BATAS_UKURAN_BERKAS = 2_000_000
/** Total isi snapshot per giliran; yang kelebihan dilewati diam-diam. */
const BATAS_TOTAL = 64_000_000
/** Paling banyak berkas yang disalin per giliran. */
const BATAS_JUMLAH = 2000

/**
 * Pindai folder kerja: kembalikan isi semua berkas layak simpan, kunci = jalur relatif
 * dengan pemisah `/`. Berkas yang gagal dibaca (izin, dsb.) dilewati diam-diam.
 */
export async function pindaiBerkas(folder: string): Promise<Map<string, Buffer>> {
  const hasil = new Map<string, Buffer>()
  let total = 0
  /** Tumpukan folder yang belum dikunjungi, isi path absolut. */
  const antrean: string[] = [folder]
  while (antrean.length > 0 && hasil.size < BATAS_JUMLAH && total < BATAS_TOTAL) {
    const kini = antrean.shift()!
    let entri: import('node:fs').Dirent[]
    try {
      entri = await fs.readdir(kini, { withFileTypes: true })
    } catch {
      continue
    }
    for (const e of entri) {
      if (hasil.size >= BATAS_JUMLAH || total >= BATAS_TOTAL) break
      const nama = e.name
      const lengkap = path.join(kini, nama)
      if (e.isDirectory()) {
        // Folder titik (mis. .github) dan folder berat dilewati semua.
        if (nama.startsWith('.') || DIR_ABAIKAN.has(nama.toLowerCase())) continue
        antrean.push(lengkap)
        continue
      }
      if (!e.isFile()) continue
      let st
      try {
        st = await fs.stat(lengkap)
      } catch {
        continue
      }
      if (!st.isFile() || st.size > BATAS_UKURAN_BERKAS) continue
      if (total + st.size > BATAS_TOTAL) continue
      try {
        const isi = await fs.readFile(lengkap)
        hasil.set(path.relative(folder, lengkap).split(path.sep).join('/'), isi)
        total += st.size
      } catch {
        // Tidak bisa dibaca: lewati, bukan alasan menggagalkan giliran.
      }
    }
  }
  return hasil
}

/**
 * Pulihkan isi berkas dari snapshot. Hanya berkas yang ada di snapshot yang ditulis;
 * folder tujuan yang hilang dibuat dulu supaya pemulihan tetap jalan. Hasilnya daftar
 * jalur relatif (pemisah `/`) yang benar-benar dikembalikan.
 */
export async function pulihkanBerkas(
  folder: string,
  snapshot: Map<string, Buffer>
): Promise<string[]> {
  const dipulihkan: string[] = []
  for (const [rel, isi] of snapshot) {
    const target = path.join(folder, ...rel.split('/'))
    try {
      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.writeFile(target, isi)
      dipulihkan.push(rel)
    } catch {
      // Satu berkas gagal ditulis: lanjut yang lain, galat total ditangani pemanggil.
    }
  }
  return dipulihkan
}

/** Snapshot satu giliran: folder kerjanya + isi berkas saat giliran mulai. */
export interface SnapshotGiliran {
  folderKerja: string
  berkas: Map<string, Buffer>
}

/** Simpanan checkpoint per chat: hanya giliran terakhir yang tersimpan. */
export class CheckpointSesi {
  private readonly simpan = new Map<number, SnapshotGiliran>()

  /**
   * Mulai checkpoint giliran baru untuk chat ini: snapshot lama dibuang, folder dipindai.
   * Gagal memindai (folder hilang, dsb.) tidak melempar — giliran tetap jalan tanpa checkpoint.
   */
  async awal(nodeId: number, folderKerja: string): Promise<void> {
    const bersih = path.resolve(folderKerja)
    try {
      const st = await fs.stat(bersih)
      if (!st.isDirectory()) return
      const berkas = await pindaiBerkas(bersih)
      // Snapshot hanya layak kalau ada isinya; kosong = tidak ada yang bisa diurungkan.
      if (berkas.size === 0) {
        this.simpan.delete(nodeId)
        return
      }
      this.simpan.set(nodeId, { folderKerja: bersih, berkas })
    } catch {
      this.simpan.delete(nodeId)
    }
  }

  /** Snapshot giliran terakhir chat ini, atau `null`. */
  ambil(nodeId: number): SnapshotGiliran | null {
    return this.simpan.get(nodeId) ?? null
  }

  /** Buang snapshot chat ini (dipanggil setelah urungkan, atau saat chat ditutup). */
  hapus(nodeId: number): void {
    this.simpan.delete(nodeId)
  }
}
