import React, { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { api, patch, post, del, downloadLocalBackup, importLocalBackup, isLocalMode, saveBlob, getServerUrl } from '../services/api'
import { applyConfig, configShareLink, currentConfig, validateConfig } from '../utils/configTransfer'
import type { SessionInfo, SystemSettings, User } from '../types'
import { useAsync } from '../hooks/useAsync'
import { ACCENTS, useAuth, usePrefs, useToast } from '../contexts/AppContext'
import { Field, PageHeader } from '../components/ui'
import { dateTime } from '../utils/format'
type Tab = 'profile' | 'security' | 'appearance' | 'system' | 'sessions' | 'data'
export default function SettingsPage() {
  const { t, lang, setLang, theme, setTheme, accent, setAccent } = usePrefs(); const { user, refreshMe, can } = useAuth(); const { notify } = useToast()
  const [tab, setTab] = useState<Tab>('profile'); const [profile, setProfile] = useState({ name:user?.name || '', language:lang })
  const [pwd, setPwd] = useState({ current_password:'', new_password:'', confirm:'' }); const settings = useAsync<SystemSettings>(() => api('/settings'), []); const sessions = useAsync<SessionInfo[]>(() => api('/auth/sessions'), []); const [sysForm, setSysForm] = useState<SystemSettings | null>(null)
  const [qr, setQr] = useState(''); const liveConfig = { ...currentConfig(), mode: isLocalMode() ? 'local' as const : 'remote' as const, serverUrl: getServerUrl() }; const shareLink = configShareLink(liveConfig); useEffect(() => { QRCode.toDataURL(shareLink, { width: 220, margin: 1 }).then(setQr).catch(() => setQr('')) }, [shareLink])
  const tabs: Tab[] = ['profile','security','appearance','system','data','sessions']
  const saveProfile = async (e: React.FormEvent) => { e.preventDefault(); await patch<User>('/auth/me',{ name:profile.name, language:profile.language }); setLang(profile.language === 'fa' ? 'fa' : 'en'); await refreshMe(); notify(t('saved')) }
  const savePwd = async (e: React.FormEvent) => { e.preventDefault(); if(pwd.new_password !== pwd.confirm){ notify(t('confirmPassword'),'error'); return } try { await post('/auth/change-password',{ current_password:pwd.current_password,new_password:pwd.new_password }); notify(t('saved')) } catch(ex){ notify((ex as Error).message,'error') } }
  return <div><PageHeader title={t('settings')}/><div className="flex gap-2 flex-wrap mb-5">{tabs.map(id => <button key={id} onClick={()=>setTab(id)} className={`btn ${tab===id?'btn-primary':'btn-secondary'}`}>{t(id)}</button>)}</div><div className="card p-6 max-w-2xl">
  {tab==='profile' && <form onSubmit={saveProfile} className="space-y-4"><Field label={t('name')}><input required className="input" value={profile.name} onChange={e=>setProfile({...profile,name:e.target.value})}/></Field><Field label={t('language')}><select className="input" value={profile.language} onChange={e=>setProfile({...profile,language:e.target.value as 'en'|'fa'})}><option value="en">English</option><option value="fa">فارسی</option></select></Field><button className="btn btn-primary">{t('save')}</button></form>}
  {tab==='security' && <form onSubmit={savePwd} className="space-y-4"><Field label={t('currentPassword')}><input required type="password" className="input" value={pwd.current_password} onChange={e=>setPwd({...pwd,current_password:e.target.value})}/></Field><Field label={t('newPassword')}><input required minLength={8} type="password" className="input" value={pwd.new_password} onChange={e=>setPwd({...pwd,new_password:e.target.value})}/></Field><Field label={t('confirmPassword')}><input required minLength={8} type="password" className="input" value={pwd.confirm} onChange={e=>setPwd({...pwd,confirm:e.target.value})}/></Field><button className="btn btn-primary">{t('changePassword')}</button></form>}
  {tab==='appearance' && <div className="space-y-5"><div className="flex gap-3"><button className="btn btn-secondary" onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{t('theme')}</button><button className="btn btn-secondary" onClick={()=>setLang(lang==='en'?'fa':'en')}>{t('language')}</button></div><div><p className="label">{t('accent')}</p><div className="flex gap-2">{ACCENTS.map(a => <button key={a} aria-label={a} onClick={()=>setAccent(a)} className={`w-9 h-9 rounded-full border-2 transition ${accent===a?'border-[var(--text)] scale-110':'border-transparent'}`} style={{background:a}}/>)}</div></div></div>}
  {tab==='system' && (sysForm || settings.data) && (() => { const f = sysForm || settings.data!; const set = (p:Partial<SystemSettings>) => setSysForm({...f,...p}); return <div className="space-y-4"><Field label={t('systemName')}><input disabled={!can('settings:write')} className="input" value={f.system_name} onChange={e=>set({system_name:e.target.value})}/></Field><Field label={t('supportEmail')}><input disabled={!can('settings:write')} className="input" value={f.support_email} onChange={e=>set({support_email:e.target.value})}/></Field><Field label={t('lowStockThreshold')}><input disabled={!can('settings:write')} type="number" className="input" value={f.low_stock_threshold} onChange={e=>set({low_stock_threshold:Number(e.target.value)})}/></Field><label className="flex gap-3 items-center">{t('allowRegistration')}<input disabled={!can('settings:write')} type="checkbox" checked={f.allow_registration} onChange={e=>set({allow_registration:e.target.checked})}/></label>{can('settings:write') && <button className="btn btn-primary" onClick={()=>void patch<SystemSettings>('/settings',f).then(updated=>{setSysForm(updated);notify(t('saved'))})}>{t('saveSettings')}</button>}</div> })()}
  {tab==='data' && <div className="space-y-4">
    <p className="text-sm"><span className={`badge ${isLocalMode()?'badge-blue':'badge-green'}`}>{isLocalMode()?t('localModeActive'):t('remoteModeActive')}</span></p>
    {isLocalMode() ? <>
      <div><h3 className="font-bold">{t('backup')}</h3><p className="text-sm muted mt-1">{t('backupHint')}</p></div>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={()=>{ downloadLocalBackup(); notify(t('saved')) }}>{t('exportBackup')}</button>
        <label className="btn btn-secondary cursor-pointer">{t('importBackup')}
          <input type="file" accept="application/json,.json" className="hidden" onChange={e=>{ const f=e.target.files?.[0]; e.target.value=''; if(!f) return; if(!window.confirm(t('importConfirm'))) return; void importLocalBackup(f).then(()=>{ notify(t('backupImported')); window.location.assign('/login') }).catch(ex=>notify((ex as Error).message,'error')) }}/>
        </label>
      </div>
    </> : <p className="text-sm muted">{t('remoteServerHint')}</p>}
    <div className="border-t divider pt-4">
      <h3 className="font-bold">{t('configTransfer')}</h3>
      <p className="text-sm muted mt-1">{t('configTransferHint')}</p>
      <div className="flex flex-wrap items-start gap-4 mt-3">
        {qr && <img src={qr} alt={t('configTransfer')} className="w-[160px] h-[160px] rounded-xl border divider bg-white p-1"/>}
        <div className="space-y-2 min-w-0 flex-1">
          <input readOnly dir="ltr" className="input mono text-xs" value={shareLink} onFocus={e=>e.target.select()}/>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-secondary" onClick={()=>void navigator.clipboard?.writeText(shareLink).then(()=>notify(t('copied')))}>{t('copyLink')}</button>
            <button className="btn btn-secondary" onClick={()=>saveBlob(new Blob([JSON.stringify(liveConfig,null,2)],{type:'application/json'}),'zeuspanel-config.json')}>{t('exportConfig')}</button>
            <label className="btn btn-secondary cursor-pointer">{t('importConfig')}
              <input type="file" accept="application/json,.json" className="hidden" onChange={e=>{ const f=e.target.files?.[0]; e.target.value=''; if(!f) return; void f.text().then(text=>{ applyConfig(validateConfig(JSON.parse(text))); notify(t('configImported')); window.location.reload() }).catch(ex=>notify((ex as Error).message,'error')) }}/>
            </label>
          </div>
        </div>
      </div>
    </div>

  </div>}
  {tab==='sessions' && <div className="space-y-3">{sessions.data?.map(s => <div key={s.id} className="p-3 border divider rounded-xl flex justify-between"><span className="text-sm">{s.user_agent} · {dateTime(s.created_at,lang)}</span><button className="btn btn-danger" onClick={()=>void del(`/auth/sessions/${s.id}`).then(()=>sessions.reload())}>{t('revoke')}</button></div>)}</div>}
  </div></div>
}
