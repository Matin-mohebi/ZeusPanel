import { useNavigate } from 'react-router-dom'
import { Bell, Check, CheckCheck, Trash2 } from 'lucide-react'
import { api, patch, del } from '../services/api'
import type { Notification, Page } from '../types'
import { useAsync } from '../hooks/useAsync'
import { usePrefs, useToast } from '../contexts/AppContext'
import { Badge, PageHeader, Pagination, StateBox } from '../components/ui'
import { dateTime } from '../utils/format'
import { useState } from 'react'
export default function NotificationsPage() {
  const { t, lang } = usePrefs(); const { notify } = useToast(); const nav = useNavigate(); const [unreadOnly, setUnreadOnly] = useState(false); const [page, setPage] = useState(1)
  const { data, loading, error, reload } = useAsync<Page<Notification>>(() => api(`/notifications?page=${page}&page_size=12&unread=${unreadOnly}`), [page, unreadOnly])
  return <div><PageHeader title={t('notifications')} subtitle={`${data?.unread_count || 0} ${t('unread')}`} actions={<><button className="btn btn-secondary" onClick={() => setUnreadOnly(s=>!s)}>{t('unreadOnly')}</button><button className="btn btn-secondary" onClick={() => void patch('/notifications/read-all').then(()=>reload())}><CheckCheck size={16}/>{t('markAllRead')}</button></>}/><div className="card">{loading||error||!data||!data.items.length ? <StateBox loading={loading} error={error} empty={!loading&&!!data&&!data.items.length} onRetry={()=>void reload()}/> : <>{data.items.map(n => <div key={n.id} className="p-4 border-b divider flex justify-between gap-4"><div><h3 className="font-bold">{n.title}</h3><p className="text-sm muted">{n.message}</p><button className="text-xs text-[var(--accent)]" onClick={()=>{ if(!n.is_read) void patch(`/notifications/${n.id}/read`); nav(n.link) }}>{t('viewAll')}</button></div><button className="btn btn-ghost btn-icon" onClick={()=>void del(`/notifications/${n.id}`).then(()=>reload())} aria-label={t('delete')}><Trash2 size={17}/></button></div>)}<Pagination page={data.page} pages={data.pages} total={data.total} onChange={setPage}/></>}</div></div>
}
