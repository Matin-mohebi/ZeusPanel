import { describe, expect, it } from 'vitest'
import { LocalEngine, LocalApiError, type KeyValueStorage } from './localEngine'

function memoryStorage(): KeyValueStorage {
  const map = new Map<string, string>()
  return { getItem: k => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v) }, removeItem: k => { map.delete(k) } }
}

async function makeAdmin(engine: LocalEngine, seedDemo = false) {
  const { data } = await engine.request('/auth/register', 'POST',
    { name: 'Matin Admin', email: 'admin@local.test', password: 'AdminPass123', seed_demo: seedDemo })
  return data as { access_token: string; refresh_token: string; user: { id: number; role: string; permissions: string[] } }
}

describe('local engine auth', () => {
  it('first registered user becomes admin, later users are viewers, no default password', async () => {
    const engine = new LocalEngine(memoryStorage())
    const admin = await makeAdmin(engine)
    expect(admin.user.role).toBe('admin')
    expect(admin.user.permissions).toContain('settings:write')
    const { data } = await engine.request('/auth/register', 'POST',
      { name: 'Second User', email: 'second@local.test', password: 'SecondPass123' })
    expect((data as { user: { role: string } }).user.role).toBe('viewer')
    await expect(engine.request('/auth/login', 'POST', { email: 'admin@local.test', password: 'Admin123!ChangeMe' }))
      .rejects.toMatchObject({ status: 401 })
    const login = await engine.request('/auth/login', 'POST', { email: 'admin@local.test', password: 'AdminPass123' })
    expect((login.data as { user: { role: string } }).user.role).toBe('admin')
  })

  it('persists across engine instances and never stores plaintext passwords', async () => {
    const storage = memoryStorage()
    const first = new LocalEngine(storage)
    await makeAdmin(first)
    const raw = storage.getItem('zeus_local_db_v1') || ''
    expect(raw).not.toContain('AdminPass123')
    const second = new LocalEngine(storage)
    expect(second.hasUsers()).toBe(true)
    const login = await second.request('/auth/login', 'POST', { email: 'admin@local.test', password: 'AdminPass123' })
    expect(login.status).toBe(200)
  })

  it('refresh rotates, logout and session revoke invalidate tokens', async () => {
    const engine = new LocalEngine(memoryStorage())
    const admin = await makeAdmin(engine)
    const refreshed = await engine.request('/auth/refresh', 'POST', { refresh_token: admin.refresh_token })
    const tokens = refreshed.data as { access_token: string; refresh_token: string }
    expect(tokens.refresh_token).not.toBe(admin.refresh_token)
    await expect(engine.request('/auth/refresh', 'POST', { refresh_token: admin.refresh_token }))
      .rejects.toMatchObject({ status: 401 })
    const sessions = await engine.request('/auth/sessions', 'GET', {}, tokens.access_token)
    const list = sessions.data as Array<{ id: string }>
    expect(list.length).toBeGreaterThan(0)
    await engine.request(`/auth/sessions/${list[0].id}`, 'DELETE', {}, tokens.access_token)
    await expect(engine.request('/auth/me', 'GET', {}, tokens.access_token)).rejects.toMatchObject({ status: 401 })
  })

  it('forgot/reset works locally with a single-use token', async () => {
    const engine = new LocalEngine(memoryStorage())
    await makeAdmin(engine)
    const forgot = await engine.request('/auth/forgot-password', 'POST', { email: 'admin@local.test' })
    const token = (forgot.data as { dev_reset_token: string }).dev_reset_token
    expect(token).toBeTruthy()
    await engine.request('/auth/reset-password', 'POST', { token, password: 'NewPass1234' })
    await expect(engine.request('/auth/reset-password', 'POST', { token, password: 'OtherPass123' }))
      .rejects.toMatchObject({ status: 400 })
    const login = await engine.request('/auth/login', 'POST', { email: 'admin@local.test', password: 'NewPass1234' })
    expect(login.status).toBe(200)
  })

  it('enforces RBAC: viewer cannot write products or read users/settings', async () => {
    const engine = new LocalEngine(memoryStorage())
    await makeAdmin(engine)
    const { data } = await engine.request('/auth/register', 'POST',
      { name: 'Viewer One', email: 'viewer@local.test', password: 'ViewerPass123' })
    const token = (data as { access_token: string }).access_token
    await expect(engine.request('/users', 'GET', {}, token)).rejects.toMatchObject({ status: 403 })
    await expect(engine.request('/settings', 'GET', {}, token)).rejects.toMatchObject({ status: 403 })
    await expect(engine.request('/products', 'POST', { name: 'Nope Product', sku: 'NOPE-1', category_id: 1, price: 1, stock: 1 }, token))
      .rejects.toMatchObject({ status: 403 })
    const dash = await engine.request('/dashboard/summary?days=14', 'GET', {}, token)
    expect(dash.status).toBe(200)
  })
})

describe('local engine catalogue, orders and aggregates', () => {
  it('CRUD + stock-safe order create/cancel/restore + dashboard/report numbers', async () => {
    const engine = new LocalEngine(memoryStorage())
    const admin = await makeAdmin(engine)
    const t = admin.access_token
    const cat = (await engine.request('/categories', 'POST', { name: 'Widgets', description: '' }, t)).data as { id: number }
    const product = (await engine.request('/products', 'POST',
      { name: 'Widget Pro', sku: 'wid-pro', category_id: cat.id, price: 50, stock: 10, status: 'active' }, t)).data as { id: number; sku: string }
    expect(product.sku).toBe('WID-PRO')
    const order = (await engine.request('/orders', 'POST',
      { customer_id: admin.user.id, shipping_address: 'Tehran', items: [{ product_id: product.id, quantity: 3 }] }, t)).data as { id: number; total: number }
    expect(order.total).toBe(150)
    let products = (await engine.request('/products', 'GET', {}, t)).data as { items: Array<{ stock: number }> }
    expect(products.items[0].stock).toBe(7)
    // Overselling is rejected atomically.
    await expect(engine.request('/orders', 'POST',
      { customer_id: admin.user.id, items: [{ product_id: product.id, quantity: 99 }] }, t))
      .rejects.toMatchObject({ status: 409 })
    products = (await engine.request('/products', 'GET', {}, t)).data as { items: Array<{ stock: number }> }
    expect(products.items[0].stock).toBe(7)
    // Cancel restores stock; restoring the order takes it again.
    await engine.request(`/orders/${order.id}/status`, 'PATCH', { status: 'cancelled' }, t)
    products = (await engine.request('/products', 'GET', {}, t)).data as { items: Array<{ stock: number }> }
    expect(products.items[0].stock).toBe(10)
    await engine.request(`/orders/${order.id}/status`, 'PATCH', { status: 'pending' }, t)
    products = (await engine.request('/products', 'GET', {}, t)).data as { items: Array<{ stock: number }> }
    expect(products.items[0].stock).toBe(7)
    const dash = (await engine.request('/dashboard/summary?days=14', 'GET', {}, t)).data as { revenue: number; orders: number; series: unknown[] }
    expect(dash.revenue).toBe(150); expect(dash.orders).toBe(1); expect(dash.series).toHaveLength(14)
    const report = (await engine.request('/reports/summary', 'GET', {}, t)).data as { revenue: number; top_products: Array<{ name: string; quantity: number }> }
    expect(report.revenue).toBe(150)
    expect(report.top_products[0]).toEqual({ name: 'Widget Pro', quantity: 3 })
    const csv = (await engine.request('/reports/export.csv', 'GET', {}, t)).data as string
    expect(csv).toContain('order_number,customer_email,status,total,items,created_at')
    expect(csv).toContain('admin@local.test')
  })

  it('demo seed is opt-in and clearly labelled', async () => {
    const engine = new LocalEngine(memoryStorage())
    const admin = await makeAdmin(engine, true)
    const products = (await engine.request('/products?page_size=100', 'GET', {}, admin.access_token)).data as { items: Array<{ name: string; sku: string }> }
    expect(products.items.length).toBeGreaterThan(0)
    expect(products.items.every(p => p.name.startsWith('Demo') && p.sku.startsWith('DEMO-'))).toBe(true)
    const notes = (await engine.request('/notifications', 'GET', {}, admin.access_token)).data as { unread_count: number }
    expect(notes.unread_count).toBeGreaterThan(0)
  })

  it('notifications, settings, search and activities work', async () => {
    const engine = new LocalEngine(memoryStorage())
    const admin = await makeAdmin(engine)
    const t = admin.access_token
    const settings = (await engine.request('/settings', 'PATCH', { system_name: 'My Panel', low_stock_threshold: 3 }, t)).data as { system_name: string }
    expect(settings.system_name).toBe('My Panel')
    const search = (await engine.request('/search?q=admin', 'GET', {}, t)).data as { results: unknown[] }
    expect(search.results.length).toBeGreaterThan(0)
    const acts = (await engine.request('/activities', 'GET', {}, t)).data as { total: number }
    expect(acts.total).toBeGreaterThan(0)
    const notes = (await engine.request('/notifications', 'GET', {}, t)).data as { items: Array<{ id: number }>; unread_count: number }
    expect(notes.unread_count).toBeGreaterThan(0)
    await engine.request('/notifications/read-all', 'PATCH', {}, t)
    const after = (await engine.request('/notifications', 'GET', {}, t)).data as { unread_count: number }
    expect(after.unread_count).toBe(0)
  })
})

describe('local backup export/import', () => {
  it('round-trips data to a fresh device and validates bad files', async () => {
    const phone = new LocalEngine(memoryStorage())
    const admin = await makeAdmin(phone, true)
    const backup = phone.exportBackup()
    expect(backup).not.toContain('AdminPass123')
    const computer = new LocalEngine(memoryStorage())
    const result = computer.importBackup(backup)
    expect(result.users).toBe(1); expect(result.products).toBeGreaterThan(0)
    const login = await computer.request('/auth/login', 'POST', { email: 'admin@local.test', password: 'AdminPass123' })
    expect(login.status).toBe(200)
    expect(() => computer.importBackup('not json')).toThrow(LocalApiError)
    expect(() => computer.importBackup('{"format":"other","version":1,"data":{}}')).toThrow(LocalApiError)
    expect(() => computer.importBackup(JSON.stringify({ format: 'zeuspanel-local-backup', version: 1, data: { users: [{ id: 1 }], categories: [], products: [], orders: [], notifications: [], activities: [] } })))
      .toThrow(LocalApiError)
    expect(admin.user.role).toBe('admin')
  })
})
