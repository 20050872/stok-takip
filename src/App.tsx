import { useEffect, useState, useRef } from 'react'
import * as XLSX from 'xlsx'

type Product = { id: string; name: string; sku: string; wh: string; category: string; stock: number; cost: number; price: number; min: number; sold: number; rev: number }
type Settings = { company: string; defaultWarehouse: string; warehouses: string[] }

const KEY = 'vyt-stok'
const SETTINGS_KEY = 'vyt-settings'

export default function App() {
  const [products, setProducts] = useState<Product[]>([])
  const [settings, setSettings] = useState<Settings>({ company: 'Vektör Yazılım & Tasarım', defaultWarehouse: 'Ana depo', warehouses: ['Ana depo'] })
  const [search, setSearch] = useState('')
  const [warehouseFilter, setWarehouseFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [message, setMessage] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const [form, setForm] = useState({ name: '', sku: '', category: '', stock: 0, cost: 0, price: 0, min: 5 })
  const [newWh, setNewWh] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const backupRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    try {
      const s = localStorage.getItem(KEY); if (s) setProducts(JSON.parse(s))
      const st = localStorage.getItem(SETTINGS_KEY); if (st) setSettings(JSON.parse(st))
    } catch {}
  }, [])
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(products)) }, [products])
  useEffect(() => { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)) }, [settings])

  const note = (t: string) => { setMessage(t); setTimeout(() => setMessage(''), 2500) }
  const categories = Array.from(new Set(products.map(p => p.category).filter(Boolean)))
  const filtered = products.filter(p => (!warehouseFilter || p.wh === warehouseFilter) && (!categoryFilter || p.category === categoryFilter) && (!search || (p.name + ' ' + p.sku).toLowerCase().includes(search.toLowerCase())))
  const summary = products.reduce((acc, p) => { acc.stock += p.stock; acc.value += p.stock * p.cost; acc.sold += p.sold; acc.rev += p.rev; acc.profit += p.rev - p.sold * p.cost; if (p.stock <= p.min) acc.critical++; return acc }, { stock: 0, value: 0, sold: 0, rev: 0, profit: 0, critical: 0 })
  const money = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2 }) + ' ₺'

  const addProduct = () => {
    if (!form.name.trim()) return note('Ürün adı gerekli')
    const wh = settings.defaultWarehouse || 'Ana depo'
    setProducts(prev => [...prev, { id: Date.now().toString(), ...form, wh, sold: 0, rev: 0 }])
    setForm({ name: '', sku: '', category: '', stock: 0, cost: 0, price: 0, min: 5 })
    note('Urun ' + wh + ' deposuna eklendi')
  }

  const importExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    const reader = new FileReader()
    reader.onload = (evt) => {
      const data = new Uint8Array(evt.target?.result as ArrayBuffer)
      const wb = XLSX.read(data, { type: 'array' })
      const rows = XLSX.utils.sheet_to_json<any>(wb.Sheets[wb.SheetNames[0]])
      const newProducts = rows.map((r: any, i: number) => ({
        id: Date.now().toString() + i,
        name: r['Urun'] || r['name'] || r['Ad'] || '',
        sku: r['Kod'] || r['SKU'] || '',
        wh: r['Depo'] || settings.defaultWarehouse,
        category: r['Kategori'] || '',
        stock: Number(r['Stok'] || 0),
        cost: Number(r['Alis'] || 0),
        price: Number(r['Satis'] || 0),
        min: Number(r['Kritik'] || 5),
        sold: 0, rev: 0
      })).filter((p: any) => p.name)
      setProducts(prev => [...prev, ...newProducts])
      note(newProducts.length + ' urun ice aktarildi')
    }
    reader.readAsArrayBuffer(file)
    e.target.value = ''
  }

  const exportExcel = () => {
    const data = products.map(p => ({ Urun: p.name, Kod: p.sku, Depo: p.wh, Kategori: p.category, Stok: p.stock, Alis: p.cost, Satis: p.price, Kritik: p.min }))
    const ws = XLSX.utils.json_to_sheet(data)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Stok')
    XLSX.writeFile(wb, 'stok-' + new Date().toISOString().slice(0,10) + '.xlsx')
    note('Excel indirildi')
  }

  const uploadBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    const reader = new FileReader()
    reader.onload = (evt) => {
      try {
        if (file.name.endsWith('.json')) {
          const data = JSON.parse(reader.result as string)
          if (Array.isArray(data)) { setProducts(data); note(data.length + ' urun yuklendi') }
        } else {
          const data = new Uint8Array(evt.target?.result as ArrayBuffer)
          const wb = XLSX.read(data, { type: 'array' })
          const rows = XLSX.utils.sheet_to_json<any>(wb.Sheets[wb.SheetNames[0]])
          const newProducts = rows.map((r: any, i: number) => ({
            id: Date.now().toString() + i,
            name: r['Urun'] || '',
            sku: r['Kod'] || '',
            wh: r['Depo'] || settings.defaultWarehouse,
            category: r['Kategori'] || '',
            stock: Number(r['Stok'] || 0),
            cost: Number(r['Alis'] || 0),
            price: Number(r['Satis'] || 0),
            min: Number(r['Kritik'] || 5),
            sold: 0, rev: 0
          })).filter((p: any) => p.name)
          setProducts(newProducts)
          note(newProducts.length + ' urun yedekten yuklendi')
        }
      } catch { note('Gecersiz dosya') }
    }
    if (file.name.endsWith('.json')) reader.readAsText(file)
    else reader.readAsArrayBuffer(file)
    e.target.value = ''
  }

  const addWarehouse = () => {
    if (!newWh.trim()) return
    if (settings.warehouses.includes(newWh.trim())) return note('Depo zaten var')
    setSettings(s => ({ ...s, warehouses: [...s.warehouses, newWh.trim()] }))
    setNewWh('')
    note('Depo eklendi')
  }

  return (
    <div className="max-w-[1200px] mx-auto p-4">
      <header className="flex justify-between items-center flex-wrap gap-2 mb-4">
        <div><h1 className="text-xl font-bold">Stok Takip Paneli</h1><small className="text-gray-500">{settings.company}</small></div>
        <div className="flex items-center gap-3">
          <span className="text-green-600 text-sm">{message}</span>
          <button onClick={() => setShowSettings(!showSettings)} className="border px-3 py-1 rounded text-sm">{showSettings ? 'Kapat' : 'Ayarlar'}</button>
        </div>
      </header>

      {showSettings && (
        <div className="bg-white border rounded-xl p-4 mb-4">
          <h2 className="font-bold mb-3">Ayarlar</h2>
          <div className="grid md:grid-cols-2 gap-4">
            <div><label className="text-sm text-gray-600 block mb-1">Firma / Kullanici Adi</label><input value={settings.company} onChange={e => setSettings({...settings, company: e.target.value})} className="border p-2 rounded w-full" /></div>
            <div><label className="text-sm text-gray-600 block mb-1">Varsayilan Depo</label><select value={settings.defaultWarehouse} onChange={e => setSettings({...settings, defaultWarehouse: e.target.value})} className="border p-2 rounded w-full">{settings.warehouses.map(w => <option key={w}>{w}</option>)}</select></div>
          </div>
          <div className="mt-4">
            <label className="text-sm text-gray-600 block mb-1">Depo Ekle</label>
            <div className="flex gap-2"><input value={newWh} onChange={e => setNewWh(e.target.value)} placeholder="Yeni depo adi" className="border p-2 rounded flex-1" /><button onClick={addWarehouse} className="bg-indigo-600 text-white px-4 rounded">Ekle</button></div>
            <div className="text-sm text-gray-500 mt-2">Mevcut depolar: {settings.warehouses.join(', ')}</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2 mb-4">
        <Card label="Urun cesidi" value={products.length} />
        <Card label="Toplam stok" value={summary.stock} />
        <Card label="Stok degeri" value={money(summary.value)} />
        <Card label="Satilan" value={summary.sold} />
        <Card label="Toplam satis" value={money(summary.rev)} />
        <Card label="Kar" value={money(summary.profit)} />
        <Card label="Kritik" value={summary.critical} />
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <button onClick={() => fileRef.current?.click()} className="bg-blue-600 text-white px-4 py-2 rounded">Excel Ice Aktar</button>
        <button onClick={exportExcel} className="bg-green-600 text-white px-4 py-2 rounded">Excel Disa Aktar</button>
        <button onClick={exportExcel} className="border px-4 py-2 rounded">Yedek Indir (Excel)</button>
        <button onClick={() => backupRef.current?.click()} className="border px-4 py-2 rounded">Yedek Yukle</button>
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={importExcel} />
        <input ref={backupRef} type="file" accept=".xlsx,.xls,.csv,.json" className="hidden" onChange={uploadBackup} />
      </div>

      <div className="bg-white border rounded-xl p-4 mb-4">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <Field label="Urun Adi"><input value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="border p-2 rounded w-full" /></Field>
          <Field label="Stok Kodu (SKU)"><input value={form.sku} onChange={e => setForm({...form, sku: e.target.value})} className="border p-2 rounded w-full" /></Field>
          <Field label="Kategori"><input value={form.category} onChange={e => setForm({...form, category: e.target.value})} className="border p-2 rounded w-full" /></Field>
          <Field label="Stok Adedi"><input type="number" value={form.stock} onChange={e => setForm({...form, stock: +e.target.value})} className="border p-2 rounded w-full" /></Field>
          <Field label="Alis Fiyati"><input type="number" step="0.01" value={form.cost} onChange={e => setForm({...form, cost: +e.target.value})} className="border p-2 rounded w-full" /></Field>
          <Field label="Satis Fiyati"><input type="number" step="0.01" value={form.price} onChange={e => setForm({...form, price: +e.target.value})} className="border p-2 rounded w-full" /></Field>
        </div>
        <div className="mt-3 text-sm text-gray-500">Urun <b>{settings.defaultWarehouse}</b> deposuna eklenecek.</div>
        <button onClick={addProduct} className="mt-3 bg-indigo-600 text-white px-6 py-2 rounded">Urun Ekle</button>
      </div>

      <div className="bg-white border rounded-xl p-3">
        <div className="flex gap-2 mb-2 flex-wrap">
          <input placeholder="Ara..." value={search} onChange={e => setSearch(e.target.value)} className="border p-2 rounded flex-1 min-w-[140px]" />
          <select value={warehouseFilter} onChange={e => setWarehouseFilter(e.target.value)} className="border p-2 rounded"><option value="">Tum depolar</option>{settings.warehouses.map(w => <option key={w}>{w}</option>)}</select>
          <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className="border p-2 rounded"><option value="">Tum kategoriler</option>{categories.map(c => <option key={c}>{c}</option>)}</select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b">{['Urun','Kod','Depo','Kategori','Stok','Alis','Satis','Islem'].map(h => <th key={h} className="text-left p-2">{h}</th>)}</tr></thead>
            <tbody>
              {filtered.map(p => (
                <tr key={p.id} className="border-b">
                  <td className="p-2">{p.name}</td>
                  <td className="p-2">{p.sku}</td>
                  <td className="p-2">{p.wh}</td>
                  <td className="p-2">{p.category || '-'}</td>
                  <td className="p-2 text-right">
                    <button className="px-2" onClick={() => setProducts(prev => prev.map(x => x.id === p.id && x.stock > 0 ? {...x, stock: x.stock - 1} : x))}>-</button>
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
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (<div><label className="text-xs text-gray-600 block mb-1">{label}</label>{children}</div>)
}
