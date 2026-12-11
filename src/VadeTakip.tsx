import { useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'

type DueRow = {
  id: string
  name: string
  sku: string | null
  qty: number
  unit_cost: number
  description: string | null
  term_days: number | null
  due_date: string | null
  note: { supplier?: string | null; note_no?: string | null; note_date?: string | null } | null
}

const money = (n: number) => (Number(n) || 0).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })
const date = (s?: string | null) => s ? new Date(s + 'T00:00:00').toLocaleDateString('tr-TR') : '—'

export default function VadeTakip({ refreshKey = 0 }: { refreshKey?: number }) {
  const [rows, setRows] = useState<DueRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      const { data, error } = await supabase
        .from('delivery_note_items')
        .select('id,name,sku,qty,unit_cost,description,term_days,due_date,delivery_notes(supplier,note_no,note_date)')
        .not('term_days', 'is', null)
        .order('due_date', { ascending: true })
      if (!active) return
      if (error) {
        setError(error.message)
        setRows([])
      } else {
        setError('')
        setRows((data || []).map((r: any) => ({ ...r, note: Array.isArray(r.delivery_notes) ? r.delivery_notes[0] : r.delivery_notes })))
      }
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [refreshKey])

  const summary = useMemo(() => ({
    d60: rows.filter(r => r.term_days === 60).reduce((s, r) => s + Number(r.qty || 0), 0),
    d120: rows.filter(r => r.term_days === 120).reduce((s, r) => s + Number(r.qty || 0), 0),
    other: rows.filter(r => r.term_days !== 60 && r.term_days !== 120).reduce((s, r) => s + Number(r.qty || 0), 0)
  }), [rows])

  return (
    <section className="mt-6 rounded-lg border border-slate-700 bg-[#111319] p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="text-sm font-semibold text-slate-100">Vadeli ürün girişleri</h2><p className="text-xs text-slate-500">Fatura açıklamasından okunan vade kayıtları</p></div>
        <span className="text-xs text-slate-500">{rows.length} kayıt</span>
      </div>
      <div className="mb-3 grid grid-cols-3 gap-2">
        <div className="rounded-md border border-slate-700 p-3"><div className="text-xs text-slate-500">60 gün vadeli</div><div className="mt-1 text-lg font-semibold">{summary.d60} adet</div></div>
        <div className="rounded-md border border-slate-700 p-3"><div className="text-xs text-slate-500">120 gün vadeli</div><div className="mt-1 text-lg font-semibold">{summary.d120} adet</div></div>
        <div className="rounded-md border border-slate-700 p-3"><div className="text-xs text-slate-500">Diğer vadeler</div><div className="mt-1 text-lg font-semibold">{summary.other} adet</div></div>
      </div>
      {loading ? <p className="py-4 text-sm text-slate-500">Vade kayıtları yükleniyor…</p>
        : error ? <p className="py-4 text-sm text-rose-300">Vade kayıtları yüklenemedi: {error}</p>
        : rows.length === 0 ? <p className="py-4 text-sm text-slate-500">Henüz vadeli ürün girişi bulunmuyor. PDF veya elle ürün girişinde vade belirtildiğinde burada görünecek.</p>
        : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
          <thead className="text-xs text-slate-500"><tr><th className="px-2 py-2">Ürün / Kod</th><th className="px-2 py-2">Vade</th><th className="px-2 py-2">Adet</th><th className="px-2 py-2">Birim fiyat</th><th className="px-2 py-2">Vade tarihi</th><th className="px-2 py-2">Detay</th></tr></thead>
          <tbody>{rows.map(r => <tr key={r.id} className="border-t border-slate-800">
            <td className="px-2 py-2"><div>{r.name}</div><div className="text-xs text-slate-500">{r.sku || 'Kod yok'}</div></td>
            <td className="px-2 py-2">{r.term_days} gün</td><td className="px-2 py-2">{r.qty}</td><td className="px-2 py-2">{money(r.unit_cost)}</td><td className="px-2 py-2">{date(r.due_date)}</td>
            <td className="px-2 py-2"><details><summary className="cursor-pointer text-indigo-300">Detay</summary><div className="mt-2 min-w-[230px] rounded-md border border-slate-700 p-2 text-xs leading-6 text-slate-300"><div>Fatura: {r.note?.note_no || '—'}</div><div>Tedarikçi: {r.note?.supplier || '—'}</div><div>Fatura tarihi: {date(r.note?.note_date)}</div><div>Vade: {r.term_days} gün</div><div>Son ödeme: {date(r.due_date)}</div><div>Toplam: {money(Number(r.unit_cost) * Number(r.qty))}</div><div>Açıklama: {r.description || '—'}</div></div></details></td>
          </tr>)}</tbody>
        </table></div>}
    </section>
  )
}
