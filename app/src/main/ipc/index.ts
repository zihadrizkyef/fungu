import { daftarkanIpcBerkas } from './berkas'
import { daftarkanIpcChat } from './chat'
import { daftarkanIpcEvent } from './event'
import { daftarkanIpcFolder } from './folder'
import { daftarkanIpcIzin } from './izin'
import { daftarkanIpcNode } from './node'
import { daftarkanIpcPemakaian } from './pemakaian'
import { daftarkanIpcProvider } from './provider'
import { daftarkanIpcSesi } from './sesi'

/** Dipanggil sekali setelah database siap. */
export function daftarkanIpc(): void {
  daftarkanIpcNode()
  daftarkanIpcSesi()
  daftarkanIpcEvent()
  daftarkanIpcChat()
  daftarkanIpcProvider()
  daftarkanIpcIzin()
  daftarkanIpcFolder()
  daftarkanIpcBerkas()
  daftarkanIpcPemakaian()
}
