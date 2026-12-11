import { useEffect, useState, useRef } from 'react'
import * as XLSX from 'xlsx'

type Product = { id: string; name: string; sku: string; wh: string; category: string; stock: number; cost: number; price: number; min: number; sold: number; rev: number }
type Settings = { company: string; defaultWarehouse: string; warehouses: string[] }
type User = { email: string; password: string; name: string }

const KEY = 'vyt-stok'
const SETTINGS_KEY = 'vyt-settings'
const USERS_KEY = 'vyt-users'
const SESSION_KEY = 'vyt-session'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'forgot'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [settings, setSettings] = useState<Settings>({ company: 'Vektor Yazilim', defaultWarehouse: 'Ana depo', warehouses: ['Ana depo'] })
  const [search, setSearch] = useState('')
  const [warehouseFilter, setWarehouseFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const [form, setForm] = useState({ name: '', sku: '', category: '', stock: 0, cost: 0, price: 0, min: 5 })
  const [newWh, setNewWh] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const backupRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const session = localStorage.getItem(SESSION_KEY)
    if (session) setUser(JSON.parse(session))
    try {
      const s = localStorage.getItem(KEY); if (s) setProducts(JSON.parse(s))
      const st = localStorage.getItem(SETTINGS_KEY); if (st) setSettings(JSON.parse(st))
    } catch {}
  }, [])
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(products)) }, [products])
  useEffect(() => { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)) }, [settings])

  const note = (t: string) => { setMessage(t); setTimeout(() => setMessage(''), 3000) }
  const getUsers = (): User[] => { try { return JSON.parse(localStorage.getItem(USERS_KEY) || '[]') } catch { return [] } }
  const saveUsers = (users: User[]) => localStorage.setItem(USERS_KEY, JSON.stringify(users))

  const handleAuth = () => {
    const users = getUsers()
    if (authMode === 'signup') {
      if (!email || !password || !name) return note('Tum alanlari doldur')
      if (users.find(u => u.email === email)) return note('E-posta zaten kayitli')
      const newUser = { email, password, name }
      saveUsers([...users, newUser])
      setUser(newUser)
      localStorage.setItem(SESSION_KEY, JSON.stringify(newUser))
      note('Kayit basarili')
    }
    if (authMode === 'login') {
      const found = users.find(u => u.email === email && u.password === password)
      if (!found) return note('E-posta veya sifre hatali')
      setUser(found)
      localStorage.setItem(SESSION_KEY, JSON.stringify(found))
      note('Giris basarili')
    }
    if (authMode === 'forgot') {
      const found = users.find(u => u.email === email)
      if (!found) return note('E-posta kayitli degil')
      note('Sifreniz: ' + found.password)
    }
  }

  const logout = () => { setUser(null); localStorage.removeItem(SESSION_KEY) }

  const categories = Array.from(new Set(products.map(p => p.category).filter(Boolean)))
  const filtered = products.filter(p => (!warehouseFilter || p.wh === warehouseFilter) && (!categoryFilter || p.category === categoryFilter) && (!search || (p.name + p.sku).toLowerCase().includes(search.toLowerCase())))
  const summary = products.reduce((acc, p) => { acc.stock += p.stock; acc.value += p.stock * p.cost; acc.sold += p.sold; acc.rev += p.rev; acc.profit += p.rev - p.sold * p.cost; if (p.stock <= p.min) acc.critical++; return acc }, { stock: 0, value: 0, sold: 0, rev: 0, profit: 0, critical: 0 })
  const money = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2 }) + ' TL'

  const addProduct = () => {
    if (!form.name.trim()) return note('Urun adi gerekli')
    const wh = settings.defaultWarehouse || 'Ana depo'
    setProducts(prev => [...prev, { id: Date.now().toString(), ...form, wh, sold: 0, rev: 0 }])
    setForm({ name: '', sku: '', category: '', stock: 0, cost: 0, price: 0, min: 5 })
    note('Urun eklendi')
  }

  const importFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    e.target.value = ''
    if (file.name.toLowerCase().endsWith('.pdf')) {
      note('PDF okunuyor')
      try {
        const pdfjsLib = await import('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js')
        // @ts-ignore
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
        const buf = await file.arrayBuffer()
        // @ts-ignore
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise
        let text = ''
        for (let i = 1; i <= Math.min(pdf.numPages, 3); i++) {
          const page = await pdf.getPage(i)
          const content = await page.getTextContent()
          text += content.items.map((it: any) => it.str).join(' ') + '\n'
        }
        const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 4)
        const newProducts = lines.slice(0, 20).map((line, i) => ({ id: Date.now().toString() + i, name: line.substring(0, 50), sku: '', wh: settings.defaultWarehouse, category: '', stock: 1, cost: 0, price: 0, min: 5, sold: 0, rev: 0 }))
        setProducts(prev => [...prev, ...newProducts])
        note(newProducts.length + ' satir PDF eklendi')
      } catch { note('PDF okunamadi') }
      return
    }
    const reader = new FileReader()
    reader.onload = (evt) => {
      const data = new Uint8Array(evt.target?.result as ArrayBuffer)
      const wb = XLSX.read(data, { type: 'array' })
      const rows = XLSX.utils.sheet_to_json<any>(wb.Sheets[wb.SheetNames[0]])
      const newProducts = rows.map((r: any, i: number) => ({ id: Date.now().toString() + i, name: r['Urun'] || r['name'] || '', sku: r['Kod'] || '', wh: r['Depo'] || settings.defaultWarehouse, category: r['Kategori'] || '', stock: Number(r['Stok'] || 0), cost: Number(r['Alis'] || 0), price: Number(r['Satis'] || 0), min: 5, sold: 0, rev: 0 })).filter((p: any) => p.name)
      setProducts(prev => [...prev, ...newProducts])
      note(newProducts.length + ' urun Excel eklendi')
    }
    reader.readAsArrayBuffer(file)
  }

  const exportExcel = () => {
    const data = products.map(p => ({ Urun: p.name, Kod: p.sku, Depo: p.wh, Kategori: p.category, Stok: p.stock, Alis: p.cost, Satis: p.price }))
    const ws = XLSX.utils.json_to_sheet(data)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Stok')
    XLSX.writeFile(wb, 'stok.xlsx')
    note('Excel indirildi')
  }

  const uploadBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    const reader = new FileReader()
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer)
        const wb = XLSX.read(data, { type: 'array' })
        const rows = XLSX.utils.sheet_to_json<any>(wb.Sheets[wb.SheetNames[0]])
        const newProducts = rows.map((r: any, i: number) => ({ id: Date.now().toString() + i, name: r['Urun'] || '', sku: r['Kod'] || '', wh: r['Depo'] || settings.defaultWarehouse, category: '', stock: Number(r['Stok'] || 0), cost: 0, price: 0, min: 5, sold: 0, rev: 0 })).filter((p: any) => p.name)
        setProducts(newProducts)
        note(newProducts.length + ' urun yuklendi')
      } catch { note('Hata') }
    }
    reader.readAsArrayBuffer(file)
    e.target.value = ''
  }

  const addWarehouse = () => {
    if (!newWh.trim()) return
    setSettings(s => ({ ...s, warehouses: [...s.warehouses, newWh.trim()] }))
    setNewWh('')
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white p-8 rounded-xl shadow-md w-full max-w-sm">
          <h1 className="text-2xl font-bold mb-6 text-center">Stok Takip</h1>
          <div className="space-y-4">
            {authMode === 'signup' && <input placeholder="Ad Soyad" value={name} onChange={e => setName(e.target.value)} className="w-full border p-3 rounded" />}
            <input type="email" placeholder="E-posta" value={email} onChange={e => setEmail(e.target.value)} className="w-full border p-3 rounded" />
            {authMode !== 'forgot' && <input type="password" placeholder="Sifre" value={password} onChange={e => setPassword(e.target.value)} className="w-full border p-3 rounded" />}
            <button onClick={handleAuth} className="w-full bg-indigo-600 text-white py-3 rounded font-medium">{authMode === 'login' ? 'Giris Yap' : authMode === 'signup' ? 'Kayit Ol' : 'Sifremi Goster'}</button>
            <div className="text-center text-sm space-y-1">
              {authMode === 'login' && <><button onClick={() => setAuthMode('signup')} className="text-indigo-600 block w-full">Hesabin yok mu? Kayit ol</button><button onClick={() => setAuthMode('forgot')} className="text-gray-500 block w-full">Sifremi unuttum</button></>}
              {authMode !== 'login' && <button onClick={() => setAuthMode('login')} className="text-indigo-600">Giris ekranina don</button>}
            </div>
            {message && <div className="text-center text-sm text-red-600">{message}</div>}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-[1200px] mx-auto p-4">
      <header className="flex justify-between items-center mb-4">
        <div><h1 className="text-xl font-bold">Stok Takip Paneli</h1><small>{user.name}</small></div>
        <div className="flex gap-2 items-center"><span className="text-green-600 text-sm">{message}</span><button onClick={() => setShowSettings(!showSettings)} className="border px-3 py-1 rounded text-sm">Ayarlar</button><button onClick={logout} className="border px-3 py-1 rounded text-sm">Cikis</button></div>
      </header>
      {showSettings && <div className="bg-white border p-4 rounded mb-4"><div className="grid md:grid-cols-2 gap-2"><input value={settings.company} onChange={e => setSettings({...settings, company: e.target.value})} className="border p-2 rounded" placeholder="Firma" /><select value={settings.defaultWarehouse} onChange={e => setSettings({...settings, defaultWarehouse: e.target.value})} className="border p-2 rounded">{settings.warehouses.map(w => <option key={w}>{w}</option>)}</select></div><div className="flex gap-2 mt-2"><input value={newWh} onChange={e => setNewWh(e.target.value)} className="border p-2 rounded flex-1" placeholder="Yeni depo" /><button onClick={addWarehouse} className="bg-indigo-600 text-white px-3 rounded">Ekle</button></div></div>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-4"><Card label="Urun" value={products.length} /><Card label="Stok" value={summary.stock} /><Card label="Deger" value={money(summary.value)} /><Card label="Kritik" value={summary.critical} /></div>
      <div className="flex flex-wrap gap-2 mb-4">
        <button onClick={() => fileRef.current?.click()} className="bg-blue-600 text-white px-4 py-2 rounded">Excel / PDF Ice Aktar</button>
        <button onClick={exportExcel} className="bg-green-600 text-white px-4 py-2 rounded">Excel Disa Aktar</button>
        <button onClick={exportExcel} className="border px-4 py-2 rounded">Yedek Indir</button>
        <button onClick={() => backupRef.current?.click()} className="border px-4 py-2 rounded">Yedek Yukle</button>
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.pdf" className="hidden" onChange={importFile} />
        <input ref={backupRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={uploadBackup} />
      </div>
      <div className="bg-white border p-4 rounded mb-4">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          <Field label="Urun Adi"><input value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="border p-2 rounded w-full" /></Field>
          <Field label="Kod"><input value={form.sku} onChange={e => setForm({...form, sku: e.target.value})} className="border p-2 rounded w-full" /></Field>
          <Field label="Kategori"><input value={form.category} onChange={e => setForm({...form, category: e.target.value})} className="border p-2 rounded w-full" /></Field>
          <Field label="Stok"><input type="number" value={form.stock} onChange={e => setForm({...form, stock: +e.target.value})} className="border p-2 rounded w-full" /></Field>
          <Field label="Alis"><input type="number" value={form.cost} onChange={e => setForm({...form, cost: +e.target.value})} className="border p-2 rounded w-full" /></Field>
          <Field label="Satis"><input type="number" value={form.price} onChange={e => setForm({...form, price: +e.target.value})} className="border p-2 rounded w-full" /></Field>
        </div>
        <button onClick={addProduct} className="mt-3 bg-indigo-600 text-white px-6 py-2 rounded">Urun Ekle</button>
      </div>
      <div className="bg-white border p-3 rounded">
        <div className="flex gap-2 mb-2"><input placeholder="Ara" value={search} onChange={e => setSearch(e.target.value)} className="border p-2 rounded flex-1" /><select value={warehouseFilter} onChange={e => setWarehouseFilter(e.target.value)} className="border p-2 rounded"><option value="">Depolar</option>{settings.warehouses.map(w => <option key={w}>{w}</option>)}</select></div>
        <table className="w-full text-sm"><thead><tr>{['Urun','Kod','Depo','Stok','Islem'].map(h => <th key={h} className="text-left p-2 border-b">{h}</th>)}</tr></thead><tbody>{filtered.map(p => <tr key={p.id} className="border-b"><td className="p-2">{p.name}</td><td className="p-2">{p.sku}</td><td className="p-2">{p.wh}</td><td className="p-2">{p.stock}</td><td className="p-2"><button className="text-red-600" onClick={() => setProducts(prev => prev.filter(x => x.id !== p.id))}>Sil</button></td></tr>)}</tbody></table>
      </div>
    </div>
  )
}
function Card({ label, value }: { label: string; value: string | number }) { return <div className="bg-white border p-3 rounded"><div className="text-xs text-gray-500">{label}</div><div className="font-bold">{value}</div></div> }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div><label className="text-xs text-gray-600">{label}</label>{children}</div> }
