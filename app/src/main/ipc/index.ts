import { daftarkanIpcChat } from './chat'
import { daftarkanIpcEvent } from './event'
import { daftarkanIpcNode } from './node'
import { daftarkanIpcSesi } from './sesi'

/** Dipanggil sekali setelah database siap. */
export function daftarkanIpc(): void {
  daftarkanIpcNode()
  daftarkanIpcSesi()
  daftarkanIpcEvent()
  daftarkanIpcChat()
}
