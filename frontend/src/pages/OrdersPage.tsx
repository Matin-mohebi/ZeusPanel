import React, { useState } from 'react'
import { Plus } from 'lucide-react'
import { api, post, patch } from '../services/api'
import type { Order, Page, Product, User } from '../types'
import { useAsync, useDebounced } from '../hooks/useAsync'
import { useAuth, usePrefs, useToast } from '../contexts/AppContext'
import { Badge, Field, Modal, PageHeader, Pagination, StateBox } from '../components/ui'
import { money } from '../utils/format'
const STATUSES=['pending','processing','shipped','delivered','cancelled']
export default function OrdersPage(){
 const {t,lang}=usePrefs();const{can}=useAuth();const{notify}=useToast();const[q,setQ]=useState('');const dq=useDebounced(q);const[page,setPage]=useState(1)
 const {data,loading,error,reload}=useAsync<Page<Order>>(()=>api(`/orders?q=${encodeURIComponent(dq)}&page=${page}&page_size=8`),[dq,page])
 const[selected,setSelected]=useState<Order|null>(null);const[open,setOpen]=useState(false);const[users,setUsers]=useState<User[]>([]);const[products,setProducts]=useState<Product[]>([]);const[customer,setCustomer]=useState('');const[pid,setPid]=useState('');const[qty,setQty]=useState(1)
 const create=async()=>{const[u,p]=await Promise.all([api<Page<User>>('/users?page_size=100'),api<Page<Product>>('/products?page_size=100&status=active')]);setUsers(u.items);setProducts(p.items);setCustomer(String(u.items[0]?.id||''));setPid(String(p.items[0]?.id||''));setOpen(true)}
 const submit=async(e:React.FormEvent)=>{e.preventDefault();try{await post('/orders',{customer_id:Number(customer),items:[{product_id:Number(pid),quantity:qty}]});setOpen(false);void reload();notify(t('created'))}catch(ex){notify((ex as Error).message,'error')}}
 return <div><PageHeader title={t('orders')} actions={can('orders:write')&&<button className="btn btn-primary" onClick={()=>void create().catch(e=>notify(e.message,'error'))}><Plus size={16}/>{t('createOrder')}</button>}/><div className="card"><input className="input m-4 !w-auto" placeholder={t('searchOrders')} value={q} onChange={e=>setQ(e.target.value)}/>
 {loading||error||!data||!data.items.length?<StateBox loading={loading} error={error} empty={!loading&&!!data&&!data.items.length} onRetry={()=>void reload()}/>:<><table><thead><tr><th>{t('orders')}</th><th>{t('customer')}</th><th>{t('total')}</th><th>{t('status')}</th></tr></thead><tbody>{data.items.map(o=><tr key={o.id} onClick={()=>setSelected(o)} className="cursor-pointer"><td className="mono">{o.order_number}</td><td>{o.customer?.name}</td><td>{money(o.total,lang)}</td><td><Badge value={o.status}/></td></tr>)}</tbody></table><Pagination page={data.page} pages={data.pages} total={data.total} onChange={setPage}/></>}</div>
 <Modal open={!!selected} onClose={()=>setSelected(null)} title={t('orderDetails')}>{selected&&<div><p className="font-bold mb-3">{selected.order_number}</p>{selected.items.map(i=><p key={i.id}>{i.product_name} × {i.quantity}</p>)}{can('orders:write')&&<select className="input mt-4" value={selected.status} onChange={e=>void patch(`/orders/${selected.id}/status`,{status:e.target.value}).then(()=>{setSelected(null);void reload()})}>{STATUSES.map(s=><option key={s} value={s}>{s}</option>)}</select>}</div>}</Modal>
 <Modal open={open} onClose={()=>setOpen(false)} title={t('createOrder')}><form onSubmit={submit} className="space-y-3"><Field label={t('customer')}><select className="input" value={customer} onChange={e=>setCustomer(e.target.value)}>{users.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></Field><Field label={t('products')}><select className="input" value={pid} onChange={e=>setPid(e.target.value)}>{products.map(p=><option key={p.id} value={p.id}>{p.name} — ${p.price}</option>)}</select></Field><Field label={t('quantity')}><input type="number" min={1} className="input" value={qty} onChange={e=>setQty(Number(e.target.value))}/></Field><button className="btn btn-primary">{t('create')}</button></form></Modal></div>
}
