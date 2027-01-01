import { describe, expect, it } from 'vitest'
import { decodeConfig, encodeConfig, validateConfig, type TransferConfig } from './configTransfer'

const sample: TransferConfig = {
  format: 'zeuspanel-config', version: 1, mode: 'remote',
  serverUrl: 'https://panel.example.com/api/v1', lang: 'fa', theme: 'light', accent: '#7c3aed',
}

describe('config transfer', () => {
  it('round-trips through the share-link encoding (incl. Persian-safe payload)', () => {
    expect(decodeConfig(encodeConfig(sample))).toEqual(sample)
    expect(decodeConfig(encodeConfig({ ...sample, mode: 'local', serverUrl: '' })).mode).toBe('local')
  })
  it('rejects invalid configs', () => {
    expect(() => validateConfig({ format: 'nope', version: 1 })).toThrow()
    expect(() => validateConfig({ ...sample, mode: 'sideways' })).toThrow()
    expect(() => validateConfig({ ...sample, serverUrl: 'javascript:alert(1)://x' })).toThrow()
  })
  it('sanitises appearance fields', () => {
    const c = validateConfig({ ...sample, accent: 'red;evil', lang: 'xx' as never })
    expect(c.accent).toBe('#256fec'); expect(c.lang).toBe('en')
  })
})
