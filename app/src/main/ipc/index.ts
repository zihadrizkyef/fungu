import { daftarkanIpcBerkas } from './berkas'
import { daftarkanIpcChat } from './chat'
import { daftarkanIpcEvent } from './event'
import { daftarkanIpcFolder } from './folder'
import { daftarkanIpcIzin } from './izin'
import { daftarkanIpcLogin } from './login'
import { daftarkanIpcMcp } from './mcp'
import { daftarkanIpcNode } from './node'
import { daftarkanIpcPemakaian } from './pemakaian'
import { daftarkanIpcPemicu } from './pemicu'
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
  daftarkanIpcLogin()
  daftarkanIpcFolder()
  daftarkanIpcBerkas()
  daftarkanIpcPemakaian()
  daftarkanIpcPemicu()
  daftarkanIpcMcp()
}
