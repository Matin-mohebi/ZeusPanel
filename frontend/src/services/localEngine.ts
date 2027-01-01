/**
 * ZeusPanel Local Server Mode engine.
 *
 * A complete, on-device implementation of the API surface the UI uses,
 * persisted in Web Storage (localStorage). This is what lets the installed
 * Android app run its server on the phone and the installed Windows app run
 * its server on the computer — no external backend, no server address.
 *
 * Security notes (honest limits of a local-only database):
 * - Passwords are never stored in plaintext: each is salted and hashed with
 *   PBKDF2-HMAC-SHA-256 (WebCrypto). Access/refresh/reset tokens are stored
 *   only as SHA-256 hashes.
 * - The database itself lives in the app's Web Storage, so anyone with
 *   unlocked access to the device/app profile can read or tamper with it.
 *   Local mode is a single-device convenience, not a multi-tenant server;
 *   use Remote server mode for shared/team deployments.
 * - Password reset has no mail server locally, so the reset token is shown
 *   on the device (like the backend's debug mode) instead of being emailed.
 */
import type { Category, Notification, Order, Product, Role, SystemSettings, User } from '../types'

export class LocalApiError extends Error {
  status: number
  constructor(message: string, status: number) { super(message); this.status = status }
}

export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const DB_KEY = 'zeus_local_db_v1'
export const BACKUP_FORMAT = 'zeuspanel-local-backup'

export const ROLE_PERMISSIONS: Record<Role, string[]> = {
  admin: ['dashboard:read', 'users:read', 'users:write', 'products:read', 'products:write', 'orders:read', 'orders:write', 'reports:read', 'settings:read', 'settings:write'],
  manager: ['dashboard:read', 'users:read', 'products:read', 'products:write', 'orders:read', 'orders:write', 'reports:read', 'settings:read'],
  viewer: ['dashboard:read', 'products:read', 'orders:read', 'reports:read'],
}

const DEFAULT_SETTINGS: SystemSettings = {
  system_name: 'ZeusPanel', support_email: 'support@zeuspanel.example.com',
  default_currency: 'USD', low_stock_threshold: 10, allow_registration: true, default_language: 'en',
}

interface LocalUser extends Omit<User, 'permissions'> { password_salt: string; password_hash: string; password_iterations: number }
interface LocalSession { id: string; user_id: number; user_agent: string; ip_address: string; created_at: string; expires_at: string; revoked_at: string | null; access_hash: string; access_expires_at: string; refresh_hash: string }
interface LocalReset { user_id: number; token_hash: string; expires_at: string; used_at: string | null }
interface LocalActivity { id: number; actor_user_id: number | null; action: string; entity: string; entity_id: string; detail: string; created_at: string }
interface LocalNotification extends Notification { user_id: number }

export interface LocalDb {
  version: 1
  counters: Record<string, number>
  users: LocalUser[]
  categories: Category[]
  products: Product[]
  orders: Order[]
  notifications: LocalNotification[]
  activities: LocalActivity[]
  sessions: LocalSession[]
  resets: LocalReset[]
  settings: SystemSettings
}

function emptyDb(): LocalDb {
  return { version: 1, counters: {}, users: [], categories: [], products: [], orders: [], notifications: [], activities: [], sessions: [], resets: [], settings: { ...DEFAULT_SETTINGS } }
}

function memoryStorage(): KeyValueStorage {
  const map = new Map<string, string>()
  return { getItem: k => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v) }, removeItem: k => { map.delete(k) } }
}

function defaultStorage(): KeyValueStorage {
  try {
    if (typeof localStorage !== 'undefined') {
      const probe = '__zeus_probe__'; localStorage.setItem(probe, '1'); localStorage.removeItem(probe)
      return localStorage
    }
  } catch { /* restricted webview storage: fall back to memory for the session */ }
  return memoryStorage()
}

// ---------------------------------------------------------------- crypto
const enc = new TextEncoder()
function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}
function randomHex(bytes = 32): string {
  const arr = new Uint8Array(bytes); crypto.getRandomValues(arr); return toHex(arr.buffer)
}
async function sha256(text: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(text)))
}
const PBKDF2_ITERATIONS = 120_000
async function hashPassword(password: string, saltHex: string, iterations: number): Promise<string> {
  const salt = new Uint8Array(saltHex.match(/.{2}/g)!.map(h => parseInt(h, 16)))
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  return toHex(bits)
}
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
async function verifyPassword(password: string, user: LocalUser): Promise<boolean> {
  return timingSafeEqual(await hashPassword(password, user.password_salt, user.password_iterations), user.password_hash)
}
function validatePassword(password: unknown): string {
  const value = String(password ?? '')
  if (value.length < 8 || value.length > 128 || !/[A-Z]/.test(value) || !/[a-z]/.test(value) || !/\d/.test(value)) {
    throw new LocalApiError('Password must be at least 8 characters with uppercase, lowercase and a digit', 422)
  }
  return value
}

// ---------------------------------------------------------------- helpers
const nowIso = () => new Date().toISOString()
const round2 = (n: number) => Math.round(n * 100) / 100
function fail(message: string, status: number): never { throw new LocalApiError(message, status) }
function requireString(value: unknown, field: string, min = 2, max = 300): string {
  const text = String(value ?? '').trim()
  if (text.length < min || text.length > max) fail(`${field} must be between ${min} and ${max} characters`, 422)
  return text
}
function requireEmail(value: unknown): string {
  const email = String(value ?? '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Invalid email address', 422)
  return email
}
function paginate<T>(items: T[], params: URLSearchParams) {
  const page = Math.max(1, Number(params.get('page') || 1) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(params.get('page_size') || 10) || 10))
  const total = items.length
  const pages = total ? Math.max(1, Math.ceil(total / pageSize)) : 1
  return { items: items.slice((page - 1) * pageSize, page * pageSize), total, page, pages }
}
const byNewest = <T extends { created_at: string; id: number }>(a: T, b: T) =>
  b.created_at.localeCompare(a.created_at) || b.id - a.id

export class LocalEngine {
  private storage: KeyValueStorage
  private db: LocalDb

  constructor(storage: KeyValueStorage = defaultStorage()) {
    this.storage = storage
    this.db = this.load()
  }

  private load(): LocalDb {
    try {
      const raw = this.storage.getItem(DB_KEY)
      if (!raw) return emptyDb()
      const parsed = JSON.parse(raw) as LocalDb
      if (parsed.version !== 1 || !Array.isArray(parsed.users)) return emptyDb()
      return { ...emptyDb(), ...parsed, settings: { ...DEFAULT_SETTINGS, ...parsed.settings } }
    } catch { return emptyDb() }
  }

  private save() { this.storage.setItem(DB_KEY, JSON.stringify(this.db)) }
  private nextId(kind: string): number {
    this.db.counters[kind] = (this.db.counters[kind] || 0) + 1
    return this.db.counters[kind]
  }
  hasUsers(): boolean { return this.db.users.length > 0 }

  // -------------------------------------------------------------- shaping
  private publicUser(u: LocalUser): User {
    return { id: u.id, name: u.name, email: u.email, role: u.role, is_active: u.is_active, language: u.language, created_at: u.created_at }
  }
  private userWithPermissions(u: LocalUser): User {
    return { ...this.publicUser(u), permissions: [...ROLE_PERMISSIONS[u.role]].sort() }
  }
  private publicProduct(p: Product): Product {
    const category = this.db.categories.find(c => c.id === p.category_id) || null
    return { ...p, category: category ? { ...category } : null }
  }
  private publicOrder(o: Order): Order {
    const customer = this.db.users.find(u => u.id === o.customer_id)
    return { ...o, items: o.items.map(i => ({ ...i })), customer: customer ? this.publicUser(customer) : null }
  }
  private audit(actorId: number | null, action: string, entity: string, entityId: string | number, detail: string) {
    this.db.activities.push({ id: this.nextId('activity'), actor_user_id: actorId, action, entity, entity_id: String(entityId), detail, created_at: nowIso() })
  }
  private notifyStaff(title: string, message: string, type: string, link: string) {
    for (const u of this.db.users.filter(x => (x.role === 'admin' || x.role === 'manager') && x.is_active)) {
      this.db.notifications.push({ id: this.nextId('notification'), user_id: u.id, title, message, type, link, is_read: false, created_at: nowIso() })
    }
  }

  // ---------------------------------------------------------------- auth
  private async createSession(user: LocalUser, userAgent = 'ZeusPanel local device') {
    const access = randomHex(); const refresh = randomHex()
    const created = new Date()
    const session: LocalSession = {
      id: randomHex(16), user_id: user.id, user_agent: userAgent.slice(0, 300), ip_address: 'local-device',
      created_at: created.toISOString(), expires_at: new Date(created.getTime() + 7 * 86400_000).toISOString(),
      revoked_at: null, access_hash: await sha256(access),
      access_expires_at: new Date(created.getTime() + 15 * 60_000).toISOString(),
      refresh_hash: await sha256(refresh),
    }
    this.db.sessions.push(session)
    return { access_token: access, refresh_token: refresh, user: this.userWithPermissions(user) }
  }

  private async currentUser(token: string): Promise<LocalUser> {
    if (!token) fail('Invalid or expired credentials', 401)
    const hash = await sha256(token)
    const session = this.db.sessions.find(s => s.access_hash === hash && !s.revoked_at && s.access_expires_at > nowIso())
    if (!session) fail('Invalid or expired credentials', 401)
    const user = this.db.users.find(u => u.id === session!.user_id)
    if (!user || !user.is_active) fail('Invalid or expired credentials', 401)
    return user!
  }
  private require(user: LocalUser, permission: string) {
    if (!ROLE_PERMISSIONS[user.role].includes(permission)) fail('Insufficient permissions', 403)
  }

  private seedDemo(admin: LocalUser) {
    const cats: Category[] = [
      { id: this.nextId('category'), name: 'Demo · Infrastructure', description: 'Demo category (local seed)' },
      { id: this.nextId('category'), name: 'Demo · Subscriptions', description: 'Demo category (local seed)' },
      { id: this.nextId('category'), name: 'Demo · Security', description: 'Demo category (local seed)' },
    ]
    this.db.categories.push(...cats)
    const pdata: Array<[string, string, number, number, number]> = [
      ['Demo Cloud Compute Pro', 'DEMO-CLD-PRO', 0, 129, 42], ['Demo Edge Router X1', 'DEMO-NET-X1', 0, 349, 8],
      ['Demo Team Workspace', 'DEMO-SUB-TEAM', 1, 49, 180], ['Demo Enterprise License', 'DEMO-SUB-ENT', 1, 599, 24],
      ['Demo Zero Trust Gateway', 'DEMO-SEC-ZT', 2, 219, 6], ['Demo Hardware Key Duo', 'DEMO-SEC-KEY', 2, 65, 64],
    ]
    const products: Product[] = pdata.map(([name, sku, ci, price, stock]) => ({
      id: this.nextId('product'), name, sku, category_id: cats[ci].id, price, stock, status: 'active', created_at: nowIso(),
    }))
    this.db.products.push(...products)
    const statuses = ['delivered', 'delivered', 'shipped', 'processing', 'pending', 'delivered', 'cancelled']
    for (let i = 0; i < 14; i++) {
      const product = products[i % products.length]; const qty = (i % 3) + 1
      const created = new Date(Date.now() - ((13 - i) % 14) * 86400_000 - (i % 9) * 3600_000)
      const order: Order = {
        id: this.nextId('order'), order_number: `ZP-DEMO-${String(i + 1).padStart(4, '0')}`, customer_id: admin.id,
        status: statuses[i % statuses.length], total: round2(Number(product.price) * qty),
        shipping_address: 'Demo address', created_at: created.toISOString(),
        items: [{ id: this.nextId('orderItem'), product_id: product.id, product_name: product.name, unit_price: product.price, quantity: qty }],
      }
      this.db.orders.push(order)
      this.db.activities.push({ id: this.nextId('activity'), actor_user_id: admin.id, action: 'order.created', entity: 'order', entity_id: String(order.id), detail: `${order.order_number} placed (${order.status})`, created_at: created.toISOString() })
    }
    this.db.notifications.push({ id: this.nextId('notification'), user_id: admin.id, title: 'Welcome to Local Server Mode', message: 'This device is your ZeusPanel server. Demo data is clearly labelled “Demo” and can be deleted anytime.', type: 'system', link: '/dashboard', is_read: false, created_at: nowIso() })
  }

  // ------------------------------------------------------------- routing
  /** Handles one API call. Returns { status, data }; data is undefined for 204. */
  async request(path: string, method = 'GET', body: Record<string, unknown> = {}, token = ''): Promise<{ status: number; data?: unknown }> {
    const [pathname, query = ''] = path.split('?')
    const params = new URLSearchParams(query)
    const seg = pathname.split('/').filter(Boolean)
    const verb = method.toUpperCase()
    try {
      const result = await this.route(seg, verb, body, params, token)
      this.save()
      return result
    } catch (err) {
      this.save()
      throw err
    }
  }

  private async route(seg: string[], verb: string, body: Record<string, unknown>, params: URLSearchParams, token: string): Promise<{ status: number; data?: unknown }> {
    const [head, a, b] = seg
    // ---- public auth endpoints
    if (head === 'auth' && verb === 'POST' && a === 'register') return { status: 201, data: await this.register(body) }
    if (head === 'auth' && verb === 'POST' && a === 'login') return { status: 200, data: await this.login(body) }
    if (head === 'auth' && verb === 'POST' && a === 'refresh') return { status: 200, data: await this.refresh(body) }
    if (head === 'auth' && verb === 'POST' && a === 'logout') { await this.logout(body, token); return { status: 204 } }
    if (head === 'auth' && verb === 'POST' && a === 'forgot-password') return { status: 200, data: await this.forgot(body) }
    if (head === 'auth' && verb === 'POST' && a === 'reset-password') { await this.reset(body); return { status: 204 } }

    const user = await this.currentUser(token)

    if (head === 'auth' && a === 'me' && verb === 'GET') return { status: 200, data: this.userWithPermissions(user) }
    if (head === 'auth' && a === 'me' && verb === 'PATCH') {
      if (body.name !== undefined) user.name = requireString(body.name, 'Name', 2, 100)
      if (body.language !== undefined) {
        if (body.language !== 'en' && body.language !== 'fa') fail('Language must be en or fa', 422)
        user.language = body.language as 'en' | 'fa'
      }
      return { status: 200, data: this.publicUser(user) }
    }
    if (head === 'auth' && a === 'change-password' && verb === 'POST') return { status: 200, data: await this.changePassword(user, body) }
    if (head === 'auth' && a === 'sessions' && verb === 'GET') {
      return { status: 200, data: this.db.sessions.filter(s => s.user_id === user.id && !s.revoked_at)
        .sort((x, y) => y.created_at.localeCompare(x.created_at))
        .map(s => ({ id: s.id, user_agent: s.user_agent, ip_address: s.ip_address, created_at: s.created_at, expires_at: s.expires_at, revoked_at: s.revoked_at })) }
    }
    if (head === 'auth' && a === 'sessions' && b && verb === 'DELETE') {
      const s = this.db.sessions.find(x => x.id === b && x.user_id === user.id)
      if (!s) fail('Session not found', 404)
      s!.revoked_at = nowIso(); return { status: 204 }
    }

    if (head === 'dashboard' && a === 'summary' && verb === 'GET') { this.require(user, 'dashboard:read'); return { status: 200, data: this.dashboard(params) } }
    if (head === 'reports' && a === 'summary' && verb === 'GET') { this.require(user, 'reports:read'); return { status: 200, data: this.report(params) } }
    if (head === 'reports' && a === 'export.csv' && verb === 'GET') { this.require(user, 'reports:read'); return { status: 200, data: this.reportCsv(params) } }
    if (head === 'activities' && verb === 'GET') { this.require(user, 'dashboard:read'); return { status: 200, data: this.activities(params) } }
    if (head === 'search' && verb === 'GET') return { status: 200, data: this.search(user, params) }
    if (head === 'settings' && verb === 'GET') { this.require(user, 'settings:read'); return { status: 200, data: { ...this.db.settings } } }
    if (head === 'settings' && verb === 'PATCH') { this.require(user, 'settings:write'); return { status: 200, data: this.updateSettings(user, body) } }
    if (head === 'users') return this.usersRoute(user, verb, a, body, params)
    if (head === 'categories') return this.categoriesRoute(user, verb, a, body)
    if (head === 'products') return this.productsRoute(user, verb, a, body, params)
    if (head === 'orders') return this.ordersRoute(user, verb, a, b, body, params)
    if (head === 'notifications') return this.notificationsRoute(user, verb, a, b, params)
    return fail('Not found', 404)
  }

  private async register(body: Record<string, unknown>) {
    const firstRun = this.db.users.length === 0
    if (!firstRun && this.db.settings.allow_registration === false) fail('Registration is disabled by administrator', 403)
    const email = requireEmail(body.email)
    if (this.db.users.some(u => u.email === email)) fail('Email already registered', 409)
    const password = validatePassword(body.password)
    const salt = randomHex(16)
    const user: LocalUser = {
      id: this.nextId('user'), name: requireString(body.name, 'Name', 2, 100), email,
      role: firstRun ? 'admin' : 'viewer', is_active: true,
      language: body.language === 'fa' ? 'fa' : 'en', created_at: nowIso(),
      password_salt: salt, password_hash: await hashPassword(password, salt, PBKDF2_ITERATIONS),
      password_iterations: PBKDF2_ITERATIONS,
    }
    this.db.users.push(user)
    this.audit(user.id, 'user.registered', 'user', user.id, `${user.name} registered`)
    if (firstRun && body.seed_demo === true) this.seedDemo(user)
    this.notifyStaff('New user registered', `${user.name} created an account.`, 'user', '/users')
    return this.createSession(user)
  }

  private async login(body: Record<string, unknown>) {
    const email = String(body.email ?? '').trim().toLowerCase()
    const user = this.db.users.find(u => u.email === email)
    if (!user || !(await verifyPassword(String(body.password ?? ''), user))) fail('Invalid email or password', 401)
    if (!user!.is_active) fail('Account is deactivated', 403)
    this.audit(user!.id, 'auth.login', 'session', user!.id, 'Signed in')
    return this.createSession(user!)
  }

  private async refresh(body: Record<string, unknown>) {
    const raw = String(body.refresh_token ?? '')
    if (!raw) fail('Invalid refresh token', 401)
    const hash = await sha256(raw)
    const session = this.db.sessions.find(s => s.refresh_hash === hash && !s.revoked_at && s.expires_at > nowIso())
    if (!session) fail('Invalid refresh token', 401)
    const user = this.db.users.find(u => u.id === session!.user_id)
    if (!user || !user.is_active) fail('Account unavailable', 401)
    session!.revoked_at = nowIso()
    return this.createSession(user!, session!.user_agent)
  }

  private async logout(body: Record<string, unknown>, token: string) {
    const raw = String(body.refresh_token ?? '')
    if (raw) {
      const hash = await sha256(raw)
      const s = this.db.sessions.find(x => x.refresh_hash === hash && !x.revoked_at)
      if (s) s.revoked_at = nowIso()
    } else if (token) {
      const hash = await sha256(token)
      const s = this.db.sessions.find(x => x.access_hash === hash && !x.revoked_at)
      if (s) s.revoked_at = nowIso()
    }
  }

  private async changePassword(user: LocalUser, body: Record<string, unknown>) {
    if (!(await verifyPassword(String(body.current_password ?? ''), user))) fail('Current password is incorrect', 400)
    const password = validatePassword(body.new_password)
    user.password_salt = randomHex(16)
    user.password_iterations = PBKDF2_ITERATIONS
    user.password_hash = await hashPassword(password, user.password_salt, user.password_iterations)
    for (const s of this.db.sessions.filter(x => x.user_id === user.id && !x.revoked_at)) s.revoked_at = nowIso()
    this.audit(user.id, 'auth.password_changed', 'user', user.id, 'Password updated')
    return this.createSession(user, 'Password change session')
  }

  private async forgot(body: Record<string, unknown>) {
    const email = String(body.email ?? '').trim().toLowerCase()
    const user = this.db.users.find(u => u.email === email)
    const result: Record<string, unknown> = { message: 'If an account exists, password reset instructions have been generated.' }
    if (user && user.is_active) {
      const raw = randomHex()
      this.db.resets.push({ user_id: user.id, token_hash: await sha256(raw), expires_at: new Date(Date.now() + 30 * 60_000).toISOString(), used_at: null })
      // No mail server on-device: surface the token locally (documented).
      result.dev_reset_token = raw
    }
    return result
  }

  private async reset(body: Record<string, unknown>) {
    const password = validatePassword(body.password)
    const hash = await sha256(String(body.token ?? ''))
    const record = this.db.resets.find(r => r.token_hash === hash && !r.used_at && r.expires_at > nowIso())
    if (!record) fail('Invalid or expired reset token', 400)
    const user = this.db.users.find(u => u.id === record!.user_id)
    if (!user) fail('Invalid or expired reset token', 400)
    user!.password_salt = randomHex(16)
    user!.password_iterations = PBKDF2_ITERATIONS
    user!.password_hash = await hashPassword(password, user!.password_salt, user!.password_iterations)
    record!.used_at = nowIso()
    for (const s of this.db.sessions.filter(x => x.user_id === user!.id && !x.revoked_at)) s.revoked_at = nowIso()
    this.audit(user!.id, 'auth.password_reset', 'user', user!.id, 'Password reset')
  }

  // --------------------------------------------------------------- users
  private async usersRoute(actor: LocalUser, verb: string, id: string | undefined, body: Record<string, unknown>, params: URLSearchParams) {
    if (verb === 'GET' && !id) {
      this.require(actor, 'users:read')
      const q = (params.get('q') || '').toLowerCase(); const role = params.get('role') || ''
      const active = params.get('is_active')
      const items = this.db.users.filter(u =>
        (!q || u.name.toLowerCase().includes(q) || u.email.includes(q)) &&
        (!role || u.role === role) &&
        (active === null || u.is_active === (active === 'true'))).sort(byNewest)
      const page = paginate(items, params)
      return { status: 200, data: { ...page, items: page.items.map(u => this.publicUser(u)) } }
    }
    if (verb === 'POST' && !id) {
      this.require(actor, 'users:write')
      const email = requireEmail(body.email)
      if (this.db.users.some(u => u.email === email)) fail('Email already exists', 409)
      const role = (body.role as Role) || 'viewer'
      if (!['admin', 'manager', 'viewer'].includes(role)) fail('Role must be admin, manager or viewer', 422)
      const language = (body.language as string) || 'en'
      if (language !== 'en' && language !== 'fa') fail('Language must be en or fa', 422)
      const password = validatePassword(body.password); const salt = randomHex(16)
      const user: LocalUser = {
        id: this.nextId('user'), name: requireString(body.name, 'Name', 2, 100), email, role,
        is_active: body.is_active !== false, language: language as 'en' | 'fa', created_at: nowIso(),
        password_salt: salt, password_hash: await hashPassword(password, salt, PBKDF2_ITERATIONS),
        password_iterations: PBKDF2_ITERATIONS,
      }
      this.db.users.push(user)
      this.audit(actor.id, 'user.created', 'user', user.id, `Created ${user.name}`)
      this.notifyStaff('User created', `${actor.name} added ${user.name} (${user.role}).`, 'user', '/users')
      return { status: 201, data: this.publicUser(user) }
    }
    const user = this.db.users.find(u => u.id === Number(id))
    if (verb === 'GET') { this.require(actor, 'users:read'); if (!user) fail('User not found', 404); return { status: 200, data: this.publicUser(user!) } }
    if (verb === 'PATCH') {
      this.require(actor, 'users:write'); if (!user) fail('User not found', 404)
      if (body.role !== undefined) {
        if (!['admin', 'manager', 'viewer'].includes(body.role as string)) fail('Role must be admin, manager or viewer', 422)
        user!.role = body.role as Role
      }
      if (body.language !== undefined) {
        if (body.language !== 'en' && body.language !== 'fa') fail('Language must be en or fa', 422)
        user!.language = body.language as 'en' | 'fa'
      }
      if (body.name !== undefined) user!.name = requireString(body.name, 'Name', 2, 100)
      if (body.is_active !== undefined) {
        if (user!.id === actor.id && body.is_active === false) fail('You cannot deactivate your own account', 400)
        user!.is_active = Boolean(body.is_active)
      }
      if (body.email !== undefined) {
        const email = requireEmail(body.email)
        if (this.db.users.some(u => u.email === email && u.id !== user!.id)) fail('Email already exists', 409)
        user!.email = email
      }
      this.audit(actor.id, 'user.updated', 'user', user!.id, `Updated ${user!.name}`)
      return { status: 200, data: this.publicUser(user!) }
    }
    if (verb === 'DELETE') {
      this.require(actor, 'users:write'); if (!user) fail('User not found', 404)
      if (user!.id === actor.id) fail('You cannot delete your own account', 400)
      if (this.db.orders.some(o => o.customer_id === user!.id)) fail('User has orders; deactivate the account instead', 409)
      this.db.users = this.db.users.filter(u => u.id !== user!.id)
      this.db.notifications = this.db.notifications.filter(n => n.user_id !== user!.id)
      this.db.sessions = this.db.sessions.filter(s => s.user_id !== user!.id)
      this.audit(actor.id, 'user.deleted', 'user', user!.id, `Deleted ${user!.name}`)
      return { status: 204 }
    }
    return fail('Not found', 404)
  }

  // ----------------------------------------------------------- catalogue
  private categoriesRoute(actor: LocalUser, verb: string, id: string | undefined, body: Record<string, unknown>) {
    if (verb === 'GET' && !id) {
      return { status: 200, data: [...this.db.categories].sort((a, b) => a.name.localeCompare(b.name)).map(c => ({ ...c })) }
    }
    if (verb === 'POST' && !id) {
      this.require(actor, 'products:write')
      const name = requireString(body.name, 'Category name', 2, 100)
      if (this.db.categories.some(c => c.name === name)) fail('Category already exists', 409)
      const cat: Category = { id: this.nextId('category'), name, description: String(body.description ?? '').slice(0, 255) }
      this.db.categories.push(cat)
      this.audit(actor.id, 'category.created', 'category', cat.id, `Created category ${cat.name}`)
      return { status: 201, data: { ...cat } }
    }
    if (verb === 'DELETE' && id) {
      this.require(actor, 'products:write')
      const cat = this.db.categories.find(c => c.id === Number(id))
      if (!cat) fail('Category not found', 404)
      if (this.db.products.some(p => p.category_id === cat!.id)) fail('Category contains products', 409)
      this.db.categories = this.db.categories.filter(c => c.id !== cat!.id)
      this.audit(actor.id, 'category.deleted', 'category', cat!.id, `Deleted category ${cat!.name}`)
      return { status: 204 }
    }
    return fail('Not found', 404)
  }

  private validateProduct(data: Record<string, unknown>) {
    if (data.status !== undefined && !['active', 'draft', 'archived'].includes(data.status as string)) fail('Invalid product status', 422)
    if (data.category_id !== undefined && !this.db.categories.some(c => c.id === Number(data.category_id))) fail('Category not found', 404)
    if (data.sku !== undefined) data.sku = requireString(data.sku, 'SKU', 2, 60).toUpperCase()
    if (data.name !== undefined) data.name = requireString(data.name, 'Name', 2, 160)
    if (data.price !== undefined && (!(Number(data.price) >= 0) || Number(data.price) > 100_000_000)) fail('Invalid price', 422)
    if (data.stock !== undefined && (!Number.isInteger(Number(data.stock)) || Number(data.stock) < 0 || Number(data.stock) > 10_000_000)) fail('Invalid stock', 422)
  }

  private productsRoute(actor: LocalUser, verb: string, id: string | undefined, body: Record<string, unknown>, params: URLSearchParams) {
    if (verb === 'GET' && !id) {
      const q = (params.get('q') || '').toLowerCase(); const cat = params.get('category_id'); const status = params.get('status') || ''
      const items = this.db.products.filter(p =>
        (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)) &&
        (!cat || p.category_id === Number(cat)) && (!status || p.status === status)).sort(byNewest)
      const page = paginate(items, params)
      return { status: 200, data: { ...page, items: page.items.map(p => this.publicProduct(p)) } }
    }
    if (verb === 'POST' && !id) {
      this.require(actor, 'products:write')
      const data = { ...body }; this.validateProduct(data)
      if (this.db.products.some(p => p.sku === data.sku)) fail('SKU already exists', 409)
      const product: Product = {
        id: this.nextId('product'), name: data.name as string, sku: data.sku as string,
        category_id: Number(data.category_id), price: round2(Number(data.price)), stock: Number(data.stock),
        status: (data.status as string) || 'active', created_at: nowIso(),
      }
      this.db.products.push(product)
      this.audit(actor.id, 'product.created', 'product', product.id, `Created ${product.name}`)
      return { status: 201, data: this.publicProduct(product) }
    }
    const product = this.db.products.find(p => p.id === Number(id))
    if (verb === 'PATCH' && id) {
      this.require(actor, 'products:write'); if (!product) fail('Product not found', 404)
      const data = { ...body }; this.validateProduct(data)
      if (data.sku !== undefined && this.db.products.some(p => p.sku === data.sku && p.id !== product!.id)) fail('SKU already exists', 409)
      for (const key of ['name', 'sku', 'status'] as const) if (data[key] !== undefined) product![key] = data[key] as never
      if (data.category_id !== undefined) product!.category_id = Number(data.category_id)
      if (data.price !== undefined) product!.price = round2(Number(data.price))
      if (data.stock !== undefined) product!.stock = Number(data.stock)
      this.audit(actor.id, 'product.updated', 'product', product!.id, `Updated ${product!.name}`)
      return { status: 200, data: this.publicProduct(product!) }
    }
    if (verb === 'DELETE' && id) {
      this.require(actor, 'products:write'); if (!product) fail('Product not found', 404)
      if (this.db.orders.some(o => o.items.some(i => i.product_id === product!.id))) fail('Product belongs to orders; archive it instead', 409)
      this.db.products = this.db.products.filter(p => p.id !== product!.id)
      this.audit(actor.id, 'product.deleted', 'product', product!.id, `Deleted ${product!.name}`)
      return { status: 204 }
    }
    return fail('Not found', 404)
  }

  // -------------------------------------------------------------- orders
  private ordersRoute(actor: LocalUser, verb: string, id: string | undefined, sub: string | undefined, body: Record<string, unknown>, params: URLSearchParams) {
    if (verb === 'GET' && !id) {
      const q = (params.get('q') || '').toLowerCase(); const status = params.get('status') || ''
      const from = params.get('date_from'); const to = params.get('date_to')
      const items = this.db.orders.filter(o => {
        const customer = this.db.users.find(u => u.id === o.customer_id)
        return (!q || o.order_number.toLowerCase().includes(q) || customer?.name.toLowerCase().includes(q) || customer?.email.includes(q)) &&
          (!status || o.status === status) &&
          (!from || o.created_at >= new Date(from).toISOString()) &&
          (!to || o.created_at <= new Date(`${to}T23:59:59`).toISOString())
      }).sort(byNewest)
      const page = paginate(items, params)
      return { status: 200, data: { ...page, items: page.items.map(o => this.publicOrder(o)) } }
    }
    if (verb === 'GET' && id && !sub) {
      const order = this.db.orders.find(o => o.id === Number(id))
      if (!order) fail('Order not found', 404)
      return { status: 200, data: this.publicOrder(order!) }
    }
    if (verb === 'POST' && !id) {
      this.require(actor, 'orders:write')
      const customerId = Number(body.customer_id)
      if (!this.db.users.some(u => u.id === customerId)) fail('Customer not found', 404)
      const lines = body.items as Array<{ product_id: number; quantity: number }> | undefined
      if (!Array.isArray(lines) || lines.length === 0) fail('Order needs at least one item', 422)
      // Validate everything (aggregating duplicate lines) before touching stock.
      const wanted = new Map<number, number>()
      for (const line of lines!) {
        const qty = Number(line.quantity)
        if (!Number.isInteger(qty) || qty < 1 || qty > 10_000) fail('Invalid quantity', 422)
        wanted.set(Number(line.product_id), (wanted.get(Number(line.product_id)) || 0) + qty)
      }
      for (const [productId, qty] of wanted) {
        const product = this.db.products.find(p => p.id === productId)
        if (!product || product.status !== 'active') fail(`Product ${productId} is unavailable`, 400)
        if (product!.stock < qty) fail(`Insufficient stock for ${product!.name}`, 409)
      }
      let total = 0
      const items = lines!.map(line => {
        const product = this.db.products.find(p => p.id === Number(line.product_id))!
        total += Number(product.price) * Number(line.quantity)
        return { id: this.nextId('orderItem'), product_id: product.id, product_name: product.name, unit_price: product.price, quantity: Number(line.quantity) }
      })
      for (const [productId, qty] of wanted) this.db.products.find(p => p.id === productId)!.stock -= qty
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
      let seq = this.db.orders.length + 1
      let number = `ZP-${stamp}-${String(seq).padStart(4, '0')}`
      while (this.db.orders.some(o => o.order_number === number)) { seq++; number = `ZP-${stamp}-${String(seq).padStart(4, '0')}` }
      const order: Order = {
        id: this.nextId('order'), order_number: number, customer_id: customerId, status: 'pending',
        total: round2(total), shipping_address: String(body.shipping_address ?? '').slice(0, 300),
        created_at: nowIso(), items,
      }
      this.db.orders.push(order)
      this.audit(actor.id, 'order.created', 'order', order.id, `Created ${number} ($${total.toLocaleString('en-US', { minimumFractionDigits: 2 })})`)
      this.notifyStaff('New order received', `Order ${number} for $${round2(total).toLocaleString('en-US', { minimumFractionDigits: 2 })} was placed.`, 'order', '/orders')
      return { status: 201, data: this.publicOrder(order) }
    }
    if (verb === 'PATCH' && id && sub === 'status') {
      this.require(actor, 'orders:write')
      const status = String(body.status ?? '')
      if (!['pending', 'processing', 'shipped', 'delivered', 'cancelled'].includes(status)) fail('Invalid order status', 422)
      const order = this.db.orders.find(o => o.id === Number(id))
      if (!order) fail('Order not found', 404)
      const old = order!.status
      if (old !== 'cancelled' && status === 'cancelled') {
        for (const line of order!.items) {
          const product = this.db.products.find(p => p.id === line.product_id)
          if (product) product.stock += line.quantity
        }
      } else if (old === 'cancelled' && status !== 'cancelled') {
        const wanted = new Map<number, number>()
        for (const line of order!.items) wanted.set(line.product_id, (wanted.get(line.product_id) || 0) + line.quantity)
        for (const [productId, qty] of wanted) {
          const product = this.db.products.find(p => p.id === productId)
          const line = order!.items.find(i => i.product_id === productId)!
          if (!product || product.stock < qty) fail(`Insufficient stock to restore ${line.product_name}`, 409)
        }
        for (const [productId, qty] of wanted) this.db.products.find(p => p.id === productId)!.stock -= qty
      }
      order!.status = status
      this.audit(actor.id, 'order.status_changed', 'order', order!.id, `${order!.order_number}: ${old} → ${status}`)
      this.notifyStaff('Order status updated', `${order!.order_number} moved from ${old} to ${status}.`, 'order', '/orders')
      return { status: 200, data: this.publicOrder(order!) }
    }
    return fail('Not found', 404)
  }

  // -------------------------------------------------------- notifications
  private notificationsRoute(user: LocalUser, verb: string, id: string | undefined, sub: string | undefined, params: URLSearchParams) {
    if (verb === 'GET' && !id) {
      const unread = params.get('unread')
      const items = this.db.notifications.filter(n => n.user_id === user.id &&
        (unread === null || n.is_read === !(unread === 'true'))).sort(byNewest)
      const page = paginate(items, params)
      return { status: 200, data: { ...page, items: page.items.map(({ user_id: _u, ...n }) => n),
        unread_count: this.db.notifications.filter(n => n.user_id === user.id && !n.is_read).length } }
    }
    if (verb === 'PATCH' && id === 'read-all') {
      let updated = 0
      for (const n of this.db.notifications.filter(x => x.user_id === user.id && !x.is_read)) { n.is_read = true; updated++ }
      return { status: 200, data: { updated } }
    }
    const note = this.db.notifications.find(n => n.id === Number(id) && n.user_id === user.id)
    if (verb === 'PATCH' && sub === 'read') {
      if (!note) fail('Notification not found', 404)
      note!.is_read = true
      const { user_id: _u, ...pub } = note!
      return { status: 200, data: pub }
    }
    if (verb === 'DELETE' && id) {
      if (!note) fail('Notification not found', 404)
      this.db.notifications = this.db.notifications.filter(n => n.id !== note!.id)
      return { status: 204 }
    }
    return fail('Not found', 404)
  }

  // ------------------------------------------------- dashboard & reports
  private series(days: number) {
    const today = new Date(); today.setUTCHours(0, 0, 0, 0)
    return Array.from({ length: days }, (_, i) => {
      const date = new Date(today.getTime() - (days - 1 - i) * 86400_000).toISOString().slice(0, 10)
      const dayOrders = this.db.orders.filter(o => o.created_at.slice(0, 10) === date)
      return {
        date, orders: dayOrders.length,
        revenue: round2(dayOrders.filter(o => o.status !== 'cancelled').reduce((s, o) => s + Number(o.total), 0)),
        new_users: this.db.users.filter(u => u.created_at.slice(0, 10) === date).length,
      }
    })
  }

  private dashboard(params: URLSearchParams) {
    const days = Math.min(90, Math.max(7, Number(params.get('days') || 14) || 14))
    const byStatus = new Map<string, number>()
    for (const o of this.db.orders) byStatus.set(o.status, (byStatus.get(o.status) || 0) + 1)
    const threshold = Number(this.db.settings.low_stock_threshold ?? 10)
    return {
      users: this.db.users.length,
      active_users: this.db.users.filter(u => u.is_active).length,
      orders: this.db.orders.length,
      products: this.db.products.length,
      revenue: round2(this.db.orders.filter(o => o.status !== 'cancelled').reduce((s, o) => s + Number(o.total), 0)),
      orders_by_status: [...byStatus].map(([status, count]) => ({ status, count })),
      series: this.series(days),
      recent_activities: [...this.db.activities].sort(byNewest).slice(0, 8).map(a => ({
        id: a.id, action: a.action, entity: a.entity, entity_id: a.entity_id, detail: a.detail,
        actor_name: this.db.users.find(u => u.id === a.actor_user_id)?.name ?? null, created_at: a.created_at,
      })),
      low_stock: this.db.products.filter(p => p.stock <= threshold).sort((a, b) => a.stock - b.stock)
        .slice(0, 5).map(p => ({ id: p.id, name: p.name, sku: p.sku, stock: p.stock })),
    }
  }

  private report(params: URLSearchParams) {
    const from = params.get('date_from'); const to = params.get('date_to')
    const inRange = (iso: string) => (!from || iso >= new Date(from).toISOString()) && (!to || iso <= new Date(`${to}T23:59:59`).toISOString())
    const orders = this.db.orders.filter(o => inRange(o.created_at))
    const live = orders.filter(o => o.status !== 'cancelled')
    const revenue = round2(live.reduce((s, o) => s + Number(o.total), 0))
    const statusCounts = new Map<string, number>(); const top = new Map<string, number>()
    for (const o of orders) statusCounts.set(o.status, (statusCounts.get(o.status) || 0) + 1)
    for (const o of live) for (const line of o.items) { const pname = line.product_name || `#${line.product_id}`; top.set(pname, (top.get(pname) || 0) + line.quantity) }
    const end = to ? new Date(`${to}T00:00:00Z`) : new Date()
    const start = from ? new Date(`${from}T00:00:00Z`) : new Date(end.getTime() - 29 * 86400_000)
    const span = Math.min(366, Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400_000) + 1))
    const series = this.series(Math.min(366, Math.max(span, Math.round((Date.now() - start.getTime()) / 86400_000) + 1)))
      .filter(x => x.date >= start.toISOString().slice(0, 10) && x.date <= end.toISOString().slice(0, 10))
    return {
      revenue, orders: orders.length,
      users: this.db.users.filter(u => inRange(u.created_at)).length,
      average_order: round2(revenue / Math.max(1, live.length)),
      status_counts: [...statusCounts].map(([status, count]) => ({ status, count })),
      top_products: [...top].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, quantity]) => ({ name, quantity })),
      series,
    }
  }

  private reportCsv(params: URLSearchParams): string {
    const from = params.get('date_from'); const to = params.get('date_to')
    const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
    const rows = [['order_number', 'customer_email', 'status', 'total', 'items', 'created_at'].join(',')]
    const orders = this.db.orders.filter(o =>
      (!from || o.created_at >= new Date(from).toISOString()) &&
      (!to || o.created_at <= new Date(`${to}T23:59:59`).toISOString())).sort(byNewest)
    for (const o of orders) {
      const customer = this.db.users.find(u => u.id === o.customer_id)
      rows.push([o.order_number, customer?.email ?? '', o.status, Number(o.total), o.items.reduce((s, i) => s + i.quantity, 0), o.created_at].map(cell).join(','))
    }
    return rows.join('\r\n') + '\r\n'
  }

  private activities(params: URLSearchParams) {
    const q = (params.get('q') || '').toLowerCase()
    const items = [...this.db.activities].sort(byNewest)
      .filter(a => !q || a.detail.toLowerCase().includes(q) || a.action.includes(q) || a.entity.includes(q))
      .map(a => ({ id: a.id, action: a.action, entity: a.entity, entity_id: a.entity_id, detail: a.detail,
        actor_name: this.db.users.find(u => u.id === a.actor_user_id)?.name ?? null, created_at: a.created_at }))
    return paginate(items, params)
  }

  private search(user: LocalUser, params: URLSearchParams) {
    const q = (params.get('q') || '').trim().toLowerCase()
    if (!q) fail('Search query is required', 422)
    const perms = ROLE_PERMISSIONS[user.role]; const results: Array<Record<string, unknown>> = []
    if (perms.includes('users:read')) {
      for (const u of this.db.users.filter(x => x.name.toLowerCase().includes(q) || x.email.includes(q)).slice(0, 4)) {
        results.push({ type: 'user', id: u.id, title: u.name, subtitle: u.email, path: '/users' })
      }
    }
    for (const p of this.db.products.filter(x => x.name.toLowerCase().includes(q) || x.sku.toLowerCase().includes(q)).slice(0, 4)) {
      results.push({ type: 'product', id: p.id, title: p.name, subtitle: `${p.sku} · $${Number(p.price).toLocaleString('en-US', { minimumFractionDigits: 2 })}`, path: '/products' })
    }
    for (const o of this.db.orders.filter(x => x.order_number.toLowerCase().includes(q)).slice(0, 4)) {
      results.push({ type: 'order', id: o.id, title: o.order_number, subtitle: `$${Number(o.total).toLocaleString('en-US', { minimumFractionDigits: 2 })} · ${o.status}`, path: '/orders' })
    }
    return { results }
  }

  private updateSettings(actor: LocalUser, body: Record<string, unknown>): SystemSettings {
    const next = { ...this.db.settings }
    if (body.system_name !== undefined) next.system_name = requireString(body.system_name, 'System name', 2, 80)
    if (body.support_email !== undefined) next.support_email = requireEmail(body.support_email)
    if (body.default_currency !== undefined) {
      const cur = String(body.default_currency).toUpperCase()
      if (cur.length !== 3) fail('Currency must be a 3-letter code', 422)
      next.default_currency = cur
    }
    if (body.low_stock_threshold !== undefined) {
      const v = Number(body.low_stock_threshold)
      if (!Number.isInteger(v) || v < 0 || v > 100_000) fail('Invalid low stock threshold', 422)
      next.low_stock_threshold = v
    }
    if (body.allow_registration !== undefined) next.allow_registration = Boolean(body.allow_registration)
    if (body.default_language !== undefined) {
      if (body.default_language !== 'en' && body.default_language !== 'fa') fail('Language must be en or fa', 422)
      next.default_language = body.default_language as string
    }
    this.db.settings = next
    this.audit(actor.id, 'settings.updated', 'settings', 'system', Object.keys(body).join(', '))
    return { ...next }
  }

  // -------------------------------------------------------------- backup
  /** Full local database export. Contains password hashes — treat as sensitive. */
  exportBackup(): string {
    const { sessions: _s, resets: _r, ...data } = this.db
    return JSON.stringify({ format: BACKUP_FORMAT, version: 1, exported_at: nowIso(), data }, null, 2)
  }

  /** Validates and replaces the local database. Sessions are not restored. */
  importBackup(json: string): { users: number; products: number; orders: number } {
    let parsed: { format?: string; version?: number; data?: Partial<LocalDb> }
    try { parsed = JSON.parse(json) } catch { fail('Backup file is not valid JSON', 422) }
    if (parsed!.format !== BACKUP_FORMAT || parsed!.version !== 1 || !parsed!.data) fail('Not a ZeusPanel local backup file', 422)
    const d = parsed!.data!
    for (const key of ['users', 'categories', 'products', 'orders', 'notifications', 'activities'] as const) {
      if (!Array.isArray(d[key])) fail(`Backup is missing "${key}"`, 422)
    }
    const users = d.users as LocalUser[]
    const emails = new Set<string>()
    for (const u of users) {
      if (!u || typeof u.id !== 'number' || typeof u.name !== 'string' || typeof u.email !== 'string' ||
          !['admin', 'manager', 'viewer'].includes(u.role) ||
          typeof u.password_salt !== 'string' || typeof u.password_hash !== 'string') fail('Backup contains an invalid user record', 422)
      const email = u.email.toLowerCase()
      if (emails.has(email)) fail('Backup contains duplicate user emails', 422)
      emails.add(email)
    }
    const categoryIds = new Set((d.categories as Category[]).map(c => c.id))
    for (const p of d.products as Product[]) {
      if (!p || typeof p.id !== 'number' || typeof p.name !== 'string' || typeof p.sku !== 'string' ||
          !categoryIds.has(p.category_id) || !(Number(p.price) >= 0) || !(Number(p.stock) >= 0)) fail('Backup contains an invalid product record', 422)
    }
    for (const o of d.orders as Order[]) {
      if (!o || typeof o.id !== 'number' || typeof o.order_number !== 'string' || !Array.isArray(o.items)) fail('Backup contains an invalid order record', 422)
    }
    const maxId = (rows: Array<{ id: number }>) => rows.reduce((m, r) => Math.max(m, r.id || 0), 0)
    this.db = {
      version: 1,
      counters: {
        user: maxId(users), category: maxId(d.categories as Category[]), product: maxId(d.products as Product[]),
        order: maxId(d.orders as Order[]), notification: maxId(d.notifications as LocalNotification[]),
        activity: maxId(d.activities as LocalActivity[]),
        orderItem: Math.max(0, ...(d.orders as Order[]).flatMap(o => o.items.map(i => i.id || 0))),
      },
      users, categories: d.categories as Category[], products: d.products as Product[],
      orders: d.orders as Order[], notifications: d.notifications as LocalNotification[],
      activities: d.activities as LocalActivity[], sessions: [], resets: [],
      settings: { ...DEFAULT_SETTINGS, ...(d.settings || {}) },
    }
    this.save()
    return { users: users.length, products: this.db.products.length, orders: this.db.orders.length }
  }
}

let shared: LocalEngine | null = null
export function localEngine(): LocalEngine {
  if (!shared) shared = new LocalEngine()
  return shared
}
export function localHasUsers(): boolean {
  try { return localEngine().hasUsers() } catch { return false }
}
