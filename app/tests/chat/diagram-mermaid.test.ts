import { describe, expect, it } from 'vitest'
import {
  adalahMermaid,
  idDiagramBaru,
  kodeDiagramKosong,
  temaMermaid
} from '../../src/renderer/chat/diagram-mermaid'

describe('diagram-mermaid', () => {
  it('mengenali bahasa mermaid tanpa peduli huruf besar', () => {
    expect(adalahMermaid('mermaid')).toBe(true)
    expect(adalahMermaid('Mermaid')).toBe(true)
    expect(adalahMermaid('ts')).toBe(false)
    expect(adalahMermaid(null)).toBe(false)
  })
  it('tema Mermaid mengikuti tema aplikasi', () => {
    expect(temaMermaid('gelap')).toBe('dark')
    expect(temaMermaid('terang')).toBe('default')
    expect(temaMermaid(undefined)).toBe('default')
  })
  it('kode kosong tidak digambar', () => {
    expect(kodeDiagramKosong('  \n ')).toBe(true)
    expect(kodeDiagramKosong('graph TD; A-->B')).toBe(false)
  })
  it('id diagram unik', () => {
    expect(idDiagramBaru()).not.toBe(idDiagramBaru())
  })
})
