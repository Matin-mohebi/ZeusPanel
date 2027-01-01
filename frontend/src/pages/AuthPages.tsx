import React, { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, HardDrive, Languages, LockKeyhole, Moon, ShieldCheck, Smartphone, Sun, Zap } from 'lucide-react'
import { useAuth, usePrefs } from '../contexts/AppContext'
import { getServerMode, getServerUrl, post, setServerMode, setServerUrl, type ServerMode } from '../services/api'
import { localHasUsers } from '../services/localEngine'
import { Field } from '../components/ui'

function Shell({ children }: { children: React.ReactNode }) {
  const { t, lang, setLang, theme, setTheme } = usePrefs()
  return <div className="min-h-dvh grid lg:grid-cols-[1.05fr_1fr] bg-[var(--bg)]">
    <div className="hidden lg:flex relative overflow-hidden bg-[#12141f] text-white p-12 flex-col justify-between"><div className="flex items-center gap-3 relative"><div className="w-11 h-11 rounded-xl bg-[#256fec] flex items-center justify-center"><Zap size={25} fill="currentColor"/></div><div><div className="font-extrabold text-xl">ZeusPanel</div><div className="mono text-[10px] tracking-widest text-slate-400">POWER BEYOND MANAGEMENT</div></div></div><div className="max-w-lg relative"><div className="mono text-xs uppercase tracking-[.25em] text-blue-400 mb-5">CONTROL · CLARITY · VELOCITY</div><h2 className="text-5xl font-extrabold leading-[1.08] tracking-tight mb-6">Command every signal. Move with precision.</h2><p className="text-slate-400 text-lg leading-relaxed">A modular, bilingual operations platform built for teams that value security, clean architecture and live data.</p></div><div className="flex items-center gap-3 text-sm text-slate-300 relative"><ShieldCheck className="text-blue-400"/> Argon2id · JWT Rotation · RBAC · Audit Trail</div></div>
    <div className="p-5 sm:p-10 flex flex-col min-h-dvh"><div className="flex justify-between items-center"><Link to="/login" className="lg:hidden font-extrabold text-lg flex items-center gap-2"><Zap className="text-blue-500"/>ZeusPanel</Link><div className="ms-auto flex gap-1"><button className="btn btn-ghost btn-icon" onClick={() => setLang(lang === 'en' ? 'fa' : 'en')} aria-label={t('language')}><Languages size={19}/></button><button className="btn btn-ghost btn-icon" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={t('theme')}>{theme === 'dark' ? <Sun size={19}/> : <Moon size={19}/>}</button></div></div><div className="flex-1 flex items-center justify-center py-8"><div className="w-full max-w-md">{children}</div></div></div>
  </div>
}

/** Local (this device as server) vs remote server picker, persisted. */
export function ServerModePicker({ mode, onChange }: { mode: ServerMode; onChange: (m: ServerMode) => void }) {
  const { t } = usePrefs()
  const options: Array<{ id: ServerMode; label: string; hint: string; icon: React.ReactNode }> = [
    { id: 'local', label: t('localServer'), hint: t('localServerHint'), icon: <Smartphone size={18}/> },
    { id: 'remote', label: t('remoteServer'), hint: t('remoteServerHint'), icon: <HardDrive size={18}/> },
  ]
  return <div className="mb-5">
    <p className="label">{t('serverMode')}</p>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label={t('serverMode')}>
      {options.map(o => <button key={o.id} type="button" role="radio" aria-checked={mode === o.id}
        onClick={() => { setServerMode(o.id); onChange(o.id) }}
        className={`text-start p-3 rounded-xl border transition ${mode === o.id ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'divider bg-[var(--surface)]'}`}>
        <span className="flex items-center gap-2 font-bold text-sm">{o.icon}{o.label}</span>
        <span className="block text-xs muted mt-1">{o.hint}</span>
      </button>)}
    </div>
  </div>
}

function RemoteServerField() {
  const { t } = usePrefs()
  const [server, setServer] = useState(getServerUrl())
  const [saved, setSaved] = useState(false)
  return <details className="mt-6 p-4 rounded-xl border divider" open>
    <summary className="cursor-pointer text-sm font-semibold">{t('server')}</summary>
    <div className="mt-3 space-y-2">
      <Field label={t('serverUrl')}><input type="url" dir="ltr" placeholder="https://panel.example.com" value={server} onChange={e => { setServer(e.target.value); setSaved(false) }} className="input mono text-sm"/></Field>
      <p className="text-xs muted">{t('serverHint')}</p>
      <button type="button" className="btn btn-secondary" onClick={() => { setServerUrl(server); setServer(getServerUrl()); setSaved(true) }}>{t('save')}{saved ? ' ✓' : ''}</button>
    </div>
  </details>
}

export function LoginPage() {
  const { login } = useAuth(); const { t, dir } = usePrefs(); const nav = useNavigate(); const loc = useLocation()
  const [mode, setMode] = useState<ServerMode>(getServerMode())
  const firstRun = mode === 'local' && !localHasUsers()
  const [email, setEmail] = useState(mode === 'remote' ? 'admin@zeuspanel.example.com' : '')
  const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('')
    try { await login(email, password); nav((loc.state as { from?: string })?.from || '/dashboard', { replace: true }) }
    catch (err) { setError(err instanceof Error ? err.message : 'Login failed') } finally { setBusy(false) }
  }
  return <Shell>
    <div className="mb-8"><h1 className="text-3xl font-extrabold tracking-tight">{t('loginTitle')}</h1><p className="muted mt-2">{t('loginSubtitle')}</p></div>
    <ServerModePicker mode={mode} onChange={m => { setMode(m); if (m === 'local' && email === 'admin@zeuspanel.example.com') setEmail('') }} />
    {firstRun && <div className="mb-5 p-4 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] text-sm">
      <p className="font-bold">{t('firstRunTitle')}</p><p className="muted mt-1">{t('firstRunHint')}</p>
      <Link className="btn btn-primary mt-3" to="/register">{t('signUp')}</Link>
    </div>}
    <form onSubmit={submit} className="space-y-4">
      <Field label={t('email')}><input type="email" required value={email} onChange={e => setEmail(e.target.value)} className="input"/></Field>
      <Field label={t('password')}><input type="password" required value={password} onChange={e => setPassword(e.target.value)} className="input"/></Field>
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      <button disabled={busy} className="btn btn-primary w-full" type="submit">{t('signIn')}<ArrowRight size={17} className={dir === 'rtl' ? 'rotate-180' : ''}/></button>
    </form>
    <div className="flex justify-between mt-5 text-sm"><Link className="text-[var(--accent)]" to="/forgot-password">{t('forgot')}</Link><Link className="text-[var(--accent)]" to="/register">{t('signUp')}</Link></div>
    {mode === 'remote' && <RemoteServerField/>}
    {mode === 'remote' && <div className="mt-4 p-4 rounded-xl border divider text-xs muted flex gap-3"><LockKeyhole size={18}/><span><b className="mono">admin@zeuspanel.example.com</b> · <span className="mono">ADMIN_PASSWORD</span></span></div>}
  </Shell>
}

export function RegisterPage() {
  const { register } = useAuth(); const { t } = usePrefs(); const nav = useNavigate()
  const [mode, setMode] = useState<ServerMode>(getServerMode())
  const firstRun = mode === 'local' && !localHasUsers()
  const [seedDemo, setSeedDemo] = useState(true)
  const [form, setForm] = useState({ name: '', email: '', password: '' }); const [error, setError] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try { await register(form.name, form.email, form.password, firstRun && seedDemo); nav('/dashboard') }
    catch (err) { setError(err instanceof Error ? err.message : 'Registration failed') }
  }
  return <Shell>
    <h1 className="text-3xl font-extrabold mb-6">{firstRun ? t('firstRunTitle') : t('registerTitle')}</h1>
    <ServerModePicker mode={mode} onChange={setMode} />
    {firstRun && <p className="muted text-sm mb-5">{t('firstRunHint')}</p>}
    <form onSubmit={submit} className="space-y-4">
      <Field label={t('name')}><input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="input"/></Field>
      <Field label={t('email')}><input required type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="input"/></Field>
      <Field label={t('password')}><input required type="password" minLength={8} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} className="input"/></Field>
      {firstRun && <label className="flex gap-3 items-center text-sm"><input type="checkbox" checked={seedDemo} onChange={e => setSeedDemo(e.target.checked)}/>{t('seedDemo')}</label>}
      {error && <p className="text-red-500 text-sm">{error}</p>}
      <button className="btn btn-primary w-full">{t('signUp')}</button>
    </form>
    {mode === 'remote' && <RemoteServerField/>}
    <Link to="/login" className="block text-center text-sm mt-4">{t('signIn')}</Link>
  </Shell>
}

export function ForgotPasswordPage() {
  const { t } = usePrefs(); const [email, setEmail] = useState('')
  const [result, setResult] = useState<{ message: string; dev_reset_token?: string } | null>(null)
  const submit = async (e: React.FormEvent) => { e.preventDefault(); setResult(await post('/auth/forgot-password', { email })) }
  return <Shell><h1 className="text-2xl font-bold mb-5">{t('forgotTitle')}</h1>
    <form onSubmit={submit} className="space-y-4"><Field label={t('email')}><input type="email" required value={email} onChange={e => setEmail(e.target.value)} className="input"/></Field><button className="btn btn-primary w-full">{t('sendReset')}</button></form>
    {result && <div className="card p-4 mt-6 text-sm"><p>{result.message}</p>{result.dev_reset_token && <Link className="btn btn-secondary mt-3" to={`/reset-password?token=${encodeURIComponent(result.dev_reset_token)}`}>{t('resetPassword')}</Link>}</div>}
  </Shell>
}

export function ResetPasswordPage() {
  const [params] = useSearchParams(); const { t } = usePrefs(); const nav = useNavigate()
  const [token, setToken] = useState(params.get('token') || ''); const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try { await post('/auth/reset-password', { token, password }); nav('/login') }
    catch (err) { setError(err instanceof Error ? err.message : 'Reset failed') }
  }
  return <Shell><form onSubmit={submit} className="space-y-4">
    <Field label={t('resetToken')}><input required value={token} onChange={e => setToken(e.target.value)} className="input"/></Field>
    <Field label={t('newPassword')}><input required minLength={8} type="password" value={password} onChange={e => setPassword(e.target.value)} className="input"/></Field>
    {error && <p className="text-red-500 text-sm">{error}</p>}
    <button className="btn btn-primary w-full">{t('resetPassword')}</button></form></Shell>
}
