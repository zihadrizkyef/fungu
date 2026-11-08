import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import type { ProsesAnak } from '../../../src/main/agent/claude/adapter'
import {
  batalkanLoginClaude,
  mulaiLoginClaude,
  tautanLoginClaude
} from '../../../src/main/agent/claude/login'
import { galatLoginClaude, tautanLogin } from '../../../src/shared/login-claude'

/** Status login dianggap sudah login sejak awal: pemeriksa berkala tidak aktif (tanpa memanggil `claude` asli). */
const tetap = { cekFn: () => Promise.resolve(true) }

type ProsesUji = ProsesAnak & EventEmitter & { stdoutPalsu: PassThrough }

function prosesPalsu(): ProsesUji {
  const stdout = new PassThrough()
  return Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout,
    stderr: new PassThrough(),
    kill: () => true,
    stdoutPalsu: stdout
  }) as never
}

describe('galatLoginClaude', () => {
  it('mengenali event asisten sintetis dari CLI saat token dicabut', () => {
    expect(
      galatLoginClaude({
        type: 'assistant',
        error: 'authentication_failed',
        is_api_error_message: true,
        api_error_status: 401
      })
    ).toBe(true)
  })

  it('cukup penanda 401 dari API, dan menolak event biasa', () => {
    expect(galatLoginClaude({ is_api_error_message: true, api_error_status: 401 })).toBe(true)
    expect(galatLoginClaude({ is_api_error_message: true, api_error_status: 500 })).toBe(false)
    expect(galatLoginClaude({ type: 'assistant', message: {} })).toBe(false)
    expect(galatLoginClaude(null)).toBe(false)
    expect(galatLoginClaude('teks')).toBe(false)
  })
})

describe('tautanLogin', () => {
  it('mengambil tautan sign-in dari keluaran CLI', () => {
    const keluaran =
      "If the browser didn't open, visit: https://claude.com/cai/oauth/authorize?code=true&state=abc\nPaste code here if prompted >"
    expect(tautanLogin(keluaran)).toBe('https://claude.com/cai/oauth/authorize?code=true&state=abc')
  })

  it('tanpa tautan https menghasilkan null', () => {
    expect(tautanLogin('Opening browser to sign in…')).toBeNull()
  })
})

describe('mulaiLoginClaude', () => {
  it('menjalankan `claude auth login` dan berhasil bila keluar dengan kode 0', async () => {
    const proses = prosesPalsu()
    const buka = vi.fn(() => proses)
    const hasil = mulaiLoginClaude({ ...tetap, bukaFn: buka })
    expect(buka).toHaveBeenCalledWith('claude', ['auth', 'login'])
    proses.emit('close', 0, null)
    await expect(hasil).resolves.toBe('berhasil')
  })

  it('kode keluar bukan 0 = gagal', async () => {
    const proses = prosesPalsu()
    const hasil = mulaiLoginClaude({ ...tetap, bukaFn: () => proses })
    proses.emit('close', 1, null)
    await expect(hasil).resolves.toBe('gagal')
  })

  it('spawn gagal (binary tidak ada) = gagal', async () => {
    const proses = prosesPalsu()
    const hasil = mulaiLoginClaude({ ...tetap, bukaFn: () => proses })
    proses.emit('error', new Error('ENOENT'))
    await expect(hasil).resolves.toBe('gagal')
  })

  it('mencatat tautan dari keluaran, dan tidak membuka proses kedua saat sudah berjalan', async () => {
    const proses = prosesPalsu()
    const buka = vi.fn(() => proses)
    const a = mulaiLoginClaude({ ...tetap, bukaFn: buka })
    const b = mulaiLoginClaude({ ...tetap, bukaFn: buka })
    expect(buka).toHaveBeenCalledTimes(1)
    proses.stdoutPalsu.write('visit: https://claude.com/cai/oauth/authorize?x=1\n')
    await new Promise((r) => setTimeout(r, 5))
    expect(tautanLoginClaude()).toBe('https://claude.com/cai/oauth/authorize?x=1')
    proses.emit('close', 0, null)
    await Promise.all([a, b])
    expect(tautanLoginClaude()).toBeNull()
  })

  it('batal = batal, bukan gagal', async () => {
    const proses = prosesPalsu()
    const bunuh = vi.fn(() => proses.emit('close', 1, 'SIGKILL'))
    const hasil = mulaiLoginClaude({ ...tetap, bukaFn: () => proses })
    batalkanLoginClaude(bunuh)
    expect(bunuh).toHaveBeenCalledOnce()
    await expect(hasil).resolves.toBe('batal')
  })

  it('lewat batas waktu = gagal dan prosesnya dibunuh', async () => {
    vi.useFakeTimers()
    try {
      const proses = prosesPalsu()
      const bunuh = vi.fn()
      const hasil = mulaiLoginClaude({
        ...tetap,
        bukaFn: () => proses,
        bunuhFn: bunuh,
        batasMs: 1000
      })
      await vi.advanceTimersByTimeAsync(1001)
      await expect(hasil).resolves.toBe('gagal')
      expect(bunuh).toHaveBeenCalledOnce()
    } finally {
      vi.useRealTimers()
    }
  })

  it('login beres di browser tapi CLI menggantung: berhasil lewat status login, proses dibunuh', async () => {
    const proses = prosesPalsu()
    const bunuh = vi.fn()
    let sudah = false
    const hasil = mulaiLoginClaude({
      bukaFn: () => proses,
      bunuhFn: bunuh,
      selangMs: 5,
      cekFn: () => Promise.resolve(sudah)
    })
    await new Promise((r) => setTimeout(r, 15)) // status awal: belum login
    sudah = true
    await expect(hasil).resolves.toBe('berhasil')
    expect(bunuh).toHaveBeenCalledOnce()
  })

  it('sudah login sejak awal: status tidak dipakai, menunggu CLI keluar', async () => {
    const proses = prosesPalsu()
    const bunuh = vi.fn()
    const hasil = mulaiLoginClaude({
      bukaFn: () => proses,
      bunuhFn: bunuh,
      selangMs: 5,
      cekFn: () => Promise.resolve(true)
    })
    await new Promise((r) => setTimeout(r, 30))
    expect(bunuh).not.toHaveBeenCalled()
    proses.emit('close', 0, null)
    await expect(hasil).resolves.toBe('berhasil')
  })
})
