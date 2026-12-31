import { describe, expect, it } from 'vitest'
import { filterPaletteItems, scoreMatch } from './commandPalette'
const items = [
  { id: 'users', title: 'Users', path: '/users', keywords: 'کاربران accounts' },
  { id: 'orders', title: 'Orders', path: '/orders', keywords: 'سفارش‌ها' },
  { id: 'reports', title: 'Reports', path: '/reports' },
]
describe('command palette filtering', () => {
  it('ranks exact-prefix matches first', () => { expect(filterPaletteItems(items, 'or')[0].id).toBe('orders') })
  it('matches Persian keywords', () => { expect(filterPaletteItems(items, 'کاربران')[0].id).toBe('users') })
  it('supports subsequence matching', () => { expect(scoreMatch('rprts', 'Reports')).toBeGreaterThanOrEqual(0); expect(scoreMatch('xyz', 'Reports')).toBe(-1) })
  it('returns navigation defaults for an empty query', () => { expect(filterPaletteItems(items, '  ')).toHaveLength(3) })
})
