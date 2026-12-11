import { useState } from 'react'
import { supabase } from './lib/supabase'

type Props = { onDone?: () => void }

export default function Auth({ onDone }: Props) {
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [company, setCompany] = useState('arçelik')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setMessage(''); setError('')
    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        })
        if (error) throw error
        setMessage('Şifre yenileme bağlantısı e-posta adresinize gönderildi.')
      } else if (mode === 'signup') {
        if (password.length < 8) throw new Error('Şifre en az 8 karakter olmalıdır.')
        if (company.trim().length < 2) throw new Error('İşletme adı en az 2 karakter olmalıdır.')
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin },
        })
        if (error) throw error
        localStorage.setItem('vyt-pending-organization', company.trim())
        if (data.session) {
          const { error: orgError } = await supabase.rpc('create_organization_for_current_user', { p_name: company.trim() })
          if (orgError) throw orgError
          localStorage.removeItem('vyt-pending-organization')
          onDone?.()
        } else {
          setMessage('Hesabınız oluşturuldu. E-posta adresinize gelen doğrulama bağlantısını açın. Ardından giriş yapın.')
          setMode('login')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
        onDone?.()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem tamamlanamadı.')
    } finally {
      setBusy(false)
    }
  }

  const heading = mode === 'signup' ? 'Yeni hesap oluştur' : mode === 'reset' ? 'Şifremi yenile' : 'Hesabına giriş yap'
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0f1117] px-4 py-8 text-slate-100">
      <section className="w-full max-w-md rounded-xl border border-slate-700 bg-[#111319] p-6 shadow-2xl">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Stok Takip</h1>
          <p className="mt-1 text-sm text-slate-500">{heading}</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm text-slate-300">
            E-posta
            <input className="mt-1 w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="ornek@firma.com" />
          </label>
          {mode !== 'reset' && <label className="block text-sm text-slate-300">
            Şifre
            <input className="mt-1 w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={8} value={password} onChange={e => setPassword(e.target.value)} placeholder="En az 8 karakter" />
          </label>}
          {mode === 'signup' && <label className="block text-sm text-slate-300">
            İşletme adı
            <input className="mt-1 w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500" required minLength={2} maxLength={100} value={company} onChange={e => setCompany(e.target.value)} />
          </label>}
          {error && <p role="alert" className="rounded-md border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</p>}
          {message && <p role="status" className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</p>}
          <button disabled={busy} className="w-full rounded-md bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50">{busy ? 'Lütfen bekleyin…' : mode === 'signup' ? 'Hesap oluştur' : mode === 'reset' ? 'Yenileme bağlantısı gönder' : 'Giriş yap'}</button>
        </form>
        <div className="mt-5 flex flex-wrap justify-between gap-3 text-sm text-slate-400">
          {mode !== 'login' ? <button onClick={() => { setMode('login'); setMessage(''); setError('') }} className="hover:text-white">Giriş ekranına dön</button> : <button onClick={() => { setMode('reset'); setMessage(''); setError('') }} className="hover:text-white">Şifremi unuttum</button>}
          {mode === 'login' && <button onClick={() => { setMode('signup'); setMessage(''); setError('') }} className="text-indigo-400 hover:text-indigo-300">Yeni hesap oluştur</button>}
        </div>
      </section>
    </main>
  )
}
