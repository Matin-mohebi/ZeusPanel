import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CornerDownLeft, Search } from 'lucide-react'
import { useAuth, usePrefs } from '../contexts/AppContext'
import { useDebounced } from '../hooks/useAsync'
import { api, downloadLocalBackup, isLocalMode } from '../services/api'
import { filterPaletteItems, type PaletteItem } from '../utils/commandPalette'

export default function CommandPalette({ open, onClose, navItems }: { open: boolean; onClose: () => void; navItems: PaletteItem[] }) {
  const { t, lang, setLang, theme, setTheme } = usePrefs(); const { can } = useAuth(); const nav = useNavigate()
  const [q, setQ] = useState(''); const dq = useDebounced(q)
  const [remote, setRemote] = useState<PaletteItem[]>([]); const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => { if (open) { setQ(''); setRemote([]); setActive(0); requestAnimationFrame(() => inputRef.current?.focus()) } }, [open ])
  useEffect(() => {
    if (!open || !dq.trim()) { setRemote([]); return }
    let cancelled = false
    api<{ results: { title: string; subtitle: string; path: string }[] }>(`/search?q=${encodeURIComponent(dq)}`)
      .then(r => { if (!cancelled) setRemote(r.results.map((x, i) => ({ id: `remote-${i}-${x.path}`, title: x.title, subtitle: x.subtitle, path: x.path }))) })
      .catch(() => { if (!cancelled) setRemote([]) })
    return () => { cancelled = true }
  }, [dq, open])
  const actions = useMemo<PaletteItem[]>(() => [
    ...(can('products:write') ? [{ id: 'act-new-product', title: t('newProduct'), path: '/products?new=1', keywords: 'create add product' }] : []),
    ...(can('orders:write') ? [{ id: 'act-new-order', title: t('newOrder'), path: '/orders?new=1', keywords: 'create add order' }] : []),
    ...(can('users:write') ? [{ id: 'act-new-user', title: t('newUser'), path: '/users?new=1', keywords: 'create add user' }] : []),
    { id: 'act-theme', title: t('toggleTheme'), path: '#theme', keywords: 'dark light theme', action: () => setTheme(theme === 'dark' ? 'light' : 'dark') },
    { id: 'act-lang', title: t('toggleLanguage'), path: '#language', keywords: 'english persian farsi language', action: () => setLang(lang === 'en' ? 'fa' : 'en') },
    ...(isLocalMode() ? [{ id: 'act-backup', title: t('downloadBackup'), path: '#backup', keywords: 'backup export local', action: () => downloadLocalBackup() }] : []),
  ], [can, t, theme, setTheme, lang, setLang])
  const items = useMemo(() => {
    const local = filterPaletteItems([...actions, ...navItems], q)
    const seen = new Set(local.map(i => i.path))
    return [...local, ...remote.filter(i => !seen.has(i.path))].slice(0, 9)
  }, [actions, navItems, q, remote])
  useEffect(() => { setActive(0) }, [q, remote])
  if (!open) return null
  const choose = (item?: PaletteItem) => { if (!item) return; onClose(); if (item.action) item.action(); else nav(item.path) }
  return <div className="overlay !items-start pt-[12dvh]" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
    <div className="modal" role="dialog" aria-modal="true" aria-label={t('commandPalette')}>
      <div className="flex items-center gap-2 px-4 border-b divider">
        <Search size={18} className="muted shrink-0" />
        <input ref={inputRef} value={q} onChange={e => setQ(e.target.value)} placeholder={t('commandPlaceholder')}
          aria-label={t('commandPalette')} className="flex-1 min-h-[52px] bg-transparent outline-none"
          onKeyDown={e => {
            if (e.key === 'Escape') onClose()
            else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, items.length - 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)) }
            else if (e.key === 'Enter') { e.preventDefault(); choose(items[active]) }
          }} />
        <kbd className="badge mono">Esc</kbd>
      </div>
      <div role="listbox" aria-label={t('commandPalette')} className="p-2 max-h-[50dvh] overflow-auto">
        {items.length === 0 && <p className="muted text-sm p-3">{t('noResults')}</p>}
        {items.map((item, i) => <button key={item.id} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => choose(item)}
          className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-start ${i === active ? 'bg-[var(--accent-soft)]' : ''}`}>
          <span className="flex-1 min-w-0"><span className="block truncate font-medium">{item.title}</span>
          {item.subtitle && <span className="block truncate text-xs muted">{item.subtitle}</span>}</span>
          {i === active && <CornerDownLeft size={15} className="muted shrink-0" />}
        </button>)}
      </div>
      <p className="px-4 py-2.5 text-xs muted border-t divider">{t('commandHint')}</p>
    </div>
  </div>
}
