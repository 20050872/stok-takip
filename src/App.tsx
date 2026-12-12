import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
// @ts-ignore - JavaScript modülü
import IrsaliyeReview from './IrsaliyeReview.jsx'
// @ts-ignore - JavaScript modülü
import { readPdfIrsaliye, readXmlIrsaliye } from './lib/pdfIrsaliye.js'
import Auth from './Auth'
import VadeTakip from './VadeTakip'
import { supabase } from './lib/supabase'
import { findExistingProduct } from './lib/productMatch'
import type { Session } from '@supabase/supabase-js'
import { Home, Package, ArrowLeftRight, FileText, CalendarDays, BarChart3, Settings as SettingsIcon, Bell, ChevronRight, Boxes, TrendingUp, Plus, Upload, Clock, AlertTriangle, Database } from 'lucide-react'

type Product = { id: string; name: string; sku: string; wh: string; category: string; stock: number; cost: number; price: number; min: number; sold: number; rev: number }
type Settings = { company: string; defaultWarehouse: string; warehouses: string[] }
type Movement = { id: string; name: string; type: string; qty: number; date: string }
const KEY = 'vyt-stok'
const SETTINGS_KEY = 'vyt-settings'
const MOVEMENTS_KEY = 'vyt-stock-movements'
const inputClass = 'min-w-0 w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-indigo-500'
const buttonClass = 'rounded-md border border-slate-700 px-3 py-2 text-sm text-slate-200 transition hover:bg-slate-800'

function StockApp() {
  const [dataLoaded, setDataLoaded] = useState(false)
  const [activeSection, setActiveSection] = useState('dashboard')
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [settings, setSettings] = useState<Settings>({ company: 'arçelik', defaultWarehouse: 'Ana depo', warehouses: ['Ana depo'] })
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [criticalOnly, setCriticalOnly] = useState(false)
  const [message, setMessage] = useState('')
  const [form, setForm] = useState({ name: '', sku: '', category: '', wh: 'Ana depo', stock: 0, cost: 0, price: 0, min: 5, description: '', termDays: '' })
  const [vadeRefresh, setVadeRefresh] = useState(0)
  const [catalogCount, setCatalogCount] = useState(0)
  const [catalogSyncing, setCatalogSyncing] = useState(false)
  const [irs, setIrs] = useState<any>(null)
  const [movements, setMovements] = useState<Movement[]>([])
  const fileRef = useRef<HTMLInputElement>(null)
  const navItems = [
    { id: 'dashboard', label: 'Genel Bakış', Icon: Home },
    { id: 'products', label: 'STOKTAKİ ÜRÜNLER', Icon: Package },
    { id: 'manual', label: 'Manuel Ürün Ekle', Icon: Plus },
    { id: 'invoice', label: 'PDF / XML İrsaliye', Icon: FileText },
    { id: 'movements', label: 'Stok Hareketleri', Icon: ArrowLeftRight },
    { id: 'due', label: 'Vade Takibi', Icon: CalendarDays },
    { id: 'analytics', label: 'Raporlar', Icon: BarChart3 }
  ]

  useEffect(() => {
    let cancelled = false
    async function loadCloudData() {
      try {
        const { data: productRows, error: productError } = await supabase
          .from('products')
          .select('id,name,sku,wh,category,stock,cost,price,min')
          .eq('is_active', true)
          .order('created_at', { ascending: true })
        if (productError) throw productError
        if (cancelled) return
        setProducts((productRows || []).map((p: any) => ({
          id: p.id, name: p.name, sku: p.sku || '', wh: p.wh || 'Ana depo',
          category: p.category || '', stock: Number(p.stock) || 0, cost: Number(p.cost) || 0,
          price: Number(p.price) || 0, min: Number(p.min) || 0, sold: 0, rev: 0
        })))

        const { data: movementRows, error: movementError } = await supabase
          .from('stock_movements')
          .select('id,type,qty,note,created_at,products(name)')
          .order('created_at', { ascending: false })
          .limit(30)
        if (movementError) throw movementError
        if (cancelled) return
        const movementLabels: Record<string, string> = {
          acilis: 'Açılış', satis: 'Satış', giris: 'Stok girişi',
          irsaliye: 'İrsaliye girişi', duzeltme: 'Stok düzeltme'
        }
        setMovements((movementRows || []).map((m: any) => ({
          id: m.id,
          name: m.products?.name || m.note || 'Ürün',
          type: movementLabels[m.type] || m.type,
          qty: Number(m.qty) || 0,
          date: new Date(m.created_at).toLocaleString('tr-TR')
        })))

        const { count: catalogTotal } = await supabase.from('product_catalog').select('id', { count: 'exact', head: true })
        if (!cancelled) setCatalogCount(catalogTotal || 0)

        const { data: membership, error: membershipError } = await supabase
          .from('memberships').select('org_id').limit(1).maybeSingle()
        if (membershipError) throw membershipError
        if (membership?.org_id) {
          const { data: organization, error: organizationError } = await supabase
            .from('organizations').select('name').eq('id', membership.org_id).maybeSingle()
          if (organizationError) throw organizationError
          if (organization?.name) setSettings(prev => ({
            ...prev, company: organization.name,
            warehouses: Array.from(new Set(['Ana depo', ...(productRows || []).map((p: any) => p.wh).filter(Boolean)]))
          }))
        }
      } catch (error) {
        console.error('Supabase stok verileri yüklenemedi:', error)
        if (!cancelled) setMessage('Bulut verileri yüklenemedi. Konsolu kontrol edin.')
      } finally {
        if (!cancelled) setDataLoaded(true)
      }
    }
    loadCloudData()
    return () => { cancelled = true }
  }, [])
  useEffect(() => { if (dataLoaded) localStorage.setItem(KEY, JSON.stringify(products)) }, [products, dataLoaded])
  useEffect(() => { if (dataLoaded) localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)) }, [settings, dataLoaded])
  useEffect(() => { if (dataLoaded) localStorage.setItem(MOVEMENTS_KEY, JSON.stringify(movements)) }, [movements, dataLoaded])

  const note = (value: string) => { setMessage(value); window.setTimeout(() => setMessage(''), 7000) }
  const lookupCatalogCode = async (value: string) => {
    const code = value.trim().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').toLocaleUpperCase('tr-TR')
    if (!code) return
    const { data, error } = await supabase.from('product_catalog')
      .select('product_code,product_name,category,product_url,sale_price,list_price')
      .ilike('product_code', code).limit(1).maybeSingle()
    if (error) { console.warn('Ürün kataloğu aranamadı:', error.message); return }
    if (data) {
      setForm(prev => ({ ...prev, sku: data.product_code, name: data.product_name, category: data.category || prev.category, price: Number(data.sale_price || data.list_price || prev.price) }))
      note('Arçelik kataloğundan tanındı: ' + data.product_name)
    }
  }
  const syncArcelikCatalog = async () => {
    if (catalogSyncing) return
    setCatalogSyncing(true)
    note('Arçelik site haritası ve ürün kataloğu taranıyor…')
    try {
      const { data: discovery, error: discoveryError } = await supabase.functions.invoke('sync-arcelik-catalog-v2', { body: { action: 'discover' } })
      if (discoveryError) throw discoveryError
      const categories = discovery?.categories || []
      if (!categories.length) throw new Error('Arçelik kategori listesi alınamadı.')
      const categoryRows = categories.map((item: any) => ({ ...item, last_scanned_at: new Date().toISOString() }))
      const { error: categoryError } = await supabase.from('product_catalog_categories')
        .upsert(categoryRows, { onConflict: 'category_slug' })
      if (categoryError) throw categoryError

      let offset = 0
      let processed = 0
      let priced = 0
      let scanned = 0
      do {
        const { data, error } = await supabase.functions.invoke('sync-arcelik-catalog-v2', {
          body: { action: 'scan', categories, offset, batch_size: 3 }
        })
        if (error) throw error
        const records = (data?.products || []).map((p: any) => ({ ...p, last_verified_at: new Date().toISOString() }))
        if (records.length) {
          const { error: saveError } = await supabase.from('product_catalog')
            .upsert(records, { onConflict: 'brand,product_code' })
          if (saveError) throw saveError
          processed += records.length
          priced += records.filter((p: any) => Number(p.sale_price || p.list_price) > 0).length
        }
        scanned += Number(data?.scanned_categories || 0)
        offset = data?.next_offset == null ? -1 : Number(data.next_offset)
        note('Arçelik kataloğu taranıyor… ' + scanned + '/' + categories.length + ' kategori, ' + processed + ' doğrulanmış ürün')
      } while (offset >= 0)

      const { count, error: countError } = await supabase.from('product_catalog')
        .select('id', { count: 'exact', head: true })
      if (countError) throw countError
      setCatalogCount(count || 0)
      localStorage.setItem('vyt-arcelik-catalog-sync-v2-at', String(Date.now()))
      note('Katalog güncellendi: ' + categories.length + ' kategori tarandı; ' + processed + ' ürün işlendi, ' + priced + ' üründe fiyat bulundu. Toplam katalog: ' + (count || 0))
    } catch (error: any) {
      console.error('Arçelik kataloğu güncellenemedi:', error)
      note('Katalog güncellenemedi: ' + (error?.message || 'Bilinmeyen hata'))
    } finally { setCatalogSyncing(false) }
  }
  useEffect(() => {
    if (!dataLoaded) return
    const lastSync = Number(localStorage.getItem('vyt-arcelik-catalog-sync-v2-at') || 0)
    const week = 7 * 24 * 60 * 60 * 1000
    if (!lastSync || Date.now() - lastSync > week) void syncArcelikCatalog()
  }, [dataLoaded])

  const refreshInventory = async () => {
    const { data: productRows, error: productError } = await supabase.from('products')
      .select('id,name,sku,wh,category,stock,cost,price,min').eq('is_active', true).order('created_at', { ascending: true })
    if (productError) throw productError
    setProducts((productRows || []).map((p: any) => ({
      id: p.id, name: p.name, sku: p.sku || '', wh: p.wh || 'Ana depo', category: p.category || '',
      stock: Number(p.stock) || 0, cost: Number(p.cost) || 0, price: Number(p.price) || 0,
      min: Number(p.min) || 0, sold: 0, rev: 0
    })))
    const { data: movementRows, error: movementError } = await supabase.from('stock_movements')
      .select('id,type,qty,note,created_at,products(name)').order('created_at', { ascending: false }).limit(30)
    if (movementError) throw movementError
    const labels: Record<string, string> = { acilis: 'Açılış', satis: 'Satış', giris: 'Stok girişi', irsaliye: 'İrsaliye girişi', duzeltme: 'Stok düzeltme' }
    setMovements((movementRows || []).map((m: any) => ({
      id: m.id, name: m.products?.name || m.note || 'Ürün', type: labels[m.type] || m.type,
      qty: Number(m.qty) || 0, date: new Date(m.created_at).toLocaleString('tr-TR')
    })))
  }
  const categories = useMemo(() => Array.from(new Set(products.map(p => p.category).filter(Boolean))), [products])
  const categoryBreakdown = useMemo(() => categories.map(category => ({ name: category, count: products.filter(p => p.category === category).length })).sort((a,b)=>b.count-a.count), [categories, products])
  const healthyStockCount = products.filter(p => Number(p.stock) > Number(p.min)).length

  const filtered = useMemo(() => products.filter(p =>
    (!categoryFilter || p.category === categoryFilter) &&
    (!search || (p.name + ' ' + p.sku).toLocaleLowerCase('tr-TR').includes(search.toLocaleLowerCase('tr-TR'))) &&
    (!criticalOnly || Number(p.stock) <= Number(p.min))
  ), [products, categoryFilter, search, criticalOnly])
  const summary = products.reduce((acc, p) => {
    acc.stock += Number(p.stock) || 0
    acc.value += (Number(p.stock) || 0) * (Number(p.cost) || 0)
    acc.sold += Number(p.sold) || 0
    acc.revenue += Number(p.rev) || 0
    acc.profit += (Number(p.rev) || 0) - (Number(p.sold) || 0) * (Number(p.cost) || 0)
    if (Number(p.stock) <= Number(p.min)) acc.critical++
    return acc
  }, { stock: 0, value: 0, sold: 0, revenue: 0, profit: 0, critical: 0 })
  const money = (n: number) => (Number(n) || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺'
  const addMovement = (name: string, type: string, qty: number) => {
    setMovements(prev => [{ id: Date.now().toString() + Math.random(), name, type, qty, date: new Date().toLocaleString('tr-TR') }, ...prev].slice(0, 30))
  }

  const addProduct = async () => {
    const resolvedSku = form.sku.trim().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').toLocaleUpperCase('tr-TR')
    let resolvedName = form.name.trim()
    let resolvedCategory = form.category.trim()
    let resolvedPrice = Math.max(0, Number(form.price) || 0)
    if (form.sku.trim()) {
      const { data: catalogMatch } = await supabase.from('product_catalog')
        .select('product_name,category,sale_price,list_price').ilike('product_code', resolvedSku).limit(1).maybeSingle()
      if (catalogMatch) {
        if (!resolvedName || resolvedName === resolvedSku) resolvedName = catalogMatch.product_name
        if (!resolvedCategory) resolvedCategory = catalogMatch.category || ''
        if (!(resolvedPrice > 0)) resolvedPrice = Number(catalogMatch.sale_price || catalogMatch.list_price || 0)
      }
    }
    if (!resolvedName && !resolvedSku) return note('Ürün kodu veya ürün adı gerekli.')
    if (!resolvedName) resolvedName = resolvedSku
    const qty = Math.max(0, Number(form.stock) || 0)
    const existingProduct = findExistingProduct({ sku: resolvedSku, name: resolvedName }, products)
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
    try {
      if (qty > 0) {
        const { error } = await supabase.rpc('process_delivery_note', {
          p_supplier: 'Manuel ürün girişi',
          p_note_no: 'ELLE-' + Date.now(),
          p_note_date: today,
          p_source: 'elle',
          p_items: [{
            name: existingProduct?.name || resolvedName, sku: resolvedSku || null, product_id: existingProduct?.id || null, category: resolvedCategory || existingProduct?.category || null,
            wh: form.wh || settings.defaultWarehouse || 'Ana depo', qty, cost: Math.max(0, Number(form.cost) || 0),
            price: resolvedPrice, min: Math.max(0, Number(form.min) || 0),
            description: form.description.trim() || null, term_days: form.termDays ? Number(form.termDays) : null,
            line_total: qty * Math.max(0, Number(form.cost) || 0)
          }]
        })
        if (error) throw error
      } else if (existingProduct) {
        note('Bu ürün zaten stokta kayıtlı. Mevcut kartı kullanmak için miktar girerek stok ekleyebilirsiniz.')
        return
      } else {
        const { error } = await supabase.from('products').insert({
          name: resolvedName, sku: form.sku.trim() || null, category: resolvedCategory || null,
          wh: form.wh || settings.defaultWarehouse || 'Ana depo', stock: 0,
          cost: Math.max(0, Number(form.cost) || 0), price: resolvedPrice,
          min: Math.max(0, Number(form.min) || 0)
        })
        if (error) throw error
      }
      await refreshInventory()
      setVadeRefresh(v => v + 1)
      setForm({ name: '', sku: '', category: '', wh: settings.defaultWarehouse || 'Ana depo', stock: 0, cost: 0, price: 0, min: 5, description: '', termDays: '' })
      note(qty > 0 ? 'Ürün stoğa eklendi; vade ve giriş kaydı buluta kaydedildi.' : 'Ürün kartı buluta kaydedildi.')
    } catch (error: any) {
      console.error('Manuel ürün girişi başarısız:', error)
      note('Ürün kaydedilemedi: ' + (error?.message || 'Bilinmeyen hata'))
    }
  }

  const importFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    if (file.name.toLowerCase().endsWith('.pdf')) {
      note('PDF irsaliye okunuyor...')
      try {
        const result = await readPdfIrsaliye(file, (status: string) => note(status))
        const codes = Array.from(new Set((result.items || []).map((it: any) => String(it.sku || '').trim()).filter(Boolean)))
        let catalogRows: any[] = []
        if (codes.length) {
          const { data: matches, error: catalogError } = await supabase.from('product_catalog')
            .select('product_code,product_name,category,product_url,sale_price,list_price').in('product_code', codes)
          if (!catalogError) catalogRows = matches || []
        }
        const catalogMap = new Map(catalogRows.map((p: any) => [p.product_code.toLocaleUpperCase('tr-TR'), p]))
        result.items = (result.items || []).map((it: any) => {
          const match = catalogMap.get(String(it.sku || '').replace(/\s+/g, ' ').trim().toLocaleUpperCase('tr-TR'))
          const existing = findExistingProduct(it, products)
          return {
            ...it,
            product_id: existing?.id || it.product_id || null,
            name: existing?.name || (match ? match.product_name : it.name),
            category: existing?.category || match?.category || it.category || '',
            price: Number(match?.sale_price || match?.list_price || existing?.price || it.price || 0),
            catalog_matched: Boolean(match),
            catalog_url: match?.product_url || null,
            matched_existing: Boolean(existing)
          }
        })
        setIrs({ ...result, fileName: file.name })
        note(result.items?.length ? result.items.length + ' ürün satırı kontrol için hazır.' : 'PDF okundu, ürün satırı bulunamadı.')
      } catch (error) {
        console.error('PDF irsaliye okuma hatası:', error)
        note(error instanceof Error ? error.message : 'PDF okunamadı.')
      }
      return
    }
    if (file.name.toLowerCase().endsWith('.xml')) {
      note('e-Fatura / e-İrsaliye XML okunuyor…')
      try {
        const result = await readXmlIrsaliye(file)
        const codes = Array.from(new Set((result.items || []).map((it: any) => String(it.sku || '').trim()).filter(Boolean)))
        if (codes.length) {
          const { data: matches, error: catalogError } = await supabase.from('product_catalog')
            .select('product_code,product_name,category,product_url,sale_price,list_price').in('product_code', codes)
          if (!catalogError) {
            const map = new Map((matches || []).map((p: any) => [p.product_code.toLocaleUpperCase('tr-TR'), p]))
            result.items = result.items.map((it: any) => {
              const match = map.get(String(it.sku || '').replace(/\s+/g, ' ').trim().toLocaleUpperCase('tr-TR'))
              const existing = findExistingProduct(it, products)
              return {
                ...it,
                product_id: existing?.id || it.product_id || null,
                name: existing?.name || (match ? match.product_name : it.name),
                category: existing?.category || match?.category || it.category || '',
                price: Number(match?.sale_price || match?.list_price || it.price || 0),
                catalog_matched: Boolean(match),
                catalog_url: match?.product_url || null,
                matched_existing: Boolean(existing)
              }
            })
          }
        }
        setIrs({ ...result, fileName: file.name })
        note(result.items.length + ' XML ürün satırı kontrol için hazır.')
      } catch (error: any) {
        console.error('XML irsaliye okuma hatası:', error)
        note(error?.message || 'XML dosyası okunamadı.')
      }
      return
    }
    try {
      const data = new Uint8Array(await file.arrayBuffer())
      const wb = XLSX.read(data, { type: 'array' })
      const rows = XLSX.utils.sheet_to_json<any>(wb.Sheets[wb.SheetNames[0]])
      const imported = rows.map((r: any, i: number) => ({
        id: Date.now().toString() + i, name: r['Ürün'] || r['Urun'] || r['name'] || '',
        sku: r['Kod'] || r['Stok kodu'] || '', wh: r['Depo'] || settings.defaultWarehouse,
        category: r['Kategori'] || '', stock: Number(r['Stok'] || 0), cost: Number(r['Alış'] || r['Alis'] || 0),
        price: Number(r['Satış'] || r['Satis'] || 0), min: Number(r['Kritik stok'] || 5), sold: 0, rev: 0
      })).filter((p: Product) => p.name)
      setProducts(prev => [...prev, ...imported])
      note(imported.length + ' ürün içe aktarıldı.')
    } catch (error) { console.error(error); note('Dosya okunamadı.') }
  }

  const applyIrsaliye = async () => {
    if (!irs?.items?.length) return note('Stoğa aktarılacak ürün satırı yok.')
    const valid = irs.items.filter((it: any) => it.name?.trim() && Number(it.qty) > 0)
    if (!valid.length) return note('Ürün adı ve sıfırdan büyük adet girilmelidir.')
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
    try {
      const { data, error } = await supabase.rpc('process_delivery_note', {
        p_supplier: irs.meta?.supplier || null,
        p_note_no: irs.meta?.noteNo || null,
        p_note_date: irs.meta?.date || today,
        p_source: irs.xmlUsed ? 'xml' : irs.ocrUsed ? 'pdf_ocr' : 'pdf',
        p_items: valid.map((item: any) => ({
          name: String(item.name || item.sku).trim(), sku: String(item.sku || '').trim() || null,
          product_id: item.product_id || null,
          category: String(item.category || '').trim() || null,
          description: String(item.description || '').trim() || null,
          qty: Number(item.qty), cost: Number(item.cost) || 0,
          price: Number(item.price) || 0,
          term_days: item.term_days ? Number(item.term_days) : null,
          line_total: Number(item.line_total) || Number(item.cost || 0) * Number(item.qty)
        }))
      })
      if (error) throw error
      const productIds: string[] = data?.product_ids || []
      await Promise.all(valid.map(async (item: any, index: number) => {
        const salePrice = Number(item.price) || 0
        const productId = productIds[index]
        if (salePrice > 0 && productId) {
          const { error: priceError } = await supabase.from('products').update({ price: salePrice }).eq('id', productId)
          if (priceError) console.warn('Ürün satış fiyatı güncellenemedi:', priceError.message)
        }
      }))
      await refreshInventory()
      setVadeRefresh(v => v + 1)
      setIrs(null)
      note((data?.processed_lines || valid.length) + ' fatura satırı stoğa işlendi. Mevcut ürün stokları artırıldı.')
    } catch (error: any) {
      console.error('Fatura stoğa işlenemedi:', error)
      note('Fatura kaydedilemedi: ' + (error?.message || 'Bilinmeyen hata'))
    }
  }

  const exportExcel = () => {
    const data = products.map(p => ({ 'Ürün': p.name, 'Kod': p.sku, 'Kategori': p.category, 'Depo': p.wh, 'Stok': p.stock, 'Alış': p.cost, 'Satış': p.price, 'Kritik stok': p.min, 'Satılan': p.sold, 'Toplam satış': p.rev }))
    const ws = XLSX.utils.json_to_sheet(data)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Stok')
    XLSX.writeFile(wb, 'stok-takip.xlsx')
    note('Excel dosyası indirildi.')
  }

  return (
    <div className="min-h-screen bg-[#080f1b] text-slate-100">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[236px] flex-col border-r border-slate-800 bg-[#0b1321] px-4 py-5 shadow-2xl lg:flex">
        <div className="mb-8 flex items-center gap-3 border-b border-slate-800 pb-5">
          <div className="grid h-11 w-11 place-items-center rounded-xl border border-sky-400/40 bg-gradient-to-br from-slate-700 to-slate-950 text-xl font-black text-sky-300 shadow-lg">V</div>
          <div><p className="text-sm font-bold tracking-[.16em] text-white">VEKTÖR STOCK</p><p className="mt-1 text-[10px] tracking-[.2em] text-slate-500">STOK YÖNETİMİ</p></div>
        </div>
        <p className="mb-3 px-2 text-[10px] font-semibold tracking-[.2em] text-slate-500">ÇALIŞMA ALANI</p>
        <nav aria-label="Ana menü" className="flex flex-1 flex-col gap-1">
          {navItems.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-current={activeSection === id ? 'page' : undefined}
              onClick={() => setActiveSection(id)}
              className={`flex w-full items-center gap-3 rounded-lg border px-3 py-3 text-left text-xs font-medium transition ${activeSection === id ? 'border-sky-400/30 bg-sky-500/15 text-sky-200 shadow-inner' : 'border-transparent text-slate-400 hover:border-slate-700 hover:bg-slate-800/80 hover:text-white'}`}>
              <Icon size={17} /> <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="mt-5 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <p className="text-[10px] font-semibold tracking-wider text-slate-500">VEKTÖR YAZILIM & TASARIM</p>
          <p className="mt-1 text-[10px] text-slate-600">Stok ve depo kontrol paneli</p>
        </div>
      </aside>
      <div className="min-w-0 lg:pl-[236px]">
        <nav aria-label="Mobil ana menü" className="sticky top-0 z-20 flex gap-2 overflow-x-auto border-b border-slate-800 bg-[#0b1321]/95 p-2 shadow-lg backdrop-blur lg:hidden">
          {navItems.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-current={activeSection === id ? 'page' : undefined}
              onClick={() => setActiveSection(id)}
              className={`flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${activeSection === id ? 'border-sky-400/60 bg-sky-500/15 text-sky-200' : 'border-slate-800 bg-[#101a2a] text-slate-300'}`}>
              <Icon size={14} />{label}
            </button>
          ))}
        </nav>
      <div className="mx-auto max-w-[1500px] px-3 sm:px-5">
        <header className="sticky top-0 z-10 mb-5 flex min-h-[68px] items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#0b1321]/95 px-3 py-2.5 shadow-xl backdrop-blur sm:px-5">
          <div className="flex min-w-0 items-center gap-3"><div><p className="text-sm font-semibold tracking-wide text-slate-100">Genel Bakış</p><p className="mt-0.5 text-xs text-slate-500">{settings.company} · Stok yönetim paneli</p></div></div>
          <div className="flex shrink-0 items-center gap-3"><span role="status" className="max-w-[240px] text-right text-xs text-emerald-400">{message}</span><button className={buttonClass} onClick={() => { void supabase.auth.signOut() }}>Çıkış</button></div>
        </header>



        <section id="dashboard" className={(activeSection === 'dashboard' ? '' : 'hidden ') + "scroll-mt-24 relative mb-6 overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-r from-[#101d34] via-[#0d1b32] to-[#080f1c] px-6 py-8 shadow-[0_15px_50px_rgba(0,92,220,.12)] sm:px-8"}><div className="absolute -right-4 -top-16 hidden text-[230px] font-black italic text-blue-400/10 lg:block">V</div><p className="mb-2 text-xs font-semibold tracking-[.25em] text-blue-300">VEKTÖR STOCK · YÖNETİM PANELİ</p><h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Hoş Geldiniz,</h1><p className="mt-2 text-sm text-slate-300 sm:text-base">Stok takibiniz için her şey hazır. İşlemlerinize başlayabilirsiniz.</p></section>
        <section className={(activeSection === 'dashboard' ? '' : 'hidden ') + "mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4"}>
          {[{label:"Toplam Ürün",value:products.length,Icon:Package,color:"blue"},{label:"Toplam Kategori",value:categories.length,Icon:Boxes,color:"violet"},{label:"Toplam Stok",value:summary.stock.toLocaleString("tr-TR"),Icon:Database,color:"emerald"},{label:"Kritik Stok",value:summary.critical,Icon:AlertTriangle,color:"amber"}].map(({label,value,Icon,color})=><div key={label} className={`rounded-2xl border p-4 sm:p-5 ${color==="blue"?"border-blue-400/20 bg-gradient-to-br from-blue-500/15 to-[#111b2d]":color==="violet"?"border-violet-400/20 bg-gradient-to-br from-violet-500/15 to-[#17152a]":color==="emerald"?"border-emerald-400/20 bg-gradient-to-br from-emerald-500/10 to-[#10201f]":"border-amber-400/20 bg-gradient-to-br from-amber-500/10 to-[#211b1b]"}`}><div className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-slate-950/30 text-sky-300"><Icon size={24}/></div><div className="text-3xl font-bold text-white">{value}</div><div className="mt-1 text-sm text-slate-200">{label}</div><div className="mt-1 text-xs text-slate-500">Güncel veri tabanı kaydı</div></div>)}
        </section>
        <section className={(activeSection === 'dashboard' ? '' : 'hidden ') + "mb-6"}><h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><TrendingUp size={20} className="text-sky-400"/>Hızlı İşlemler</h2><div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><button onClick={()=>{setActiveSection('invoice'); window.setTimeout(()=>fileRef.current?.click(),0)}} className="flex items-center gap-3 rounded-xl border border-blue-400/30 bg-gradient-to-r from-blue-600 to-blue-500 p-4 text-left hover:brightness-110"><Upload size={25}/><span><b className="block text-sm">Fatura Yükle</b><small className="text-blue-100/80">PDF veya XML</small></span></button><button onClick={()=>{setActiveSection('invoice'); window.setTimeout(()=>document.querySelector<HTMLSummaryElement>('#invoice summary')?.click(),0)}} className="flex items-center gap-3 rounded-xl border border-slate-700 bg-gradient-to-r from-slate-800 to-slate-900 p-4 text-left"><Plus size={25}/><span><b className="block text-sm">Manuel Ürün Ekle</b><small className="text-slate-400">Stok'a ürün ekle</small></span></button><button onClick={()=>setActiveSection('movements')} className="flex items-center gap-3 rounded-xl border border-violet-400/30 bg-gradient-to-r from-violet-700/80 to-indigo-900/70 p-4 text-left"><ArrowLeftRight size={25}/><span><b className="block text-sm">Stok Hareketleri</b><small className="text-violet-100/70">Geçmişi görüntüle</small></span></button><button onClick={()=>setActiveSection('analytics')} className="flex items-center gap-3 rounded-xl border border-emerald-400/30 bg-gradient-to-r from-emerald-700/70 to-emerald-950/70 p-4 text-left"><BarChart3 size={25}/><span><b className="block text-sm">Raporlar</b><small className="text-emerald-100/70">Detaylı analiz</small></span></button></div></section>
        <section id="analytics" className={(activeSection === 'analytics' ? '' : 'hidden ') + "scroll-mt-24 mb-6 grid gap-4 xl:grid-cols-2"}><div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-[#101a2b] to-[#0c1422] p-5"><h2 className="mb-4 flex items-center gap-2 font-semibold"><BarChart3 size={19} className="text-sky-400"/>Stok Özeti</h2><div className="flex flex-wrap items-center gap-6"><div className="grid h-32 w-32 place-items-center rounded-full" style={{background:`conic-gradient(#38a7ff ${products.length?healthyStockCount/products.length*100:0}%,#263449 0)`}}><div className="grid h-24 w-24 place-items-center rounded-full bg-[#101a2b] text-center"><div><b className="block text-2xl">{products.length}</b><small className="text-[10px] text-slate-400">Toplam Ürün</small></div></div></div><div className="min-w-[130px] flex-1 space-y-3 text-xs"><div className="flex justify-between"><span className="text-slate-300">Stok seviyesi uygun</span><b>{healthyStockCount}</b></div><div className="flex justify-between"><span className="text-slate-300">Kritik stok</span><b>{summary.critical}</b></div><div className="flex justify-between"><span className="text-slate-300">Kategori</span><b>{categories.length}</b></div></div></div><div className="mt-5 border-t border-slate-800 pt-4"><div className="mb-3 text-xs text-slate-400">Kategori dağılımı · ürün adedi</div>{categoryBreakdown.length?categoryBreakdown.slice(0,5).map(c=><div key={c.name} className="mb-2 grid grid-cols-[minmax(75px,1fr)_2fr_25px] items-center gap-2 text-xs"><span className="truncate text-slate-400">{c.name}</span><div className="h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-300" style={{width:`${c.count/Math.max(1,products.length)*100}%`}}/></div><b className="text-right">{c.count}</b></div>):<p className="text-xs text-slate-500">Grafik için henüz kategori verisi yok.</p>}</div></div><div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-[#101a2b] to-[#0c1422] p-5"><h2 className="mb-4 flex items-center gap-2 font-semibold"><Clock size={19} className="text-sky-400"/>Son İşlemler</h2>{movements.slice(0,4).length?movements.slice(0,4).map((m,i)=><div key={m.id} className="flex items-center gap-3 border-b border-slate-800 py-3 last:border-0"><span className="grid h-9 w-9 place-items-center rounded-full bg-blue-500/15 text-blue-300">{i===0?<Plus size={18}/>:<FileText size={17}/>}</span><div className="min-w-0 flex-1"><div className="truncate text-sm text-slate-200">{m.type}</div><div className="truncate text-xs text-slate-500">{m.name} · {m.qty} adet</div></div><time className="text-[10px] text-slate-500">{m.date}</time></div>):<p className="rounded-lg border border-dashed border-slate-700 p-5 text-center text-sm text-slate-500">Henüz işlem kaydı bulunmuyor.</p>}</div></section>
        <details className={(activeSection === 'dashboard' ? '' : 'hidden ') + "mb-3 rounded-lg border border-slate-800 bg-[#111319]"}>
          <summary className="cursor-pointer px-3 py-2.5 text-sm font-medium text-slate-300">Stok özeti · {products.length} ürün · {summary.stock} adet toplam stok</summary>
          <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 lg:grid-cols-7">
            <Stat label="Ürün çeşidi" value={products.length} />
            <Stat label="Toplam stok" value={summary.stock} />
            <Stat label="Stok değeri (alış)" value={money(summary.value)} />
            <Stat label="Satılan adet" value={summary.sold} />
            <Stat label="Toplam satış" value={money(summary.revenue)} />
            <Stat label="Kâr" value={money(summary.profit)} />
            <Stat label="Kritik stok" value={summary.critical} />
          </div>
        </details>

        <section id="invoice" className={(activeSection === 'invoice' ? '' : 'hidden ') + "mb-4 scroll-mt-24 rounded-xl border border-slate-800 bg-[#101827] p-3"}><div className="mb-3 border-b border-slate-800 pb-3"><h2 className="flex items-center gap-2 text-lg font-semibold"><FileText size={20} className="text-sky-400"/>Fatura İşlemleri</h2><p className="mt-1 text-xs text-slate-500">PDF, XML ve Excel dosyalarını yükleyin; ürünleri kontrol edip stoğa aktarın.</p></div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => fileRef.current?.click()} className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500">Fatura / irsaliye yükle (PDF / XML / Excel)</button>
            <button onClick={syncArcelikCatalog} disabled={catalogSyncing} className={buttonClass}>{catalogSyncing ? 'Katalog taranıyor…' : 'Arçelik kataloğunu güncelle'}</button>
            <button onClick={exportExcel} className={buttonClass}>Excel dışa aktar</button>
            <span className="ml-auto text-xs text-slate-500">Arçelik ürün kataloğu: {catalogCount.toLocaleString('tr-TR')} model</span>
            <input ref={fileRef} type="file" accept=".pdf,.xml,.xlsx,.xls,.csv" className="hidden" onChange={importFile} />
          </div>

        </section>

        <section id="manual" className={(activeSection === 'manual' ? '' : 'hidden ') + "mb-4 scroll-mt-24 rounded-xl border border-slate-800 bg-[#101827] p-4"}>
          <div className="mb-4 border-b border-slate-800 pb-3"><h2 className="flex items-center gap-2 text-lg font-semibold"><Plus size={20} className="text-sky-400"/>Manuel Ürün Ekle</h2><p className="mt-1 text-xs text-slate-500">Yeni ürün kartı oluşturun veya mevcut ürüne miktar ekleyin. Kayıtlar bulut veritabanına işlenir.</p></div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Ürün adı"><input className={inputClass} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Ürün adı" /></Field>
            <Field label="Malzeme / stok kodu"><input className={inputClass} value={form.sku} onChange={e => setForm({ ...form, sku: e.target.value })} onBlur={e => { void lookupCatalogCode(e.target.value) }} placeholder="Örn. 7004740056" /></Field>
            <Field label="Kategori"><input className={inputClass} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} placeholder="Kategori" /></Field>
            <Field label="Depo / raf"><select className={inputClass} value={form.wh} onChange={e => setForm({ ...form, wh: e.target.value })}>{Array.from(new Set([...(settings.warehouses || []), form.wh])).map(w => <option key={w} value={w}>{w}</option>)}</select></Field>
            <Field label="Eklenecek miktar"><input className={inputClass} type="number" min="0" value={form.stock} onChange={e => setForm({ ...form, stock: Number(e.target.value) })} /></Field>
            <Field label="Geliş / alış ₺"><input className={inputClass} type="number" min="0" step="0.01" value={form.cost} onChange={e => setForm({ ...form, cost: Number(e.target.value) })} /></Field>
            <Field label="Satış ₺"><input className={inputClass} type="number" min="0" step="0.01" value={form.price} onChange={e => setForm({ ...form, price: Number(e.target.value) })} /></Field>
            <Field label="Kritik stok"><input className={inputClass} type="number" min="0" value={form.min} onChange={e => setForm({ ...form, min: Number(e.target.value) })} /></Field>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Fatura / ürün açıklaması"><input className={inputClass} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Örn. 120 gün vadeli ürün" /></Field>
            <Field label="Vade süresi"><select className={inputClass} value={form.termDays} onChange={e => setForm({ ...form, termDays: e.target.value })}><option value="">Vade yok</option><option value="60">60 gün</option><option value="120">120 gün</option></select></Field>
          </div>
          <div className="mt-4 flex justify-end"><button onClick={addProduct} className="rounded-md bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500">Ürünü kaydet / stoğa ekle</button></div>
        </section>

        {irs && activeSection === 'invoice' && <div className="mb-4 rounded-lg border border-indigo-500/60 bg-[#111319] p-3"><IrsaliyeReview irs={irs} setIrs={setIrs} rows={products} onApply={applyIrsaliye} /></div>}

        <section className={(activeSection === 'products' ? '' : 'hidden ') + "mb-4 flex flex-col gap-2 sm:flex-row"}>
          <input className={inputClass + ' sm:max-w-md'} placeholder="Ürün ara (ad veya kod)" value={search} onChange={e => setSearch(e.target.value)} />
          <select className={inputClass + ' sm:max-w-[190px]'} value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}><option value="">Tüm kategoriler</option>{categories.map(c => <option key={c} value={c}>{c}</option>)}</select>
          <label className="flex items-center gap-2 px-1 text-sm text-slate-300"><input type="checkbox" checked={criticalOnly} onChange={e => setCriticalOnly(e.target.checked)} className="h-4 w-4 accent-indigo-500" />Sadece kritik stok</label>
        </section>

        <section id="products" className={(activeSection === 'products' ? '' : 'hidden ') + "scroll-mt-24 overflow-hidden rounded-xl border border-slate-800 bg-[#101827]"}><div className="border-b border-slate-800 px-4 py-3"><h2 className="flex items-center gap-2 text-lg font-semibold"><Package size={20} className="text-sky-400"/>STOKTAKİ ÜRÜNLER</h2><p className="mt-1 text-xs text-slate-500">Ürünlerinizi arayın, kategorilere göre filtreleyin ve stok/fiyat bilgilerini yönetin.</p></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="bg-slate-800/90 text-xs text-slate-400"><tr>{['Ürün','Kod','Depo','Stok','Geliş / Alış','Satış','Birim kâr','Kâr marjı','Satılan','Toplam satış','İşlem'].map(h => <th key={h} className="border-b border-slate-700 px-3 py-2.5 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="h-20 text-center text-slate-500">Henüz ürün yok. Yukarıdaki formdan ekleyin.</td>
                  </tr>
                ) : (
                  filtered.map((p) => (
                    <Fragment key={p.id}>
                    <tr className="border-b border-slate-800 last:border-0 hover:bg-slate-800/30">
                      <td className="px-3 py-2.5">
                        {p.name}
                        {Number(p.stock) <= Number(p.min) && <span className="ml-2 rounded bg-rose-500/15 px-1.5 py-0.5 text-xs text-rose-300">Kritik</span>}
                      </td>
                      <td className="px-3 py-2.5 text-slate-400">{p.sku || '—'}</td>
                      <td className="px-3 py-2.5 text-slate-400">{p.wh}</td>
                      <td className="px-3 py-2.5 font-medium">{p.stock}</td>
                      <td className="px-3 py-2.5">{money(p.cost)}</td>
                      <td className="px-3 py-2.5">{money(p.price)}</td>
                      <td className="px-3 py-2.5 font-medium text-emerald-400">{money(Number(p.price) - Number(p.cost))}</td>
                      <td className="px-3 py-2.5">{Number(p.price) > 0 ? (((Number(p.price) - Number(p.cost)) / Number(p.price)) * 100).toFixed(1) + '%' : '—'}</td>
                      <td className="px-3 py-2.5">{p.sold}</td>
                      <td className="px-3 py-2.5">{money(p.rev)}</td>
                      <td className="px-3 py-2.5 flex items-center gap-3">
                        <button className="text-sky-300 hover:text-sky-200" onClick={() => setExpandedProductId(expandedProductId === p.id ? null : p.id)}>{expandedProductId === p.id ? 'Kapat' : 'Detay'}</button>
                        <button className="text-rose-400 hover:text-rose-300" onClick={() => {
                          if (window.confirm(p.name + ' ürününü silmek istiyor musunuz?')) {
                            void (async () => {
                              const { error } = await supabase.from('products').update({ is_active: false }).eq('id', p.id)
                              if (error) {
                                console.error('Ürün arşivlenemedi:', error)
                                note('Ürün silinemedi: ' + error.message)
                                return
                              }
                              setProducts(prev => prev.filter(x => x.id !== p.id))
                              note('Ürün arşivlendi.')
                            })()
                          }
                        }}>Sil</button>
                      </td>
                    </tr>
                    {expandedProductId === p.id && <tr className="border-b border-slate-800 bg-slate-900/60"><td colSpan={11} className="p-4"><ProductDetail product={p} money={money} /></td></tr>}
                    </Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section id="movements" className={(activeSection === 'movements' ? '' : 'hidden ') + "mt-4 scroll-mt-24 overflow-hidden rounded-xl border border-slate-800 bg-[#101827]"}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3"><div><h2 className="flex items-center gap-2 text-lg font-semibold"><ArrowLeftRight size={19} className="text-sky-400"/>Stok Hareketleri</h2><p className="mt-1 text-xs text-slate-500">Son {movements.length} stok giriş, çıkış ve düzeltme kaydı</p></div><button type="button" className={buttonClass} onClick={() => { void refreshInventory().catch(error => note('Hareketler yenilenemedi: ' + error.message)) }}>Yenile</button></div>
          {movements.length === 0 ? <p className="p-5 text-sm text-slate-500">Henüz stok hareketi bulunmuyor.</p> : <div className="divide-y divide-slate-800">{movements.map(m => <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"><div className="min-w-0"><div className="truncate font-medium text-slate-200">{m.name}</div><div className="mt-1 text-xs text-slate-500">{m.type}</div></div><div className="text-right"><div className="font-semibold text-slate-200">{m.qty} adet</div><time className="text-xs text-slate-500">{m.date}</time></div></div>)}</div>}
        </section>
        <section id="due" className={(activeSection === 'due' ? '' : 'hidden ') + "mt-3 scroll-mt-24 rounded-xl border border-slate-800 bg-[#101827] p-3"}>
          <div className="mb-2 border-b border-slate-800 pb-3"><h2 className="text-lg font-semibold">Vade Takibi</h2><p className="mt-1 text-xs text-slate-500">Vadeli ürün girişleri ve son ödeme tarihleri</p></div>
          <VadeTakip refreshKey={vadeRefresh} />
        </section>
      </div>
      </div>
    </div>
  )
}

function ProductDetail({ product, money }: { product: Product; money: (n: number) => string }) {
 const [entries,setEntries]=useState<any[]>([]); const [loading,setLoading]=useState(true); const [error,setError]=useState('')
 useEffect(()=>{let active=true; async function load(){setLoading(true);setError('');let q=supabase.from('delivery_note_items').select('id,name,sku,qty,unit_cost,description,term_days,due_date,delivery_notes(supplier,note_no,note_date)'); if(product.sku) q=q.eq('sku',product.sku); else q=q.ilike('name',product.name); const {data,error}=await q.order('due_date',{ascending:false,nullsFirst:false}).limit(50); if(!active)return; if(error)setError(error.message); else setEntries((data||[]).map((r:any)=>({...r,note:Array.isArray(r.delivery_notes)?r.delivery_notes[0]:r.delivery_notes})));setLoading(false)} void load(); return()=>{active=false}},[product.id,product.sku,product.name])
 const date=(v?:string|null)=>v?new Date(v+'T00:00:00').toLocaleDateString('tr-TR'):'—'
 return <div className="space-y-3"><div className="grid grid-cols-2 gap-3 md:grid-cols-4"><div><div className="text-xs text-slate-500">Ürün</div><div className="text-sm text-white">{product.name}</div></div><div><div className="text-xs text-slate-500">Stok kodu</div><div className="text-sm text-white">{product.sku||'—'}</div></div><div><div className="text-xs text-slate-500">Mevcut stok</div><div className="text-sm text-white">{product.stock} adet</div></div><div><div className="text-xs text-slate-500">Depo / raf</div><div className="text-sm text-white">{product.wh||'—'}</div></div></div><div className="grid grid-cols-2 gap-3 md:grid-cols-4"><div><div className="text-xs text-slate-500">Geliş / alış fiyatı</div><div className="text-sm text-white">{money(product.cost)}</div></div><div><div className="text-xs text-slate-500">Satış fiyatı</div><div className="text-sm text-white">{money(product.price)}</div></div><div><div className="text-xs text-slate-500">Birim kâr</div><div className="text-sm text-emerald-400">{money(product.price-product.cost)}</div></div><div><div className="text-xs text-slate-500">Kategori</div><div className="text-sm text-white">{product.category||'—'}</div></div></div><div className="border-t border-slate-700 pt-3"><h3 className="mb-2 text-sm font-semibold text-slate-200">Geliş ve vade geçmişi</h3>{loading?<p className="text-xs text-slate-500">Ürün giriş kayıtları yükleniyor…</p>:error?<p className="text-xs text-rose-300">Giriş kayıtları yüklenemedi: {error}</p>:entries.length===0?<p className="text-xs text-slate-500">Bu ürün için fatura / irsaliye giriş kaydı bulunamadı. Yeni girişler kaydedildiğinde geliş tarihi ve vade bilgileri burada listelenir.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead className="text-slate-500"><tr><th className="px-2 py-2">Geliş tarihi</th><th className="px-2 py-2">Fatura / irsaliye no</th><th className="px-2 py-2">Tedarikçi</th><th className="px-2 py-2">Gelen adet</th><th className="px-2 py-2">Geliş fiyatı</th><th className="px-2 py-2">Vade</th><th className="px-2 py-2">Son ödeme</th><th className="px-2 py-2">Açıklama</th></tr></thead><tbody>{entries.map((r:any)=><tr key={r.id} className="border-t border-slate-700"><td className="px-2 py-2">{date(r.note?.note_date)}</td><td className="px-2 py-2">{r.note?.note_no||'—'}</td><td className="px-2 py-2">{r.note?.supplier||'—'}</td><td className="px-2 py-2">{r.qty}</td><td className="px-2 py-2">{money(Number(r.unit_cost)||0)}</td><td className="px-2 py-2">{r.term_days?r.term_days+' gün':'Vadesiz'}</td><td className="px-2 py-2">{date(r.due_date)}</td><td className="px-2 py-2">{r.description||'—'}</td></tr>)}</tbody></table></div>}</div></div>
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return <div className="min-w-0 rounded-lg border border-slate-700 bg-[#111319] px-3 py-3"><div className="truncate text-xs text-slate-500">{label}</div><div className="mt-1 text-lg font-semibold text-slate-100">{value}</div></div>
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className="mb-1 block text-xs text-slate-500">{label}</span>{children}</label>
}


export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [workspaceReady, setWorkspaceReady] = useState(false)
  const [workspaceError, setWorkspaceError] = useState('')

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return
      if (error) setWorkspaceError(error.message)
      setSession(data.session)
      setAuthReady(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setWorkspaceError('')
    })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function checkWorkspace() {
      if (!session?.user) { setWorkspaceReady(false); return }
      setWorkspaceReady(false)
      setWorkspaceError('')
      try {
        const { data: membership, error } = await supabase
          .from('memberships')
          .select('org_id')
          .eq('user_id', session.user.id)
          .limit(1)
          .maybeSingle()
        if (cancelled) return
        if (error) throw error
        if (membership?.org_id) { setWorkspaceReady(true); return }
        const pendingName = localStorage.getItem('vyt-pending-organization')
        if (pendingName) {
          const { error: createError } = await supabase.rpc('create_organization_for_current_user', { p_name: pendingName })
          if (cancelled) return
          if (createError) throw createError
          localStorage.removeItem('vyt-pending-organization')
          setWorkspaceReady(true)
          return
        }
        setWorkspaceError('Bu hesap için işletme üyeliği bulunamadı. İşletme yöneticinizden davet isteyin veya yeni bir hesap oluşturun.')
      } catch (error: any) {
        if (!cancelled) setWorkspaceError('İşletme bağlantısı kurulamadı: ' + (error?.message || 'Ağ veya sunucu hatası'))
      }
    }
    checkWorkspace()
    return () => { cancelled = true }
  }, [session?.user.id])

  if (!authReady) return <main className="flex min-h-screen items-center justify-center bg-[#0f1117] text-sm text-slate-400">Oturum kontrol ediliyor…</main>
  if (!session) return <Auth />
  if (workspaceError) return (
    <main className="flex min-h-screen items-center justify-center bg-[#0f1117] px-4 text-slate-100">
      <section className="w-full max-w-md rounded-xl border border-slate-700 bg-[#111319] p-6">
        <h1 className="text-xl font-semibold">İşletme bağlantısı</h1>
        <p className="mt-3 text-sm text-rose-300">{workspaceError}</p>
        <button className="mt-5 rounded-md border border-slate-700 px-4 py-2 text-sm" onClick={() => supabase.auth.signOut()}>Çıkış yap</button>
      </section>
    </main>
  )
  if (!workspaceReady) return <main className="flex min-h-screen items-center justify-center bg-[#0f1117] text-sm text-slate-400">İşletme bilgileri yükleniyor…</main>
  return <StockApp />
}
