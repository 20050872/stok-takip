import { useEffect, useState } from 'react'

type Product = { id: string; name: string; sku: string; wh: string; category: string; stock: number; cost: number; price: number; min: number; sold: number; rev: number }
type Movement = { t: string; name: string; n: number; d: string }

const KEY = 'vyt-stok'
const LOG_KEY = 'vyt-log'

export default function App() {
  const [products, setProducts] = useState<Product[]>([])
  const [logs, setLogs] = useState<Movement[]>([])
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [message, setMessage] = useState('')
  const [form, setForm] = useState({ name: '', sku: '', wh: '', category: '', stock: 0, cost: 0, price: 0, min: 5 })

  useEffect(() => {
    try {
      const s = localStorage.getItem(KEY)
      if (s) setProducts(JSON.parse(s))
      const l = localStorage.getItem(LOG_KEY)
      if (l) setLogs(JSON.parse(l))
    } catch {}
  }, [])

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(products)) }, [products])
  useEffect(() => { localStorage.setItem(LOG_KEY, JSON.stringify(logs)) }, [logs])

  const note = (t: string) => { setMessage(t); setTimeout(() => setMessage(''), 2500) }

  const categories = Array.from(new Set(products.map(p => p.category).filter(Boolean)))
  const filtered = products.filter(p => (!categoryFilter || p.category === categoryFilter) && (!search || (p.name + p.sku).toLowerCase().includes(search.toLowerCase())))

  const summary = products.reduce((acc, p) => {
    acc.stock += p.stock; acc.value += p.stock * p.cost; acc.sold += p.sold; acc.rev += p.rev
    acc.profit += p.rev - p.sold * p.cost; if (p.stock <= p.min) acc.critical++
    return acc
  }, { stock: 0, value: 0, sold: 0, rev: 0, profit: 0, critical: 0 })

  const money = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2 }) + ' ₺'

  return (
    <div className="max-w-[1200px] mx-auto p-4">
      <header className="flex justify-between items-center mb-4">
        <div>
          <h1 className="text-xl font-bold">Stok Takip Paneli</h1>
          <small className="text-gray-500">Vektör Yazılım & Tasarım</small>
        </div>
        <div className="text-green-600 text-sm">{message}</div>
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
          <button className="bg-indigo-600 text-white rounded px-4" onClick={() => {
            if (!form.name) return note('Ad gerekli')
            setProducts(prev => [...prev, { id: Date.now().toString(), ...form, sold: 0, rev: 0 }])
            setForm({ name: '', sku: '', wh: '', category: '', stock: 0, cost: 0, price: 0, min: 5 })
            note('Eklendi')
          }}>Ekle</button>
        </div>
      </div>

      <div className="bg-white border rounded-xl p-3 mb-4">
        <div className="flex gap-2 mb-2">
          <input placeholder="Ara..." value={search} onChange={e => setSearch(e.target.value)} className="border p-2 rounded flex-1" />
          <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className="border p-2 rounded">
            <option value="">Tüm kategoriler</option>
            {categories.map(c => <option key={c}>{c}</option>)}
          </select>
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
                    <button className="px-2" onClick={() => { if (p.stock > 0) setProducts(prev => prev.map(x => x.id === p.id ? {...x, stock: x.stock - 1} : x)) }}>−</button>
                    {p.stock}
                    <button className="px-2" onClick={() => setProducts(prev => prev.map(x => x.id === p.id ? {...x, stock: x.stock + 1} : x))}>+</button>
                  </td>
                  <td className="p-2 text-right">{money(p.cost)}</td>
                  <td className="p-2 text-right">{money(p.price)}</td>
                  <td className="p-2"><button className="text-red-600" onClick={() => setProducts(prev => prev.filter(x => x.id !== p.id))}>Sil</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border rounded-xl p-3">
        <b>Son hareketler</b>
        <div className="mt-2 text-sm">
          {logs.slice(0, 10).map((l, i) => (
            <div key={i} className="border-b py-1">{l.d} - {l.t} - {l.name} ({l.n > 0 ? '+' : ''}{l.n})</div>
          ))}
        </div>
      </div>
    </div>
  )
}

function Card({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-white border rounded-xl p-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-lg font-bold">{value}</div>
    </div>
  )
}
