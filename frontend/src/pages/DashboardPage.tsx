import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'
import type { DashboardSummary } from '../types'
import { usePrefs } from '../contexts/AppContext'
import { money, number, dateTime } from '../utils/format'
import { sparklinePoints, statusFunnel, trendPct } from '../utils/analytics'
import { Badge, PageHeader, StateBox } from '../components/ui'
import AnalyticsPanel from '../components/AnalyticsPanel'

function Kpi({ label, value, to, series, trendLabel }: { label: string; value: string; to: string; series: number[]; trendLabel: string }) {
  const trend = trendPct(series)
  return <Link to={to} className="card kpi-card p-5 block">
    <div className="flex items-start justify-between gap-2">
      <p className="text-xs muted uppercase font-bold">{label}</p>
      {trend !== null && <span className={`badge ${trend >= 0 ? 'badge-green' : 'badge-red'}`} title={trendLabel}>
        {trend >= 0 ? <ArrowUpRight size={13}/> : <ArrowDownRight size={13}/>}{Math.abs(trend)}%
      </span>}
    </div>
    <p className="text-3xl font-extrabold mt-2">{value}</p>
    <svg viewBox="0 0 120 32" className="w-full h-8 mt-2" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={sparklinePoints(series)} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/>
    </svg>
  </Link>
}

export default function DashboardPage() {
  const { t, lang } = usePrefs(); const [days, setDays] = useState(14)
  const { data, loading, error, reload } = useAsync<DashboardSummary>(() => api(`/dashboard/summary?days=${days}`), [days])
  return <div><PageHeader title={t('dashboard')} subtitle={t('welcome')} actions={<div className="flex gap-1">{[7,14,30].map(d=><button key={d} onClick={()=>setDays(d)} className={`btn ${days===d?'btn-primary':'btn-secondary'}`}>{d}</button>)}</div>}/>
  {loading||error||!data ? <div className="card"><StateBox loading={loading} error={error} onRetry={()=>void reload()}/></div> : <>
  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
    <Kpi label={t('totalUsers')} value={number(data.users,lang)} to="/users" series={data.series.map(s=>s.new_users)} trendLabel={t('trendVsPrev')}/>
    <Kpi label={t('totalOrders')} value={number(data.orders,lang)} to="/orders" series={data.series.map(s=>s.orders)} trendLabel={t('trendVsPrev')}/>
    <Kpi label={t('totalProducts')} value={number(data.products,lang)} to="/products" series={data.series.map(s=>s.orders)} trendLabel={t('trendVsPrev')}/>
    <Kpi label={t('revenue')} value={money(data.revenue,lang)} to="/reports" series={data.series.map(s=>s.revenue)} trendLabel={t('trendVsPrev')}/>
  </div>
  <div className="grid xl:grid-cols-12 gap-6">
    <div className="xl:col-span-8 card p-5"><h2 className="font-bold mb-4">{t('activityChart')}</h2>
      <div className="h-80" dir="ltr"><ResponsiveContainer><AreaChart data={data.series}><defs><linearGradient id="rev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#3b82f6" stopOpacity={0.45}/><stop offset="100%" stopColor="#3b82f6" stopOpacity={0.03}/></linearGradient></defs><CartesianGrid stroke="var(--border)"/><XAxis dataKey="date"/><YAxis/><Tooltip contentStyle={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:10 }}/><Area dataKey="revenue" stroke="#3b82f6" strokeWidth={2.5} fill="url(#rev)"/></AreaChart></ResponsiveContainer></div>
      <div className="h-52 mt-6" dir="ltr"><ResponsiveContainer><LineChart data={data.series}><CartesianGrid stroke="var(--border)"/><XAxis dataKey="date"/><YAxis allowDecimals={false}/><Tooltip contentStyle={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:10 }}/><Line dataKey="new_users" stroke="#8b5cf6" strokeWidth={2.5} dot={false}/></LineChart></ResponsiveContainer></div>
    </div>
    <div className="xl:col-span-4 space-y-5">
      <section className="card p-5"><h2 className="font-bold mb-4">{t('recentActivity')}</h2>
        {data.recent_activities.length === 0 ? <p className="muted text-sm">{t('empty')}</p> :
          data.recent_activities.map(a=><p key={a.id} className="text-sm py-2 border-b divider last:border-0">{a.detail}<span className="block text-xs muted">{a.actor_name ? `${a.actor_name} · ` : ''}{dateTime(a.created_at,lang)}</span></p>)}
        <Link className="text-sm text-[var(--accent)] font-semibold" to="/activity">{t('viewAll')}</Link>
      </section>
      <section className="card p-5"><h2 className="font-bold mb-3">{t('statusFunnel')}</h2>
        {statusFunnel(data.orders_by_status).map(s=><div key={s.status} className="py-1.5">
          <div className="flex justify-between items-center mb-1"><Badge value={s.status}/><b className="text-sm">{number(s.count,lang)} · {s.pct}%</b></div>
          <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden"><div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{width:`${Math.max(s.count?3:0,s.pct)}%`}}/></div>
        </div>)}
      </section>
      {data.low_stock.length > 0 && <section className="card p-5 border-amber-500/40">
        <h2 className="font-bold mb-3 flex items-center gap-2"><AlertTriangle size={17} className="text-amber-500"/>{t('lowStock')}</h2>
        {data.low_stock.map(p=><div key={p.id} className="flex justify-between py-1.5 text-sm"><Link className="hover:text-[var(--accent)]" to="/products">{p.name} <span className="mono text-xs muted">{p.sku}</span></Link><b className="text-amber-500">{number(p.stock,lang)}</b></div>)}
      </section>}
    </div>
  </div>
  <AnalyticsPanel/>
  </>}</div>
}
