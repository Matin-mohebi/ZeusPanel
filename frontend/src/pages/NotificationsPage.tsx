import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCheck, Trash2 } from 'lucide-react'
import { api, patch, del } from '../services/api'
import type { Notification, Page } from '../types'
import { useAsync } from '../hooks/useAsync'
import { usePrefs, useToast } from '../contexts/AppContext'
import { PageHeader, Pagination, StateBox } from '../components/ui'
import { dateTime } from '../utils/format'

export default function NotificationsPage() {
  const { t, lang } = usePrefs(); const { notify } = useToast(); const nav = useNavigate()
  const [unreadOnly, setUnreadOnly] = useState(false); const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const { data, loading, error, reload } = useAsync<Page<Notification>>(
    () => api(`/notifications?page=${page}&page_size=12&unread=${unreadOnly}`), [page, unreadOnly])
  const toggle = (id: number) => setSelected(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const bulk = async (action: 'read' | 'delete') => {
    const ids = [...selected]
    for (const id of ids) {
      if (action === 'read') await patch(`/notifications/${id}/read`)
      else await del(`/notifications/${id}`)
    }
    setSelected(new Set()); notify(t('saved')); void reload()
  }
  return <div>
    <PageHeader title={t('notifications')} subtitle={`${data?.unread_count || 0} ${t('unread')}`}
      actions={<>
        <button className="btn btn-secondary" onClick={() => setUnreadOnly(s => !s)}>{t('unreadOnly')}</button>
        <button className="btn btn-secondary" onClick={() => void patch('/notifications/read-all').then(() => reload())}><CheckCheck size={16}/>{t('markAllRead')}</button>
      </>}/>
    {selected.size > 0 && <div className="card p-3 mb-4 flex flex-wrap items-center gap-2">
      <b className="text-sm">{selected.size}</b>
      <button className="btn btn-secondary" onClick={() => void bulk('read')}>{t('bulkMarkRead')}</button>
      <button className="btn btn-danger" onClick={() => void bulk('delete')}>{t('bulkDelete')}</button>
    </div>}
    <div className="card">
      {loading || error || !data || !data.items.length
        ? <StateBox loading={loading} error={error} empty={!loading && !!data && !data.items.length} onRetry={() => void reload()}/>
        : <>
          <label className="flex items-center gap-2 px-4 py-3 text-sm muted border-b divider">
            <input type="checkbox" checked={data.items.every(n => selected.has(n.id))}
              onChange={e => setSelected(e.target.checked ? new Set(data.items.map(n => n.id)) : new Set())}/>
            {t('selectAll')}
          </label>
          {data.items.map(n => <div key={n.id} className={`p-4 border-b divider flex justify-between gap-4 ${n.is_read ? '' : 'bg-[var(--accent-soft)]'}`}>
            <div className="flex gap-3 min-w-0">
              <input type="checkbox" className="mt-1 shrink-0" checked={selected.has(n.id)} onChange={() => toggle(n.id)} aria-label={n.title}/>
              <div className="min-w-0">
                <h3 className="font-bold">{n.title}</h3>
                <p className="text-sm muted">{n.message}</p>
                <p className="text-xs muted">{dateTime(n.created_at, lang)}</p>
                <button className="text-xs text-[var(--accent)] font-semibold" onClick={() => { if (!n.is_read) void patch(`/notifications/${n.id}/read`); nav(n.link) }}>{t('viewAll')}</button>
              </div>
            </div>
            <button className="btn btn-ghost btn-icon shrink-0" onClick={() => void del(`/notifications/${n.id}`).then(() => reload())} aria-label={t('delete')}><Trash2 size={17}/></button>
          </div>)}
          <Pagination page={data.page} pages={data.pages} total={data.total} onChange={setPage}/>
        </>}
    </div>
  </div>
}
