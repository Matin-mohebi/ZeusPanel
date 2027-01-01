import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from 'recharts'
import { Download } from 'lucide-react'
import { api, downloadCsv } from '../services/api'
import type { ReportSummary } from '../types'
import { useAsync } from '../hooks/useAsync'
import { usePrefs, useToast } from '../contexts/AppContext'
import { money, number } from '../utils/format'
import { Badge, Field, PageHeader, StateBox } from '../components/ui'
import AnalyticsPanel from '../components/AnalyticsPanel'
export default function ReportsPage() {
  const { t, lang } = usePrefs(); const { notify } = useToast(); const iso = (d: Date) => d.toISOString().slice(0,10)
  const [range, setRange] = useState({ from: iso(new Date(Date.now() - 29*86400000)), to: iso(new Date()) }); const [applied, setApplied] = useState(range); const qs = `?date_from=${applied.from}&date_to=${applied.to}`
  const { data, loading, error, reload } = useAsync<ReportSummary>(() => api(`/reports/summary${qs}`), [qs])
  return <div><PageHeader title={t('reports')} actions={<button className="btn btn-secondary" onClick={() => void downloadCsv(qs).then(() => notify(t('saved')))}><Download size={17}/>{t('exportCsv')}</button>}/><div className="card p-4 mb-6 grid sm:grid-cols-3 gap-4 items-end"><Field label={t('dateFrom')}><input type="date" value={range.from} onChange={e => setRange({...range, from:e.target.value})} className="input"/></Field><Field label={t('dateTo')}><input type="date" value={range.to} onChange={e => setRange({...range, to:e.target.value})} className="input"/></Field><button className="btn btn-primary" onClick={() => setApplied(range)}>{t('apply')}</button></div>
  {loading || error || !data ? <div className="card"><StateBox loading={loading} error={error} onRetry={() => void reload()}/></div> : <><div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">{[{l:t('revenue'),v:money(data.revenue,lang)},{l:t('totalOrders'),v:number(data.orders,lang)},{l:t('totalUsers'),v:number(data.users,lang)},{l:t('averageOrder'),v:money(data.average_order,lang)}].map(k => <div key={k.l} className="card p-5"><p className="text-xs muted">{k.l}</p><p className="text-3xl font-extrabold">{k.v}</p></div>)}</div><div className="grid lg:grid-cols-2 gap-6"><div className="card p-5"><div className="h-72" dir="ltr"><ResponsiveContainer><AreaChart data={data.series}><CartesianGrid stroke="var(--border)"/><XAxis dataKey="date"/><YAxis/><Tooltip/><Area dataKey="revenue" stroke="#256fec" fill="#256fec22"/></AreaChart></ResponsiveContainer></div></div><div className="card p-5"><div className="h-72" dir="ltr"><ResponsiveContainer><BarChart data={data.top_products}><XAxis dataKey="name"/><YAxis/><Tooltip/><Bar dataKey="quantity" fill="#256fec"/></BarChart></ResponsiveContainer></div></div></div><div className="card p-5 mt-6 flex gap-3 flex-wrap">{data.status_counts.map(s => <Badge key={s.status} value={`${s.status} · ${s.count}`}/>)}</div><AnalyticsPanel/></>}</div>
}
