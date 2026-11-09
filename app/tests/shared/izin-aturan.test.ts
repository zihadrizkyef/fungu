/** Uji aturan izin proyek + deteksi perintah berbahaya (T-137, C03/C04). Modul murni. */
import { describe, expect, it } from 'vitest'
import {
  aturanCocok,
  aturanDariPermintaan,
  cocokPola,
  tandaBerbahaya
} from '../../src/shared/izin-aturan'

describe('cocokPola', () => {
  it('pola dengan * di akhir cocok sebagai awalan', () => {
    expect(cocokPola('npm *', 'npm test')).toBe(true)
    expect(cocokPola('npm *', 'npm run lint --fix')).toBe(true)
    expect(cocokPola('npm *', 'npx vitest')).toBe(false)
  })

  it('* sendirian cocok apa pun, pola kosong tidak cocok apa pun', () => {
    expect(cocokPola('*', 'apa saja')).toBe(true)
    expect(cocokPola('', 'x')).toBe(false)
    expect(cocokPola('x', '')).toBe(false)
  })

  it('tidak peka huruf besar-kecil dan spasi tepi', () => {
    expect(cocokPola('NPM *', 'npm test')).toBe(true)
    expect(cocokPola('npm *', '  npm test ')).toBe(true)
  })

  it('karakter regex di teks dianggap literal', () => {
    expect(cocokPola('echo a.b', 'echo a.b')).toBe(true)
    expect(cocokPola('echo a.b', 'echo axb')).toBe(false)
    expect(cocokPola('npm test', 'npm (test')).toBe(false)
  })

  it('* di tengah pola juga dicocokkan', () => {
    expect(cocokPola('git * main', 'git push origin main')).toBe(true)
    expect(cocokPola('git * main', 'git push origin dev')).toBe(false)
  })
})

describe('aturanCocok', () => {
  it('alat harus sama (tidak peka huruf)', () => {
    expect(
      aturanCocok({ alat: 'Bash', pola: 'npm *' }, 'bash', 'npm test')
    ).toBe(true)
    expect(
      aturanCocok({ alat: 'Bash', pola: 'npm *' }, 'Write', 'npm test')
    ).toBe(false)
  })

  it('pola * mengizinkan seluruh alat, juga alat non-shell tanpa perintah', () => {
    expect(aturanCocok({ alat: 'Write', pola: '*' }, 'Write', null)).toBe(true)
    expect(aturanCocok({ alat: 'Bash', pola: '*' }, 'Bash', 'apa saja')).toBe(true)
  })

  it('alat non-shell dengan pola spesifik tidak cocok tanpa perintah', () => {
    expect(aturanCocok({ alat: 'Bash', pola: 'npm *' }, 'Bash', null)).toBe(false)
  })
})

describe('aturanDariPermintaan', () => {
  it('shell: dua kata pertama + *', () => {
    expect(aturanDariPermintaan('Bash', 'npm test --coverage')).toEqual({
      alat: 'Bash',
      pola: 'npm test *'
    })
  })

  it('shell: perintah pendek disimpan apa adanya', () => {
    expect(aturanDariPermintaan('Bash', 'npm test')).toEqual({ alat: 'Bash', pola: 'npm test' })
  })

  it('alat non-shell: pola *', () => {
    expect(aturanDariPermintaan('Write', 'src/a.ts')).toEqual({ alat: 'Write', pola: '*' })
    expect(aturanDariPermintaan('Bash', null)).toEqual({ alat: 'Bash', pola: '*' })
  })
})

describe('tandaBerbahaya', () => {
  it('kenali rm -rf dalam berbagai bentuk, termasuk sudo dan rantai &&', () => {
    expect(tandaBerbahaya('rm -rf node_modules')).toBe('rm -rf')
    expect(tandaBerbahaya('rm -fr /tmp/x')).toBe('rm -rf')
    expect(tandaBerbahaya('rm -r -f x')).toBe('rm -rf')
    expect(tandaBerbahaya('sudo rm -Rf x')).toBe('rm -rf')
    expect(tandaBerbahaya('npm test && rm -rf node_modules')).toBe('rm -rf')
    expect(tandaBerbahaya('rm -r node_modules')).toBeNull()
    expect(tandaBerbahaya('rm -f x')).toBeNull()
  })

  it('kenali pola lain yang merusak permanen', () => {
    expect(tandaBerbahaya('git push --force origin main')).toBe('git push --force')
    expect(tandaBerbahaya('git reset --hard HEAD~3')).toBe('git reset --hard')
    expect(tandaBerbahaya('git clean -fd')).toBe('git clean -f')
    expect(tandaBerbahaya('dd if=img.iso of=/dev/sda')).toBe('dd')
    expect(tandaBerbahaya('mkfs.ext4 /dev/sdb')).toBe('mkfs')
    expect(tandaBerbahaya('format C: /q')).toBe('format')
    expect(tandaBerbahaya('del /s /q folder')).toBe('del /s')
    expect(tandaBerbahaya('Remove-Item -Recurse -Force x')).toBe('Remove-Item -Recurse')
    expect(tandaBerbahaya('shutdown /s')).toBe('shutdown')
  })

  it('perintah biasa dianggap aman', () => {
    expect(tandaBerbahaya('npm test')).toBeNull()
    expect(tandaBerbahaya('git push origin main')).toBeNull()
    expect(tandaBerbahaya('Remove-Item x')).toBeNull()
    expect(tandaBerbahaya(null)).toBeNull()
    expect(tandaBerbahaya('')).toBeNull()
  })

  it('multi-baris: baris berbahaya di tengah tetap terdeteksi', () => {
    expect(tandaBerbahaya('npm ci\nrm -rf dist\nnpm run build')).toBe('rm -rf')
  })
})
