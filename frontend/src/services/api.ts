import type { User } from '../types'

const SERVER_KEY = 'zeus_api_url'
const BUILD_API_URL = (import.meta.env.VITE_API_URL as string | undefined) || '/api/v1'

function storageGet(key: string): string {
  try { return localStorage.getItem(key) || sessionStorage.getItem(key) || '' } catch { return '' }
}
function storageSet(key: string, value: string, persistent = false) {
  try {
    const store = persistent ? localStorage : sessionStorage
    if (value) store.setItem(key, value); else store.removeItem(key)
  } catch { /* native webviews may restrict storage */ }
}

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
export class ApiError extends Error { status: number; constructor(message: string, status: number) { super(message); this.status = status } }
async function rawRequest(path: string, options: RequestInit = {}, token = accessToken) { const headers = new Headers(options.headers); if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json'); if (token) headers.set('Authorization', `Bearer ${token}`); return fetch(`${getApiBase()}${path}`, { ...options, headers, credentials: 'include' }) }
export async function refreshAccessToken(): Promise<string> { if (!refreshPromise) refreshPromise = (async () => { const res = await rawRequest('/auth/refresh', { method: 'POST' }, ''); if (!res.ok) { setToken(''); throw new ApiError('Session expired', 401) } const data = await res.json(); setToken(data.access_token); return data.access_token as string })().finally(() => { refreshPromise = null }); return refreshPromise }
export async function api<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> { const res = await rawRequest(path, options); if (res.status === 401 && retry && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh') && !path.startsWith('/auth/register')) { try { await refreshAccessToken(); return api<T>(path, options, false) } catch {} } if (!res.ok) { let detail = `Request failed (${res.status})`; try { const b = await res.json(); detail = typeof b.detail === 'string' ? b.detail : JSON.stringify(b.detail) } catch {} throw new ApiError(detail, res.status) } if (res.status === 204) return undefined as T; return res.json() }
export const post = <T,>(path: string, body?: unknown) => api<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
export const patch = <T,>(path: string, body?: unknown) => api<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) })
export const del = <T,>(path: string) => api<T>(path, { method: 'DELETE' })
export async function loginRequest(email: string, password: string) { const d = await post<{access_token:string;user:User}>('/auth/login', { email, password }); setToken(d.access_token); return d }
export async function registerRequest(name: string, email: string, password: string) { const d = await post<{access_token:string;user:User}>('/auth/register', { name, email, password }); setToken(d.access_token); return d }
export async function downloadCsv(query: string) { const r = await rawRequest(`/reports/export.csv${query}`); if (!r.ok) throw new ApiError('Export failed', r.status); const u = URL.createObjectURL(await r.blob()); const a = document.createElement('a'); a.href = u; a.download = 'zeuspanel-orders-report.csv'; a.click(); URL.revokeObjectURL(u) }
