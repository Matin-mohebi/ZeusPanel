import type { User } from '../types'
import { LocalApiError, localEngine } from './localEngine'

const SERVER_KEY = 'zeus_api_url'
const MODE_KEY = 'zeus_server_mode'
const LOCAL_REFRESH_KEY = 'zeus_local_refresh'
const BUILD_API_URL = (import.meta.env.VITE_API_URL as string | undefined) || '/api/v1'

export type ServerMode = 'local' | 'remote'

function storageGet(key: string): string {
  try { return localStorage.getItem(key) || sessionStorage.getItem(key) || '' } catch { return '' }
}
function storageSet(key: string, value: string, persistent = false) {
  try {
    const store = persistent ? localStorage : sessionStorage
    if (value) store.setItem(key, value); else store.removeItem(key)
  } catch { /* native webviews may restrict storage */ }
}

/** True inside the installed Android (Capacitor) / Windows (Electron) shells. */
export function isNativeShell(): boolean {
  try {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
    if (cap?.isNativePlatform?.()) return true
    if (window.location.protocol === 'capacitor:') return true
    return /Electron/i.test(navigator.userAgent)
  } catch { return false }
}

/**
 * Which server the app talks to. Installed apps default to the on-device
 * local server; the web build keeps its previous remote behaviour. The
 * user's explicit choice is persisted either way.
 */
export function getServerMode(): ServerMode {
  const saved = storageGet(MODE_KEY)
  if (saved === 'local' || saved === 'remote') return saved
  return isNativeShell() ? 'local' : 'remote'
}
export function setServerMode(mode: ServerMode) { storageSet(MODE_KEY, mode, true) }
export function isLocalMode(): boolean { return getServerMode() === 'local' }

/** Normalize a user-entered server address into an API base URL.
 *  Accepts "https://panel.example.com", ".../api/v1", or a relative "/api/v1". */
export function normalizeApiUrl(input: string): string {
  const value = input.trim().replace(/\/+$/, '')
  if (!value) return ''
  if (value.startsWith('/')) return value
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`
  try {
    const url = new URL(withScheme)
    if (!url.pathname || url.pathname === '/') url.pathname = '/api/v1'
    return url.toString().replace(/\/+$/, '')
  } catch { return value }
}

export function getApiBase(): string {
  return normalizeApiUrl(storageGet(SERVER_KEY)) || BUILD_API_URL
}
export function getServerUrl(): string { return storageGet(SERVER_KEY) }
export function setServerUrl(value: string) { storageSet(SERVER_KEY, normalizeApiUrl(value), true) }
/** Back-compat snapshot of the API base at load time. Prefer getApiBase(). */
export const API_BASE = getApiBase()

let accessToken = storageGet('zeus_access'); let refreshPromise: Promise<string> | null = null
export function getToken() { return accessToken }
export function setToken(token: string) { accessToken = token; storageSet('zeus_access', token) }
export function hasLocalRefreshToken(): boolean { return Boolean(storageGet(LOCAL_REFRESH_KEY)) }
function setLocalRefreshToken(token: string) { storageSet(LOCAL_REFRESH_KEY, token, true) }

export class ApiError extends Error { status: number; constructor(message: string, status: number) { super(message); this.status = status } }

async function rawRequest(path: string, options: RequestInit = {}, token = accessToken) {
  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  return fetch(`${getApiBase()}${path}`, { ...options, headers, credentials: 'include' })
}

interface TokenPayload { access_token: string; refresh_token?: string; user: User }
function adoptTokens(data: Partial<TokenPayload>) {
  if (data.access_token) setToken(data.access_token)
  if (data.refresh_token) setLocalRefreshToken(data.refresh_token)
}

export async function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      if (isLocalMode()) {
        try {
          const { data } = await localEngine().request('/auth/refresh', 'POST', { refresh_token: storageGet(LOCAL_REFRESH_KEY) })
          adoptTokens(data as TokenPayload)
          return (data as TokenPayload).access_token
        } catch { setToken(''); setLocalRefreshToken(''); throw new ApiError('Session expired', 401) }
      }
      const res = await rawRequest('/auth/refresh', { method: 'POST' }, '')
      if (!res.ok) { setToken(''); throw new ApiError('Session expired', 401) }
      const data = await res.json(); setToken(data.access_token); return data.access_token as string
    })().finally(() => { refreshPromise = null })
  }
  return refreshPromise
}

async function localApi<T>(path: string, options: RequestInit, retry: boolean): Promise<T> {
  const method = (options.method || 'GET').toUpperCase()
  let body: Record<string, unknown> = {}
  if (typeof options.body === 'string' && options.body) {
    try { body = JSON.parse(options.body) as Record<string, unknown> } catch { body = {} }
  }
  if (path === '/auth/logout') body = { ...body, refresh_token: storageGet(LOCAL_REFRESH_KEY) }
  try {
    const { status, data } = await localEngine().request(path, method, body, accessToken)
    if (status === 204) return undefined as T
    if (path === '/auth/change-password' && data) adoptTokens(data as Partial<TokenPayload>)
    return data as T
  } catch (err) {
    if (err instanceof LocalApiError) {
      if (err.status === 401 && retry && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh') && !path.startsWith('/auth/register')) {
        try { await refreshAccessToken(); return localApi<T>(path, options, false) } catch { /* fall through */ }
      }
      throw new ApiError(err.message, err.status)
    }
    throw err
  }
}

export async function api<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  if (isLocalMode()) return localApi<T>(path, options, retry)
  const res = await rawRequest(path, options)
  if (res.status === 401 && retry && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh') && !path.startsWith('/auth/register')) {
    try { await refreshAccessToken(); return api<T>(path, options, false) } catch { /* fall through */ }
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try { const b = await res.json(); detail = typeof b.detail === 'string' ? b.detail : JSON.stringify(b.detail) } catch { /* keep default */ }
    throw new ApiError(detail, res.status)
  }
  if (res.status === 204) return undefined as T
  return res.json()
}
export const post = <T,>(path: string, body?: unknown) => api<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
export const patch = <T,>(path: string, body?: unknown) => api<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) })
export const del = <T,>(path: string) => api<T>(path, { method: 'DELETE' })

export async function loginRequest(email: string, password: string) {
  const d = await post<TokenPayload>('/auth/login', { email, password }); adoptTokens(d); return d
}
export async function registerRequest(name: string, email: string, password: string, seedDemo = false) {
  const d = await post<TokenPayload>('/auth/register', { name, email, password, seed_demo: seedDemo }); adoptTokens(d); return d
}
export async function logoutRequest() {
  try { await post('/auth/logout') } finally { setToken(''); setLocalRefreshToken('') }
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}
export { saveBlob }

export async function downloadCsv(query: string) {
  if (isLocalMode()) {
    const csv = await api<string>(`/reports/export.csv${query}`)
    saveBlob(new Blob([csv], { type: 'text/csv' }), 'zeuspanel-orders-report.csv')
    return
  }
  const r = await rawRequest(`/reports/export.csv${query}`)
  if (!r.ok) throw new ApiError('Export failed', r.status)
  saveBlob(await r.blob(), 'zeuspanel-orders-report.csv')
}

/** Download the whole on-device database as a JSON backup (local mode only). */
export function downloadLocalBackup() {
  if (!isLocalMode()) throw new ApiError('Backup is only available in local server mode', 400)
  const stamp = new Date().toISOString().slice(0, 10)
  saveBlob(new Blob([localEngine().exportBackup()], { type: 'application/json' }), `zeuspanel-local-backup-${stamp}.json`)
}

/** Replace the on-device database from a backup file (local mode only). */
export async function importLocalBackup(file: File): Promise<{ users: number; products: number; orders: number }> {
  if (!isLocalMode()) throw new ApiError('Backup is only available in local server mode', 400)
  try {
    const result = localEngine().importBackup(await file.text())
    setToken(''); setLocalRefreshToken('')
    return result
  } catch (err) {
    if (err instanceof LocalApiError) throw new ApiError(err.message, err.status)
    throw err
  }
}
