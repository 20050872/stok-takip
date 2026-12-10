import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'

type Product = { id: string; name: string; sku: string; wh: string; category: string; stock: number; cost: number; price: number; min: number; sold: number; rev: number; user_id?: string }
type Movement = { t: string; name: string; n: number; d: string }

export default function App() {
  const [user, setUser] = useState<any>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login')
  const [message, setMessage] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [logs, setLogs] = useState<Movement[]>([])
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [form, setForm] = useState({ name: '', sku: '', wh: '', category: '', stock: 0, cost: 0, price: 0, min: 5 })

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null))
    const { data: listener } = supabase.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null))
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => { if (user) loadData() }, [user])

  const loadData = async () => {
    const { data: prods } = await supabase.from('products').select('*').eq('user_id', user.id)
    const { data: movs } = await supabase.from('stock_movements').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(50)
    if (prods) setProducts(prods)
    if (movs) setLogs(movs.map((m: any) => ({ t: m.type, name: m.product_name, n: m.quantity, d: new Date(m.created_at).toLocaleString('tr-TR') })))
  }

  const note = (t: string) => { setMessage(t); setTimeout(() => setMessage(''), 3000) }

  const handleAuth = async () => {
    const fn = authMode === 'login' ? supabase.auth.signInWithPassword : supabase.auth.signUp
    const { error } = await fn({ email, password })
    if (error) note(error.message)
    else note(authMode === 'login' ? 'Giriş başarılı' : 'Kayıt başarılı')
  }

  const logout = async () => { await supabase.auth.signOut(); setUser(null); setProducts([]); setLogs([]) }

  const addProduct = async () => {
    if (!form.name || !user) return note('Ürün adı gerekli')
    const { error } = await supabase.from('products').insert({ ...form, user_id: user.id, sold: 0, rev: 0 })
    if (error) note(error.message)
    else { note('Ürün eklendi'); setForm({ name: '', sku: '', wh: '', category: '', stock: 0, cost: 0, price: 0, min: 5 }); loadData() }
  }

  const changeStock = async (id: string, delta: number) => {
    const p = products.find(x => x.id === id)
    if (!p) return
    const newStock = Math.max(0, p.stock + delta)
    await supabase.from('products').update({ stock: newStock }).eq('id', id)
    await supabase.from('stock_movements').insert({ user_id: user.id, product_name: p.name, type: delta > 0 ? 'Elle giriş' : 'Elle çıkış', quantity: delta })
    loadData()
  }

  const deleteProduct = async (id: string) => {
    await supabase.from('products').delete().eq('id', id)
    loadData()
  }

  const categories = Array.from(new Set(products.map(p => p.category).filter(Boolean)))
  const filtered = products.filter(p => (!categoryFilter || p.category === categoryFilter) && (!search || (p.name + p.sku).toLowerCase().includes(search.toLowerCase())))
  const summary = products.reduce((acc, p) => { acc.stock += p.stock; acc.value += p.stock * p.cost; acc.sold += p.sold; acc.rev += p.rev; acc.profit += p.rev - p.sold * p.cost; if (p.stock <= p.min) acc.critical++; return acc }, { stock: 0, value: 0, sold: 0, rev: 0, profit: 0, critical: 0 })
  const money = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2 }) + ' ₺'

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white p-8 rounded-xl shadow-md w-full max-w-sm">
          <h1 className="text-2xl font-bold mb-6 text-center">Stok Takip</h1>
          <div className="space-y-4">
            <input type="email" placeholder="E-posta" value={email} onChange={e => setEmail(e.target.value)} className="w-full border p-3 rounded" />
            <input type="password" placeholder="Şifre" value={password} onChange={e => setPassword(e.target.value)} className="w-full border p-3 rounded" />
            <button onClick={handleAuth} className="w-full bg-indigo-600 text-white py-3 rounded font-medium">{authMode === 'login' ? 'Giriş Yap' : 'Kayıt Ol'}</button>
            <button onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')} className="w-full text-sm text-gray-600">{authMode === 'login' ? 'Hesabın yok mu? Kayıt ol' : 'Zaten hesabın var mı? Giriş yap'}</button>
            {message && <div className="text-center text-sm text-red-600">{message}</div>}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-[1200px] mx-auto p-4">
      <header className="flex justify-between items-center mb-4">
        <div><h1 className="text-xl font-bold">Stok Takip Paneli</h1><small className="text-gray-500">{user.email}</small></div>
        <div className="flex items-center gap-3"><span className="text-green-600 text-sm">{message}</span><button onClick={logout} className="text-sm border px-3 py-1 rounded">Çıkış</button></div>
      </header>
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2 mb-4">
        <Card label="Ürün çeşidi" value={products.length} />
        <Card label="Toplam stok" value={summary.stock} />
        <Card label="Stok değeri" value={money(summary.value)} />
        <Card label="Satılan" value={summary.sold} />
        <Card label="Toplam satış" value={money(summary.rev)} />
        <Card label="Kâr" value={money(summary.profit)} />
        <Card label="Kritik" value={summary.critical} />
      </div>
      <div className="bg-white border rounded-xl p-3 mb-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <input placeholder="Ürün adı" value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="border p-2 rounded" />
          <input placeholder="SKU" value={form.sku} onChange={e => setForm({...form, sku: e.target.value})} className="border p-2 rounded" />
          <input placeholder="Kategori" value={form.category} onChange={e => setForm({...form, category: e.target.value})} className="border p-2 rounded" />
          <input placeholder="Depo" value={form.wh} onChange={e => setForm({...form, wh: e.target.value})} className="border p-2 rounded" />
          <input type="number" placeholder="Stok" value={form.stock} onChange={e => setForm({...form, stock: +e.target.value})} className="border p-2 rounded" />
          <input type="number" placeholder="Alış" value={form.cost} onChange={e => setForm({...form, cost: +e.target.value})} className="border p-2 rounded" />
          <input type="number" placeholder="Satış" value={form.price} onChange={e => setForm({...form, price: +e.target.value})} className="border p-2 rounded" />
          <button onClick={addProduct} className="bg-indigo-600 text-white rounded px-4">Ekle</button>
        </div>
      </div>
      <div className="bg-white border rounded-xl p-3 mb-4">
        <div className="flex gap-2 mb-2">
          <input placeholder="Ara..." value={search} onChange={e => setSearch(e.target.value)} className="border p-2 rounded flex-1" />
          <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className="border p-2 rounded"><option value="">Tüm kategoriler</option>{categories.map(c => <option key={c}>{c}</option>)}</select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b">{['Ürün','Kod','Kategori','Stok','Alış','Satış','İşlem'].map(h => <th key={h} className="text-left p-2">{h}</th>)}</tr></thead>
            <tbody>
              {filtered.map(p => (
                <tr key={p.id} className="border-b">
                  <td className="p-2">{p.name}</td>
                  <td className="p-2">{p.sku}</td>
                  <td className="p-2">{p.category || '-'}</td>
                  <td className="p-2 text-right">
                    <button className="px-2" onClick={() => changeStock(p.id, -1)}>−</button>{p.stock}<button className="px-2" onClick={() => changeStock(p.id, 1)}>+</button>
                  </td>
                  <td className="p-2 text-right">{money(p.cost)}</td>
                  <td className="p-2 text-right">{money(p.price)}</td>
                  <td className="p-2"><button className="text-red-600" onClick={() => deleteProduct(p.id)}>Sil</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="bg-white border rounded-xl p-3">
        <b>Son hareketler</b>
        <div className="mt-2 text-sm">{logs.slice(0, 10).map((l, i) => <div key={i} className="border-b py-1">{l.d} - {l.t} - {l.name} ({l.n > 0 ? '+' : ''}{l.n})</div>)}</div>
      </div>
    </div>
  )
}

function Card({ label, value }: { label: string; value: string | number }) {
  return (<div className="bg-white border rounded-xl p-3"><div className="text-xs text-gray-500">{label}</div><div className="text-lg font-bold">{value}</div></div>)
}
