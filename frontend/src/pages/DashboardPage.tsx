import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'
import type { DashboardSummary } from '../types'
import { usePrefs } from '../contexts/AppContext'
import { money, number, dateTime } from '../utils/format'
import { Badge, PageHeader, StateBox } from '../components/ui'
export default function DashboardPage() {
  const { t, lang } = usePrefs(); const [days, setDays] = useState(14)
  const { data, loading, error, reload } = useAsync<DashboardSummary>(() => api(`/dashboard/summary?days=${days}`), [days])
  return <div><PageHeader title={t('dashboard')} subtitle={t('welcome')} actions={<div className="flex gap-1">{[7,14,30].map(d=><button key={d} onClick={()=>setDays(d)} className={`btn ${days===d?'btn-primary':'btn-secondary'}`}>{d}</button>)}</div>}/>
  {loading||error||!data ? <div className="card"><StateBox loading={loading} error={error} onRetry={()=>void reload()}/></div> : <>
  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">{[{l:t('totalUsers'),v:number(data.users,lang),to:'/users'},{l:t('totalOrders'),v:number(data.orders,lang),to:'/orders'},{l:t('totalProducts'),v:number(data.products,lang),to:'/products'},{l:t('revenue'),v:money(data.revenue,lang),to:'/reports'}].map(k=><Link key={k.l} to={k.to} className="card p-5"><p className="text-xs muted uppercase font-bold">{k.l}</p><p className="text-3xl font-extrabold mt-3">{k.v}</p></Link>)}</div>
  <div className="grid xl:grid-cols-12 gap-6"><div className="xl:col-span-8 card p-5"><h2 className="font-bold mb-4">{t('activityChart')}</h2><div className="h-80" dir="ltr"><ResponsiveContainer><AreaChart data={data.series}><CartesianGrid stroke="var(--border)"/><XAxis dataKey="date"/><YAxis/><Tooltip/><Area dataKey="revenue" stroke="#3b82f6" fill="#3b82f633"/></AreaChart></ResponsiveContainer></div><div className="h-52 mt-6" dir="ltr"><ResponsiveContainer><LineChart data={data.series}><XAxis dataKey="date"/><YAxis/><Line dataKey="new_users" stroke="#8b5cf6"/></LineChart></ResponsiveContainer></div></div>
  <div className="xl:col-span-4 space-y-5"><section className="card p-5"><h2 className="font-bold mb-4">{t('recentActivity')}</h2>{data.recent_activities.map(a=><p key={a.id} className="text-sm py-2 border-b divider">{a.detail}<span className="block text-xs muted">{dateTime(a.created_at,lang)}</span></p>)}</section><section className="card p-5"><h2 className="font-bold mb-3">{t('orderStatus')}</h2>{data.orders_by_status.map(s=><div key={s.status} className="flex justify-between py-1"><Badge value={s.status}/><b>{s.count}</b></div>)}</section></div></div>
  </>}</div>
}
