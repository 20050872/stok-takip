import { useEffect, useState, useRef } from 'react'
import * as XLSX from 'xlsx'
// @ts-ignore - JavaScript modülü mevcut
import IrsaliyeReview from './IrsaliyeReview.jsx'
// @ts-ignore - JavaScript modülü mevcut
import { readPdfIrsaliye } from './lib/pdfIrsaliye.js'

type Product = { id: string; name: string; sku: string; wh: string; category: string; stock: number; cost: number; price: number; min: number; sold: number; rev: number }
type Settings = { company: string; defaultWarehouse: string; warehouses: string[] }
const KEY = 'vyt-stok'
const SETTINGS_KEY = 'vyt-settings'

export default function App() {
  const [products, setProducts] = useState<Product[]>([])
  const [settings, setSettings] = useState<Settings>({ company: 'Vektor Yazilim', defaultWarehouse: 'Ana depo', warehouses: ['Ana depo'] })
  const [search, setSearch] = useState('')
  const [warehouseFilter, setWarehouseFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [message, setMessage] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const [form, setForm] = useState({ name: '', sku: '', category: '', stock: 0, cost: 0, price: 0, min: 5 })
  const [newWh, setNewWh] = useState('')
  const [irs, setIrs] = useState<any>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const backupRef = useRef<HTMLInputElement>(null)

  useEffect(() => { try { const s = localStorage.getItem(KEY); if (s) setProducts(JSON.parse(s)); const st = localStorage.getItem(SETTINGS_KEY); if (st) setSettings(JSON.parse(st)) } catch {} }, [])
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(products)) }, [products])
  useEffect(() => { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)) }, [settings])

  const note = (t: string) => { setMessage(t); setTimeout(() => setMessage(''), 2500) }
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
      note('PDF irsaliye okunuyor...')
      try {
        const result = await readPdfIrsaliye(file)
        if (!result.items?.length) {
          note('PDF okundu ancak ürün satırı bulunamadı. Taranmış PDF ise OCR gerekir.')
          setIrs({ ...result, fileName: file.name })
          return
        }
        setIrs({ ...result, fileName: file.name })
        note(`${result.items.length} ürün satırı kontrol için hazır`)
      } catch (error) {
        console.error('PDF irsaliye okuma hatası:', error)
        note(error instanceof Error ? error.message : 'PDF okunamadı')
      }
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

  const applyIrsaliye = () => {
    if (!irs?.items?.length) return note('Stoğa aktarılacak ürün satırı yok')
    const validItems = irs.items.filter((it: any) => it.name?.trim() && Number(it.qty) > 0)
    if (!validItems.length) return note('Ürün adı ve sıfırdan büyük adet girilmelidir')
    setProducts(prev => {
      const next = [...prev]
      for (const item of validItems) {
        const sku = String(item.sku || '').trim().toLocaleLowerCase('tr-TR')
        const name = String(item.name || '').trim().toLocaleLowerCase('tr-TR')
        const index = next.findIndex(p =>
          (sku && p.sku && p.sku.trim().toLocaleLowerCase('tr-TR') === sku) ||
          (!sku && name && p.name.trim().toLocaleLowerCase('tr-TR') === name)
        )
        if (index >= 0) {
          const current = next[index]
          next[index] = {
            ...current,
            stock: Number(current.stock || 0) + Number(item.qty),
            cost: Number(item.cost) > 0 ? Number(item.cost) : current.cost
          }
        } else {
          next.push({
            id: `${Date.now()}-${next.length}-${Math.random().toString(36).slice(2, 7)}`,
            name: String(item.name).trim(),
            sku: String(item.sku || '').trim(),
            wh: settings.defaultWarehouse || 'Ana depo',
            category: '',
            stock: Number(item.qty),
            cost: Number(item.cost) || 0,
            price: 0,
            min: 5,
            sold: 0,
            rev: 0
          })
        }
      }
      return next
    })
    setIrs(null)
    note(`${validItems.length} irsaliye satırı stoğa işlendi`)
  }

  const addWarehouse = () => {
    if (!newWh.trim()) return
    setSettings(s => ({ ...s, warehouses: [...s.warehouses, newWh.trim()] }))
    setNewWh('')
  }

  return (
    <div className="max-w-[1200px] mx-auto p-4">
      <header className="flex justify-between items-center mb-4">
        <div><h1 className="text-xl font-bold">Stok Takip</h1><small>{settings.company}</small></div>
        <div className="flex gap-2 items-center"><span className="text-green-600 text-sm">{message}</span><button onClick={() => setShowSettings(!showSettings)} className="border px-3 py-1 rounded text-sm">Ayarlar</button></div>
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
      {irs && <IrsaliyeReview irs={irs} setIrs={setIrs} rows={products} onApply={applyIrsaliye} />}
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
