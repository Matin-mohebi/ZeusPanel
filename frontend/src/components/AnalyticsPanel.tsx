import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'
import type { Order, Page, Product } from '../types'
import { usePrefs } from '../contexts/AppContext'
import { categoryRevenue, topCustomers } from '../utils/analytics'
import { money, number } from '../utils/format'
import { StateBox } from './ui'

/** Top customers + revenue by category, derived from real orders/products
 *  (works identically in local and remote mode). */
export default function AnalyticsPanel() {
  const { t, lang } = usePrefs()
  const { data, loading, error, reload } = useAsync(async () => {
    const [orders, products] = await Promise.all([
      api<Page<Order>>('/orders?page_size=100'),
      api<Page<Product>>('/products?page_size=100'),
    ])
    return { customers: topCustomers(orders.items), categories: categoryRevenue(orders.items, products.items) }
  }, [])
  if (loading || error || !data) return <div className="card mt-6"><StateBox loading={loading} error={error} onRetry={() => void reload()}/></div>
  const maxCat = Math.max(1, ...data.categories.map(c => c.revenue))
  return <div className="grid lg:grid-cols-2 gap-6 mt-6">
    <section className="card p-5">
      <h2 className="font-bold mb-4">{t('topCustomers')}</h2>
      {data.customers.length === 0 ? <p className="muted text-sm">{t('empty')}</p> : data.customers.map(c =>
        <div key={c.name} className="flex items-center justify-between gap-3 py-2 border-b divider last:border-0">
          <div className="min-w-0"><p className="font-semibold truncate">{c.name}</p><p className="text-xs muted truncate">{c.email} · {number(c.orders, lang)} {t('orders')}</p></div>
          <b>{money(c.revenue, lang)}</b>
        </div>)}
    </section>
    <section className="card p-5">
      <h2 className="font-bold mb-4">{t('categoryRevenue')}</h2>
      {data.categories.length === 0 ? <p className="muted text-sm">{t('empty')}</p> : data.categories.map(c =>
        <div key={c.name} className="py-2">
          <div className="flex justify-between text-sm mb-1"><span className="font-semibold">{c.name}</span><b>{money(c.revenue, lang)}</b></div>
          <div className="h-2.5 rounded-full bg-[var(--surface-2)] overflow-hidden"><div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${Math.max(3, (c.revenue / maxCat) * 100)}%` }}/></div>
        </div>)}
    </section>
  </div>
}
