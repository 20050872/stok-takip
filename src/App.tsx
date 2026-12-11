// @ts-nocheck
import { useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'


const tl = (n) => Number(n || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺'
const num = (n) => Number(n || 0)
const run = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data }

const EMPTY = { name: '', sku: '', category: '', wh: 'Ana depo', stock: 0, cost: 0, price: 0, min: 5 }
const inp = 'w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100'
const btn = 'rounded-md border border-gray-300 px-2.5 py-1.5 text-sm hover:bg-gray-100 disabled:opacity-40 dark:border-gray-600 dark:hover:bg-gray-700'
const btnP = 'rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-40'

/* ---------------- Giriş / Kayıt ---------------- */
function Auth() {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [firma, setFirma] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setMsg(''); setBusy(true)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { firma_adi: firma.trim() || 'Firmam' } } })
        if (error) throw error
        if (!data.session) setMsg('Kayıt alındı. E-postanıza gelen doğrulama bağlantısına tıklayıp giriş yapın.')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
        if (error) throw error
        setMsg('Şifre sıfırlama bağlantısı e-postanıza gönderildi.')
      }
    } catch (err) {
      setMsg(err.message === 'Invalid login credentials' ? 'E-posta veya şifre hatalı.' : err.message)
    } finally { setBusy(false) }
  }

  const title = { login: 'Giriş yap', register: 'Kayıt ol', reset: 'Şifremi unuttum' }[mode]
  return (
    <div className="mx-auto mt-16 max-w-sm p-4">
      <h1 className="mb-1 text-xl font-semibold">Stok Takip</h1>
      <p className="mb-4 text-sm text-gray-500">Vektör Yazılım & Tasarım</p>
      <form onSubmit={submit} className="grid gap-3">
        <h2 className="font-medium">{title}</h2>
        {mode === 'register' && <input className={inp} placeholder="Firma adı" value={firma} onChange={(e) => setFirma(e.target.value)} required />}
        <input className={inp} type="email" placeholder="E-posta" value={email} onChange={(e) => setEmail(e.target.value)} required />
        {mode !== 'reset' && <input className={inp} type="password" minLength={8} placeholder="Şifre (en az 8 karakter)" value={password} onChange={(e) => setPassword(e.target.value)} required />}
        <button className={btnP} disabled={busy}>{busy ? 'İşleniyor…' : 'Devam'}</button>
        {msg && <p className="text-sm text-amber-600">{msg}</p>}
      </form>
      <div className="mt-4 flex gap-3 text-sm text-indigo-600">
        <button onClick={() => { setMode('login'); setMsg('') }}>Giriş</button>
        <button onClick={() => { setMode('register'); setMsg('') }}>Kayıt</button>
        <button onClick={() => { setMode('reset'); setMsg('') }}>Şifremi unuttum</button>
      </div>
    </div>
  )
}

function NewPassword({ onDone }) {
  const [p, setP] = useState('')
  const [msg, setMsg] = useState('')
  return (
    <form className="mx-auto mt-16 grid max-w-sm gap-3 p-4" onSubmit={async (e) => {
      e.preventDefault()
      const { error } = await supabase.auth.updateUser({ password: p })
      if (error) setMsg(error.message); else onDone()
    }}>
      <h2 className="font-medium">Yeni şifre belirle</h2>
      <input className={inp} type="password" minLength={8} value={p} onChange={(e) => setP(e.target.value)} required />
      <button className={btnP}>Kaydet</button>
      {msg && <p className="text-sm text-red-600">{msg}</p>}
    </form>
  )
}

/* ---------------- E-irsaliye XML (UBL-TR) okuma ---------------- */
function gx(root, tag) { const e = root ? root.getElementsByTagNameNS('*', tag)[0] : null; return e ? e.textContent.trim() : '' }
function parseUBL(text) {
  const d = new DOMParser().parseFromString(text, 'text/xml')
  if (d.getElementsByTagName('parsererror').length) throw new Error('XML dosyası okunamadı')
  const lines = [...d.getElementsByTagNameNS('*', 'DespatchLine'), ...d.getElementsByTagNameNS('*', 'InvoiceLine')]
  const meta = {
    noteNo: gx(d.documentElement, 'ID'),
    date: gx(d.documentElement, 'IssueDate'),
    supplier: gx(d.getElementsByTagNameNS('*', 'DespatchSupplierParty')[0] || d.getElementsByTagNameNS('*', 'AccountingSupplierParty')[0], 'Name'),
  }
  const items = lines.map((l) => {
    const it = l.getElementsByTagNameNS('*', 'Item')[0]
    const sku = gx(it && it.getElementsByTagNameNS('*', 'SellersItemIdentification')[0], 'ID') || gx(it && it.getElementsByTagNameNS('*', 'BuyersItemIdentification')[0], 'ID')
    const q = gx(l, 'DeliveredQuantity') || gx(l, 'InvoicedQuantity')
    return { name: gx(it, 'Name') || gx(it, 'Description'), sku, qty: Math.max(0, Math.round(parseFloat(q) || 0)), cost: parseFloat(gx(l, 'PriceAmount')) || 0 }
  })
  return { meta, items }
}

/* ---------------- Ana uygulama ---------------- */
function Stok({ session }) {
  const [rows, setRows] = useState([])
  const [moves, setMoves] = useState([])
  const [info, setInfo] = useState({ firma: '', role: 'viewer' })
  const [form, setForm] = useState(EMPTY)
  const [editId, setEditId] = useState(null)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)
  const [qty, setQty] = useState({})
  const [msg, setMsg] = useState({ t: '', ok: true })
  const [delConfirm, setDelConfirm] = useState(null)
  const [irs, setIrs] = useState(null) // { meta, items }
  const canWrite = info.role === 'owner' || info.role === 'staff'

  const say = (t, ok = true) => { setMsg({ t, ok }); setTimeout(() => setMsg({ t: '', ok: true }), 5000) }
  const guard = async (fn, okText) => { try { await fn(); if (okText) say(okText) } catch (e) { say(e.message, false) } }

  async function refresh() {
    const [p, m] = await Promise.all([
      run(supabase.from('product_stats').select('*').order('name')),
      run(supabase.from('stock_movements').select('created_at,type,qty,note,products(name)').order('created_at', { ascending: false }).limit(15)),
    ])
    setRows(p); setMoves(m)
  }
  useEffect(() => {
    guard(async () => {
      const ms = await run(supabase.from('memberships').select('role, organizations(name)').limit(1))
      if (ms[0]) setInfo({ role: ms[0].role, firma: ms[0].organizations?.name || '' })
      await refresh()
    })
  }, [])

  const sum = useMemo(() => rows.reduce((a, r) => ({
    kind: a.kind + 1, stock: a.stock + num(r.stock), value: a.value + num(r.stock) * num(r.cost),
    sold: a.sold + num(r.sold), rev: a.rev + num(r.revenue), profit: a.profit + num(r.profit),
    low: a.low + (num(r.stock) <= num(r.min) ? 1 : 0),
  }), { kind: 0, stock: 0, value: 0, sold: 0, rev: 0, profit: 0, low: 0 }), [rows])

  const cats = [...new Set(rows.map((r) => r.category).filter(Boolean))]
  const list = rows.filter((r) =>
    (!cat || r.category === cat) && (!onlyLow || num(r.stock) <= num(r.min)) &&
    (!q || (r.name + ' ' + (r.sku || '')).toLowerCase().includes(q.toLowerCase())))
  const n = (id) => Math.max(1, parseInt(qty[id]) || 1)

  const save = (e) => {
    e.preventDefault()
    if (!form.name.trim()) return say('Ürün adı gerekli', false)
    guard(async () => {
      const f = { name: form.name.trim(), sku: form.sku.trim() || null, category: form.category.trim() || null, wh: form.wh.trim() || 'Ana depo',
        cost: num(form.cost), price: num(form.price), min: num(form.min) }
      if (editId) await run(supabase.from('products').update(f).eq('id', editId))
      else await run(supabase.from('products').insert({ ...f, stock: Math.max(0, parseInt(form.stock) || 0) }))
      setForm(EMPTY); setEditId(null); await refresh()
    }, editId ? 'Ürün güncellendi' : 'Ürün eklendi')
  }
  const sell = (r) => guard(async () => { await run(supabase.rpc('sell_product', { p_product: r.id, p_qty: n(r.id), p_price: null })); await refresh() }, `${n(r.id)} adet satıldı`)
  const addIn = (r) => guard(async () => { await run(supabase.rpc('add_stock', { p_product: r.id, p_qty: n(r.id), p_note: null })); await refresh() }, `${n(r.id)} adet stok girişi yapıldı`)
  const remove = (r) => {
    if (delConfirm !== r.id) { setDelConfirm(r.id); setTimeout(() => setDelConfirm(null), 3000); return }
    guard(async () => { await run(supabase.from('products').update({ is_active: false }).eq('id', r.id)); setDelConfirm(null); await refresh() }, 'Ürün listeden kaldırıldı')
  }
  const edit = (r) => { setEditId(r.id); setForm({ name: r.name, sku: r.sku || '', category: r.category || '', wh: r.wh || 'Ana depo', stock: r.stock, cost: r.cost, price: r.price, min: r.min }); window.scrollTo(0, 0) }

  const onFile = (e) => {
    const f = e.target.files[0]; e.target.value = ''
    if (!f) return
    guard(async () => {
      if (!f.name.toLowerCase().endsWith('.xml')) throw new Error('Şimdilik sadece e-irsaliye XML dosyası okunabiliyor. PDF/fotoğraf desteği sonraki adımda eklenecek.')
      const r = parseUBL(await f.text())
      if (!r.items.length) throw new Error('Dosyada ürün satırı bulunamadı')
      setIrs(r)
    })
  }
  const applyIrs = () => guard(async () => {
    const items = irs.items.filter((i) => i.qty > 0 && (i.name.trim() || i.sku.trim()))
    const res = await run(supabase.rpc('apply_delivery', { p_supplier: irs.meta.supplier || null, p_note_no: irs.meta.noteNo || null, p_note_date: irs.meta.date || null, p_source: 'xml', p_items: items }))
    setIrs(null); await refresh()
    say(`${res.kalem} kalem stoğa işlendi${res.yeni_urun ? `, ${res.yeni_urun} yeni ürün oluşturuldu (satış fiyatını girin)` : ''}`)
  })
  const setItem = (i, k, v) => setIrs({ ...irs, items: irs.items.map((x, j) => (j === i ? { ...x, [k]: v } : x)) })
  const typeTr = { acilis: 'Açılış', satis: 'Satış', giris: 'Elle giriş', irsaliye: 'İrsaliye', duzeltme: 'Sayım düzeltme' }

  const Card = ({ t, v }) => (<div className="rounded-lg border border-gray-200 p-3 dark:border-gray-700"><div className="text-xs text-gray-500">{t}</div><div className="text-lg font-semibold">{v}</div></div>)

  return (
    <div className="mx-auto max-w-[1200px] p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div><h1 className="text-xl font-semibold">Stok Takip</h1><p className="text-sm text-gray-500">{info.firma} · {session.user.email}{!canWrite && ' · Salt okunur'}</p></div>
        <button className={btn} onClick={() => supabase.auth.signOut()}>Çıkış</button>
      </header>
      {msg.t && <div className={`mb-3 rounded-md px-3 py-2 text-sm ${msg.ok ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{msg.t}</div>}

      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-7">
        <Card t="Ürün çeşidi" v={sum.kind} /><Card t="Toplam stok" v={sum.stock} /><Card t="Stok değeri (alış)" v={tl(sum.value)} />
        <Card t="Satılan adet" v={sum.sold} /><Card t="Toplam satış" v={tl(sum.rev)} /><Card t="Kâr" v={tl(sum.profit)} /><Card t="Kritik stok" v={sum.low} />
      </div>

      {canWrite && (
        <form onSubmit={save} className="mb-4 grid grid-cols-2 items-end gap-2 rounded-lg border border-gray-200 p-3 md:grid-cols-4 lg:grid-cols-8 dark:border-gray-700">
          {[['name', 'Ürün adı', 'text'], ['sku', 'Stok kodu', 'text'], ['category', 'Kategori', 'text'], ['wh', 'Depo / raf', 'text'], ['stock', 'Stok', 'number'], ['cost', 'Alış ₺', 'number'], ['price', 'Satış ₺', 'number'], ['min', 'Kritik stok', 'number']].map(([k, l, t]) => (
            <label key={k} className="text-xs text-gray-500">{l}
              <input className={inp} type={t} min={t === 'number' ? 0 : undefined} step={k === 'cost' || k === 'price' ? '0.01' : undefined}
                disabled={editId && k === 'stock'} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
            </label>))}
          <div className="col-span-2 flex gap-2 md:col-span-4 lg:col-span-8">
            <button className={btnP}>{editId ? 'Kaydet' : 'Ürün ekle'}</button>
            {editId && <button type="button" className={btn} onClick={() => { setEditId(null); setForm(EMPTY) }}>Vazgeç</button>}
            <label className={btn + ' cursor-pointer'}>İrsaliye yükle (XML)<input type="file" accept=".xml,text/xml" className="hidden" onChange={onFile} /></label>
            {editId && <span className="self-center text-xs text-gray-500">Stok adedi buradan değil, "Sat" / "+ Giriş" ile değişir.</span>}
          </div>
        </form>)}

      {irs && (
        <div className="mb-4 rounded-lg border border-indigo-300 p-3">
          <h3 className="mb-1 font-medium">İrsaliye kontrolü</h3>
          <p className="mb-2 text-sm text-gray-500">{irs.meta.supplier || 'Tedarikçi bilinmiyor'} · No: {irs.meta.noteNo || '-'} · Tarih: {irs.meta.date || '-'}. Satırları kontrol edin, sonra stoğa işleyin.</p>
          <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-sm">
            <thead><tr className="text-left text-xs text-gray-500"><th>Ürün</th><th>Kod</th><th>Adet</th><th>Birim alış</th><th>Durum</th><th></th></tr></thead>
            <tbody>{irs.items.map((it, i) => {
              const m = rows.find((r) => (it.sku && r.sku && r.sku.toLowerCase() === it.sku.toLowerCase()) || (it.name && r.name.trim().toLowerCase() === it.name.trim().toLowerCase()))
              return (<tr key={i}>
                <td><input className={inp} value={it.name} onChange={(e) => setItem(i, 'name', e.target.value)} /></td>
                <td><input className={inp} value={it.sku} onChange={(e) => setItem(i, 'sku', e.target.value)} /></td>
                <td><input className={inp + ' w-20'} type="number" min="0" value={it.qty} onChange={(e) => setItem(i, 'qty', Math.max(0, parseInt(e.target.value) || 0))} /></td>
                <td><input className={inp + ' w-24'} type="number" min="0" step="0.01" value={it.cost} onChange={(e) => setItem(i, 'cost', parseFloat(e.target.value) || 0)} /></td>
                <td className="px-2">{m ? `Mevcut: ${m.stock} → ${num(m.stock) + it.qty}` : 'Yeni ürün olarak eklenecek'}</td>
                <td><button className={btn} onClick={() => setIrs({ ...irs, items: irs.items.filter((_, j) => j !== i) })}>Çıkar</button></td>
              </tr>)
            })}</tbody></table></div>
          <div className="mt-3 flex gap-2"><button className={btnP} onClick={applyIrs}>Stoğa işle</button><button className={btn} onClick={() => setIrs(null)}>İptal</button></div>
        </div>)}

      <div className="mb-2 flex flex-wrap gap-2">
        <input className={inp + ' max-w-xs'} placeholder="Ürün ara (ad veya kod)" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={inp + ' max-w-[180px]'} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Tüm kategoriler</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} />Sadece kritik stok</label>
      </div>

      <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700"><table className="w-full min-w-[960px] text-sm">
        <thead><tr className="bg-gray-50 text-left text-xs text-gray-500 dark:bg-gray-800">
                {['Ürün', 'Kod', 'Depo', 'Stok', 'Alış', 'Satış', 'Satılan', 'Toplam satış', 'İşlem'].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
        <tbody>
          {list.length === 0 && <tr><td colSpan="9" className="p-6 text-center text-gray-500">Henüz ürün yok. Yukarıdaki formdan ekleyin.</td></tr>}
          {list.map((r) => {
            const st = num(r.stock)
            return (<tr key={r.id} className="border-t border-gray-200 dark:border-gray-700">
              <td className="p-2">{r.name}{r.category && <span className="ml-1 text-xs text-gray-400">({r.category})</span>}</td>
              <td className="p-2">{r.sku}</td><td className="p-2">{r.wh}</td>
              <td className={`p-2 font-semibold ${st === 0 ? 'text-red-600' : st <= num(r.min) ? 'text-amber-600' : ''}`}>{st}</td>
              <td className="p-2">{tl(r.cost)}</td><td className="p-2">{tl(r.price)}</td><td className="p-2">{num(r.sold)}</td><td className="p-2">{tl(r.revenue)}</td>
              <td className="p-2">{canWrite && <div className="flex items-center gap-1">
                <input className={inp + ' w-16'} type="number" min="1" value={qty[r.id] ?? 1} onChange={(e) => setQty({ ...qty, [r.id]: e.target.value })} />
                <button className={btnP} onClick={() => sell(r)}>Sat</button>
                <button className={btn} onClick={() => addIn(r)}>+ Giriş</button>
                <button className={btn} onClick={() => edit(r)}>Düzenle</button>
                <button className={btn + ' text-red-600'} onClick={() => remove(r)}>{delConfirm === r.id ? 'Emin misin?' : 'Kaldır'}</button>
              </div>}</td></tr>)
          })}
        </tbody></table></div>

      <h3 className="mb-1 mt-6 font-medium">Son stok hareketleri</h3>
      <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-sm"><tbody>
        {moves.length === 0 && <tr><td className="p-2 text-gray-500">Henüz hareket yok</td></tr>}
        {moves.map((m, i) => (<tr key={i} className="border-t border-gray-200 dark:border-gray-700">
          <td className="p-1.5 text-gray-500">{new Date(m.created_at).toLocaleString('tr-TR')}</td><td className="p-1.5">{typeTr[m.type] || m.type}</td>
          <td className="p-1.5">{m.products?.name}</td><td className={`p-1.5 text-right font-medium ${m.qty < 0 ? 'text-red-600' : 'text-green-700'}`}>{m.qty > 0 ? '+' : ''}{m.qty}</td></tr>))}
      </tbody></table></div>
    </div>
  )
}

/* ---------------- Oturum kontrolü ---------------- */
export default function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [recovery, setRecovery] = useState(false)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false) })
    const { data } = supabase.auth.onAuthStateChange((ev, s) => { setSession(s); if (ev === 'PASSWORD_RECOVERY') setRecovery(true) })
    return () => data.subscription.unsubscribe()
  }, [])
  if (loading) return <p className="p-6">Yükleniyor…</p>
  if (recovery) return <NewPassword onDone={() => setRecovery(false)} />
  return session ? <Stok session={session} /> : <Auth />
}
