import { describe, expect, it } from 'vitest'
import { categoryRevenue, statusFunnel, topCustomers, trendPct } from './analytics'
import type { Order, Product } from '../types'

const order = (id: number, total: number, status: string, name: string): Order => ({
  id, order_number: `ZP-${id}`, customer_id: id, status, total, shipping_address: '',
  created_at: '2027-01-01T00:00:00Z',
  customer: { id, name, email: `${name}@x.test`, role: 'viewer', is_active: true, language: 'en', created_at: '' },
  items: [{ product_id: 1, product_name: 'Widget', unit_price: total, quantity: 1 }],
})
const product: Product = { id: 1, name: 'Widget', sku: 'W-1', category_id: 1, price: 10, stock: 5, status: 'active', created_at: '', category: { id: 1, name: 'Widgets', description: '' } }

describe('analytics', () => {
  it('ranks customers and categories from live orders only', () => {
    const orders = [order(1, 100, 'delivered', 'Sara'), order(2, 50, 'pending', 'Sara'), order(3, 999, 'cancelled', 'Arman')]
    expect(topCustomers(orders)[0]).toMatchObject({ name: 'Sara', orders: 2, revenue: 150 })
    expect(categoryRevenue(orders, [product])).toEqual([{ name: 'Widgets', revenue: 150 }])
  })
  it('builds a status funnel in flow order', () => {
    const funnel = statusFunnel([{ status: 'delivered', count: 3 }, { status: 'pending', count: 1 }])
    expect(funnel.map(f => f.status)).toEqual(['pending', 'processing', 'shipped', 'delivered', 'cancelled'])
    expect(funnel[3].pct).toBe(75)
  })
  it('computes trend percent', () => {
    expect(trendPct([10, 10, 20, 20])).toBe(100)
    expect(trendPct([5, 5, 5, 5])).toBe(0)
  })
})
