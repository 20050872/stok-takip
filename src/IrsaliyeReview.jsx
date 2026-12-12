// @ts-nocheck
import { findExistingProduct } from './lib/productMatch'
const inp = 'w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100'
const btn = 'rounded-md border border-gray-300 px-2.5 py-1.5 text-sm hover:bg-gray-100 dark:border-gray-600 dark:hover:bg-gray-700'
const btnP = 'rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700'

export default function IrsaliyeReview({ irs, setIrs, rows, onApply }) {
  const setMeta = (k, v) => setIrs({ ...irs, meta: { ...irs.meta, [k]: v } })
  const setItem = (i, k, v) => setIrs({ ...irs, items: irs.items.map((x, j) => {
    if (j !== i) return x
    const next = { ...x, [k]: v }
    if (k === 'sku' || k === 'name') delete next.product_id
    return next
  }) })
  return (
    <div className="mb-4 rounded-lg border border-indigo-300 p-3">
      <h3 className="mb-1 font-medium">İrsaliye kontrolü</h3>
      <p className="mb-2 text-sm text-gray-500">Okunan bilgileri kontrol edin, yanlış olanı düzeltin, sonra stoğa işleyin.</p>
      <div className="mb-3 grid gap-2 md:grid-cols-3">
        <label className="text-xs text-gray-500">Tedarikçi<input className={inp} value={irs.meta.supplier || ''} onChange={(e) => setMeta('supplier', e.target.value)} /></label>
        <label className="text-xs text-gray-500">İrsaliye no<input className={inp} value={irs.meta.noteNo || ''} onChange={(e) => setMeta('noteNo', e.target.value)} /></label>
        <label className="text-xs text-gray-500">Tarih<input className={inp} type="date" value={irs.meta.date || ''} onChange={(e) => setMeta('date', e.target.value)} /></label>
      </div>
      {irs.items.length === 0 && <p className="mb-2 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-800">Ürün tablosu otomatik okunamadı. Aşağıdan satırları elle ekleyebilir veya XML dosyasını kullanabilirsiniz.</p>}
      <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm">
        <thead><tr className="text-left text-xs text-gray-500"><th>Ürün</th><th>Kod</th><th>Açıklama / Vade</th><th>Vade günü</th><th>Adet</th><th>Birim alış</th><th>Satış fiyatı</th><th>Birim kâr</th><th>Durum</th><th></th></tr></thead>
        <tbody>{irs.items.map((it, i) => {
          const m = findExistingProduct(it, rows)
          return (<tr key={i}>
            <td><input className={inp} value={it.name} onChange={(e) => setItem(i, 'name', e.target.value)} />{it.catalog_matched && <div className="mt-1 text-[10px] text-emerald-600">Arçelik resmi kataloğundan tanındı</div>}</td>
            <td><input className={inp} value={it.sku || ''} onChange={(e) => setItem(i, 'sku', e.target.value)} /></td>
            <td><input className={inp} value={it.description || ''} onChange={(e) => setItem(i, 'description', e.target.value)} placeholder="Fatura açıklaması" /></td>
            <td><select className={inp} value={it.term_days || ''} onChange={(e) => setItem(i, 'term_days', e.target.value ? Number(e.target.value) : null)}><option value="">Yok</option><option value="60">60 gün</option><option value="120">120 gün</option></select></td>
            <td><input className={inp + ' w-20'} type="number" min="0" value={it.qty} onChange={(e) => setItem(i, 'qty', Math.max(0, parseInt(e.target.value) || 0))} /></td>
            <td><input className={inp + ' w-24'} type="number" min="0" step="0.01" value={it.cost} onChange={(e) => setItem(i, 'cost', parseFloat(e.target.value) || 0)} /></td>
            <td><input className={inp + ' w-24'} type="number" min="0" step="0.01" value={it.price ?? m?.price ?? 0} onChange={(e) => setItem(i, 'price', parseFloat(e.target.value) || 0)} /></td>
            <td className="px-2 font-medium text-emerald-600">{(Number(it.price ?? m?.price ?? 0) - Number(it.cost || 0)).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}</td>
            <td className="px-2">{it.matched_existing || m ? <span className="text-emerald-600">Mevcut ürün: {m?.stock ?? '—'} → {Number(m?.stock || 0) + Number(it.qty || 0)}</span> : 'Yeni ürün olarak eklenecek'}</td>
            <td><button className={btn} onClick={() => setIrs({ ...irs, items: irs.items.filter((_, j) => j !== i) })}>Çıkar</button></td>
          </tr>)
        })}</tbody></table></div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={btnP} onClick={onApply}>Stoğa işle</button>
        <button className={btn} onClick={() => setIrs({ ...irs, items: [...irs.items, { name: '', sku: '', description: '', term_days: null, qty: 1, cost: 0, line_total: 0 }] })}>+ Satır ekle</button>
        <button className={btn} onClick={() => setIrs(null)}>İptal</button>
      </div>
      {irs.raw && <details className="mt-3 text-xs text-gray-500"><summary className="cursor-pointer">PDF'ten okunan ham metin</summary><pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap">{irs.raw}</pre></details>}
    </div>
  )
}
