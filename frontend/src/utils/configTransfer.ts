/**
 * Cross-device configuration transfer (Android / iPhone / Windows / macOS /
 * Linux / Web). A small validated JSON payload carries server mode, remote
 * server address and appearance/language prefs — never credentials or data.
 * It can travel as a share link / QR code (`#config=…`) or as a .json file.
 * The full database backup (Settings → Data) is the separate JSON format
 * that moves actual data between devices.
 */
export interface TransferConfig {
  format: 'zeuspanel-config'
  version: 1
  mode: 'local' | 'remote'
  serverUrl: string
  lang: 'en' | 'fa'
  theme: 'dark' | 'light'
  accent: string
}

export function currentConfig(): TransferConfig {
  const get = (k: string) => { try { return localStorage.getItem(k) || '' } catch { return '' } }
  const mode = get('zeus_server_mode')
  return {
    format: 'zeuspanel-config', version: 1,
    mode: mode === 'local' || mode === 'remote' ? mode : 'remote',
    serverUrl: get('zeus_api_url'),
    lang: get('zeus_lang') === 'fa' ? 'fa' : 'en',
    theme: get('zeus_theme') === 'light' ? 'light' : 'dark',
    accent: /^#[0-9a-f]{6}$/i.test(get('zeus_accent')) ? get('zeus_accent') : '#256fec',
  }
}

export function validateConfig(raw: unknown): TransferConfig {
  const c = raw as Partial<TransferConfig> | null
  if (!c || c.format !== 'zeuspanel-config' || c.version !== 1) throw new Error('Not a ZeusPanel config')
  if (c.mode !== 'local' && c.mode !== 'remote') throw new Error('Invalid server mode in config')
  const serverUrl = String(c.serverUrl ?? '')
  if (serverUrl && !serverUrl.startsWith('/')) {
    let url: URL
    try { url = new URL(/^https?:\/\//i.test(serverUrl) ? serverUrl : `https://${serverUrl}`) }
    catch { throw new Error('Invalid server address in config') }
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid server address in config')
  }
  return {
    format: 'zeuspanel-config', version: 1, mode: c.mode, serverUrl,
    lang: c.lang === 'fa' ? 'fa' : 'en',
    theme: c.theme === 'light' ? 'light' : 'dark',
    accent: /^#[0-9a-f]{6}$/i.test(String(c.accent ?? '')) ? String(c.accent) : '#256fec',
  }
}

const toBase64Url = (text: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromBase64Url = (value: string) => {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  return new TextDecoder().decode(Uint8Array.from(atob(b64), ch => ch.charCodeAt(0)))
}

export function encodeConfig(config: TransferConfig): string {
  return toBase64Url(JSON.stringify(validateConfig(config)))
}
export function decodeConfig(encoded: string): TransferConfig {
  return validateConfig(JSON.parse(fromBase64Url(encoded)))
}

/** Share link that applies this config on whichever device opens it. */
export function configShareLink(config: TransferConfig = currentConfig()): string {
  let base = ''
  try {
    base = config.mode === 'remote' && config.serverUrl && !config.serverUrl.startsWith('/')
      ? new URL(/^https?:\/\//i.test(config.serverUrl) ? config.serverUrl : `https://${config.serverUrl}`).origin
      : window.location.origin
  } catch { base = window.location.origin }
  return `${base}/login#config=${encodeConfig(config)}`
}

export function applyConfig(config: TransferConfig) {
  const valid = validateConfig(config)
  try {
    localStorage.setItem('zeus_server_mode', valid.mode)
    if (valid.serverUrl) localStorage.setItem('zeus_api_url', valid.serverUrl)
    localStorage.setItem('zeus_lang', valid.lang)
    localStorage.setItem('zeus_theme', valid.theme)
    localStorage.setItem('zeus_accent', valid.accent)
  } catch { /* restricted storage */ }
  return valid
}

/** Applies a `#config=…` share link on load. Returns true when applied. */
export function applyConfigFromHash(): boolean {
  try {
    const match = window.location.hash.match(/config=([A-Za-z0-9_-]+)/)
    if (!match) return false
    applyConfig(decodeConfig(match[1]))
    history.replaceState(null, '', window.location.pathname + window.location.search)
    return true
  } catch { return false }
}
