import { describe, expect, it } from 'vitest'
import { normalizeApiUrl } from './api'
describe('normalizeApiUrl', () => {
  it('adds scheme and /api/v1 to a bare host', () => { expect(normalizeApiUrl('panel.example.com')).toBe('https://panel.example.com/api/v1') })
  it('keeps an explicit API path and trims trailing slashes', () => { expect(normalizeApiUrl('http://127.0.0.1:8000/api/v1/')).toBe('http://127.0.0.1:8000/api/v1') })
  it('keeps relative bases and empty input', () => { expect(normalizeApiUrl('/api/v1')).toBe('/api/v1'); expect(normalizeApiUrl('  ')).toBe('') })
})
