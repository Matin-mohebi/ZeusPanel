import { useState } from 'react'
import { api, downloadCsv } from '../services/api'
import type { ReportSummary } from '../types'
import { useAsync } from '../hooks/useAsync'
import { usePrefs } from '../contexts/AppContext'
import { money } from '../utils/format'
import { Field, PageHeader, StateBox } from '../components/ui'
export default function ReportsPage(){
 const{t}=usePrefs();const iso=(d:Date)=>d.toISOString().slice(0,10);const[range,setRange]=useState({from:iso(new Date(Date.now()-29*86400000)),to:iso(new Date())});const[applied,setApplied]=useState(range);const qs=`?date_from=${applied.from}&date_to=${applied.to}`
 const{data,loading,error,reload}=useAsync<ReportSummary>(()=>api(`/reports/summary${qs}`),[qs])
 return <div><PageHeader title={t('reports')} actions={<button className="btn btn-secondary" onClick={()=>void downloadCsv(qs)}>{t('exportCsv')}</button>}/><div className="card p-4 mb-6 grid sm:grid-cols-3 gap-3 items-end"><Field label={t('dateFrom')}><input type="date" className="input" value={range.from} onChange={e=>setRange({...range,from:e.target.value})}/></Field><Field label={t('dateTo')}><input type="date" className="input" value={range.to} onChange={e=>setRange({...range,to:e.target.value})}/></Field><button className="btn btn-primary" onClick={()=>setApplied(range)}>{t('apply')}</button></div>{loading||error||!data?<div className="card"><StateBox loading={loading} error={error} onRetry={()=>void reload()}/></div>:<div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">{[{l:t('revenue'),v:money(data.revenue)},{l:t('totalOrders'),v:data.orders},{l:t('totalUsers'),v:data.users},{l:t('averageOrder'),v:money(data.average_order)}].map(k=><div key={k.l} className="card p-5"><p className="muted text-sm">{k.l}</p><b className="text-3xl">{k.v}</b></div>)}</div>}</div>
}
