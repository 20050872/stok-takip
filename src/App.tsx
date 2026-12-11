import { useEffect, useState, useRef } from 'react'
import * as XLSX from 'xlsx'

type Product = {
  id: string
  name: string
  sku: string
  wh: string
  category: string
  stock: number
  cost: number
  price: number
  min: number
  sold: number
  rev: number
}

const KEY = 'vyt-stok'

export default function App() {
  const [products, setProducts] = useState<Product[]>([])
  const [search, setSearch] = useState('')
  const [warehouseFilter, setWarehouseFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [message, setMessage] = useState('')
  const [form, setForm] = useState({ name: '', sku: '', wh: 'Ana depo', category: '', stock: 0, cost: 0, price: 0, min: 5 })
  const fileRef = useRef<HTMLInputElement>(null)
  const backupRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    try { const s = localStorage.getItem(KEY); if (s) setProducts(JSON.parse(s)) } catch {}
  }, [])
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(products)) }, [products])

  const note = (t: string) => { setMessage(t); setTimeout(() => setMessage(''), 2500) }
  const warehouses = Array.from(new Set(products.map(p => p.wh).filter(Boolean)))
  const categories = Array.from(new Set(products.map(p => p.category).filter(Boolean)))
  const filtered = products.filter(p => (!warehouseFilter || p.wh === warehouseFilter) && (!categoryFilter || p.category === categoryFilter) && (!search || (p.name + ' ' + p.sku).toLowerCase().includes(search.toLowerCase())))
  const summary = products.reduce((acc, p) => { acc.stock += p.stock; acc.value += p.stock * p.cost; acc.sold += p.sold; acc.rev += p.rev; acc.profit += p.rev - p.sold * p.cost; if (p.stock <= p.min) acc.critical++; return acc }, { stock: 0, value: 0, sold: 0, rev: 0, profit: 0, critical: 0 })
  const money = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2 }) + ' ₺'

  const importExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    const reader = new FileReader()
    reader.onload = (evt) => {
      const data = new Uint8Array(evt.target?.result as ArrayBuffer)
      const wb = XLSX.read(data, { type: 'array' })
      const sheet = wb.Sheets[wb.SheetNames[0]]
      const rows = XLSX.utils.sheet_to_json<any>(sheet)
      const newProducts = rows.map((r: any, i: number) => ({
        id: Date.now().toString() + i,
        name: r['Ürün'] || r['name'] || r['Ad'] || '',
        sku: r['Kod'] || r['SKU'] || r['sku'] || '',
        wh: r['Depo'] || r['wh'] || 'Ana depo',
        category: r['Kategori'] || r['category'] || '',
        stock: Number(r['Stok'] || r['stock'] || 0),
        cost: Number(r['Alış'] || r['cost'] || 0),
        price: Number(r['Satış'] || r['price'] || 0),
        min: Number(r['Kritik'] || r['min'] || 5),
        sold: 0, rev: 0
      })).filter((p: any) => p.name)
      setProducts(prev => [...prev, ...newProducts])
      note(newProducts.length + ' ürün içe aktarıldı')
    }
    reader.readAsArrayBuffer(file)
    e.target.value = ''
  }

  const exportExcel = () => {
    const data = products.map(p => ({ Ürün: p.name, Kod: p.sku, Depo: p.wh, Kategori: p.category, Stok: p.stock, Alış: p.cost, Satış: p.price, Kritik: p.min, Satılan: p.sold, 'Toplam Satış': p.rev }))
    const ws = XLSX.utils.json_to_sheet(data)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Stok')
    XLSX.writeFile(wb, 'stok-' + new Date().toISOString().slice(0,10) + '.xlsx')
    note('Excel indirildi')
  }

  const downloadBackup = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(products, null, 2)], { type: 'application/json' }))
    a.download = 'stok-yedek-' + new Date().toISOString().slice(0,10) + '.json'
    a.click()
    note('Yedek indirildi')
  }

  const uploadBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result as string)
        if (Array.isArray(data)) { setProducts(data); note(data.length + ' ürün yüklendi') }
      } catch { note('Geçersiz yedek') }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <div className="max-w-[1200px] mx-auto p-4">
      <header className="flex justify-between items-center flex-wrap gap-2 mb-4">
        <div><h1 className="text-xl font-bold">Stok Takip Paneli</h1><small className="text-gray-500">Vektör Yazılım & Tasarım</small></div>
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
      <div className="flex flex-wrap gap-2 mb-4">
        <button onClick={() => fileRef.current?.click()} className="bg-blue-600 text-white px-4 py-2 rounded">Excel / CSV İçe Aktar</button>
        <button onClick={exportExcel} className="bg-green-600 text-white px-4 py-2 rounded">Excel Dışa Aktar</button>
        <button onClick={downloadBackup} className="border px-4 py-2 rounded">Yedek İndir</button>
        <button onClick={() => backupRef.current?.click()} className="border px-4 py-2 rounded">Yedek Yükle</button>
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={importExcel} />
        <input ref={backupRef} type="file" accept=".json" className="hidden" onChange={uploadBackup} />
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
            setForm({ name: '', sku: '', wh: 'Ana depo', category: '', stock: 0, cost: 0, price: 0, min: 5 })
            note('Eklendi')
          }}>Ekle</button>
        </div>
      </div>
      <div className="bg-white border rounded-xl p-3">
        <div className="flex gap-2 mb-2 flex-wrap">
          <input placeholder="Ara..." value={search} onChange={e => setSearch(e.target.value)} className="border p-2 rounded flex-1 min-w-[140px]" />
          <select value={warehouseFilter} onChange={e => setWarehouseFilter(e.target.value)} className="border p-2 rounded"><option value="">Tüm depolar</option>{warehouses.map(w => <option key={w}>{w}</option>)}</select>
          <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className="border p-2 rounded"><option value="">Tüm kategoriler</option>{categories.map(c => <option key={c}>{c}</option>)}</select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b">{['Ürün','Kod','Depo','Kategori','Stok','Alış','Satış','İşlem'].map(h => <th key={h} className="text-left p-2">{h}</th>)}</tr></thead>
            <tbody>
              {filtered.map(p => (
                <tr key={p.id} className="border-b">
                  <td className="p-2">{p.name}</td>
                  <td className="p-2">{p.sku}</td>
                  <td className="p-2">{p.wh}</td>
                  <td className="p-2">{p.category || '-'}</td>
                  <td className="p-2 text-right">
                    <button className="px-2" onClick={() => setProducts(prev => prev.map(x => x.id === p.id && x.stock > 0 ? {...x, stock: x.stock - 1} : x))}>−</button>
                    <span className={p.stock <= p.min ? 'text-orange-600 font-bold' : ''}>{p.stock}</span>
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
    </div>
  )
}

function Card({ label, value }: { label: string; value: string | number }) {
  return (<div className="bg-white border rounded-xl p-3"><div className="text-xs text-gray-500">{label}</div><div className="text-lg font-bold">{value}</div></div>)
}
