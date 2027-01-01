import type { Order, Product } from '../types'

const live = (orders: Order[]) => orders.filter(o => o.status !== 'cancelled')

export function topCustomers(orders: Order[], limit = 5) {
  const map = new Map<string, { name: string; email: string; orders: number; revenue: number }>()
  for (const o of live(orders)) {
    const name = o.customer?.name || `#${o.customer_id}`
    const row = map.get(name) || { name, email: o.customer?.email || '', orders: 0, revenue: 0 }
    row.orders += 1; row.revenue += Number(o.total); map.set(name, row)
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, limit)
    .map(r => ({ ...r, revenue: Math.round(r.revenue * 100) / 100 }))
}

export function categoryRevenue(orders: Order[], products: Product[], limit = 6) {
  const byProduct = new Map(products.map(p => [p.id, p.category?.name || '—']))
  const map = new Map<string, number>()
  for (const o of live(orders)) for (const line of o.items) {
    const cat = byProduct.get(line.product_id) || '—'
    map.set(cat, (map.get(cat) || 0) + Number(line.unit_price || 0) * line.quantity)
  }
  return [...map].map(([name, revenue]) => ({ name, revenue: Math.round(revenue * 100) / 100 }))
    .sort((a, b) => b.revenue - a.revenue).slice(0, limit)
}

export const ORDER_FLOW = ['pending', 'processing', 'shipped', 'delivered', 'cancelled']
export function statusFunnel(counts: Array<{ status: string; count: number }>) {
  const total = Math.max(1, counts.reduce((s, c) => s + c.count, 0))
  return ORDER_FLOW.map(status => {
    const count = counts.find(c => c.status === status)?.count || 0
    return { status, count, pct: Math.round((count / total) * 100) }
  })
}

/** Percent change of the second half of a series vs the first half. */
export function trendPct(values: number[]): number | null {
  if (values.length < 4) return null
  const half = Math.floor(values.length / 2)
  const prev = values.slice(0, half).reduce((s, v) => s + v, 0)
  const curr = values.slice(half).reduce((s, v) => s + v, 0)
  if (prev === 0) return curr > 0 ? 100 : 0
  return Math.round(((curr - prev) / prev) * 100)
}

export function sparklinePoints(values: number[], width = 120, height = 32): string {
  if (!values.length) return ''
  const max = Math.max(...values, 1); const min = Math.min(...values, 0)
  const span = max - min || 1
  return values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * width},${height - ((v - min) / span) * (height - 4) - 2}`).join(' ')
}
