import { useState } from 'react'
import { History } from 'lucide-react'
import { api } from '../services/api'
import type { Activity, Page } from '../types'
import { useAsync, useDebounced } from '../hooks/useAsync'
import { usePrefs } from '../contexts/AppContext'
import { PageHeader, Pagination, StateBox } from '../components/ui'
import { dateTime } from '../utils/format'

export default function ActivityPage() {
  const { t, lang } = usePrefs()
  const [q, setQ] = useState(''); const dq = useDebounced(q); const [page, setPage] = useState(1)
  const { data, loading, error, reload } = useAsync<Page<Activity>>(
    () => api(`/activities?q=${encodeURIComponent(dq)}&page=${page}&page_size=15`), [dq, page])
  return <div>
    <PageHeader title={t('activity')} subtitle={t('activityHint')}/>
    <div className="card">
      <div className="p-4"><input className="input" placeholder={t('search')} value={q} onChange={e => { setQ(e.target.value); setPage(1) }}/></div>
      {loading || error || !data || !data.items.length
        ? <StateBox loading={loading} error={error} empty={!loading && !!data && !data.items.length} onRetry={() => void reload()}/>
        : <><div>{data.items.map(a => <div key={a.id} className="px-4 py-3 border-t divider flex gap-3 items-start">
            <History size={17} className="muted mt-0.5 shrink-0"/>
            <div className="min-w-0">
              <p className="text-sm font-semibold">{a.detail}</p>
              <p className="text-xs muted mono">{a.action} · {a.entity}{a.actor_name ? ` · ${a.actor_name}` : ''} · {dateTime(a.created_at, lang)}</p>
            </div>
          </div>)}</div>
          <Pagination page={data.page} pages={data.pages} total={data.total} onChange={setPage}/></>}
    </div>
  </div>
}
