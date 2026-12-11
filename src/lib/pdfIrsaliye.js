// @ts-nocheck
// PDF e-irsaliye / e-fatura okuyucu: PDF içindeki metni çıkarır, ürün tablosunu sütun konumlarına göre ayrıştırır.
// Yapay zekâ kullanmaz, ücretsizdir. Sonuç mutlaka kullanıcı onay ekranında kontrol edilir.

const num = (s) => {
  let t = String(s || '').replace(/[^\d.,-]/g, '')
  if (!t) return 0
  if (t.includes(',') && t.includes('.')) t = t.replace(/\./g, '').replace(',', '.')
  else if (t.includes(',')) t = t.replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const v = parseFloat(t)
  return Number.isFinite(v) ? v : 0
}
const isNumeric = (s) => /^[\d.,]+(\s*[A-Za-zÇĞİÖŞÜçğıöşü]{1,6}\.?)?$/.test(s.trim()) && /\d/.test(s)

function toLines(items) {
  const sorted = [...items].filter((i) => i.str.trim() !== '').sort((a, b) => b.y - a.y || a.x - b.x)
  const lines = []
  for (const it of sorted) {
    const last = lines[lines.length - 1]
    if (last && Math.abs(last.y - it.y) <= 2.5) last.items.push(it)
    else lines.push({ y: it.y, items: [it] })
  }
  lines.forEach((l) => { l.items.sort((a, b) => a.x - b.x); l.text = l.items.map((i) => i.str).join(' ') })
  return lines
}

function headerCells(line) {
  const cells = []
  for (const it of line.items) {
    const c = cells[cells.length - 1]
    if (c && it.x - (c.x + c.w) < 6) { c.text += ' ' + it.str.trim(); c.w = it.x + it.w - c.x }
    else cells.push({ x: it.x, w: it.w, text: it.str.trim() })
  }
  return cells
}

function classify(cells) {
  const cols = []
  for (const c of cells) {
    const t = c.text.toLowerCase()
    let role = null
    if (t.includes('miktar')) role = 'qty'
    else if (t.includes('birim fiyat') || t === 'fiyat') role = 'cost'
    else if (t.includes('kod')) role = 'sku'
    else if (t.includes('tutar') || t.includes('iskonto') || t.includes('kdv') || t.includes('vergi')) role = 'amt'
    else if (/s[ıi]ra/.test(t)) role = 'idx'
    else if (/(açıklama|aciklama)/.test(t)) role = 'description'
    else if (/(mal|hizmet|ürün|urun)/.test(t)) role = 'name'
    cols.push({ ...c, role, mid: c.x + c.w / 2 })
  }
  return cols
}

function colOf(cols, it) {
  if (isNumeric(it.str)) {
    // sayılar sola, ortaya veya sağa yaslı olabilir: başlığa en yakın hizayı bul
    let best = null, d = 1e9
    for (const c of cols) {
      if (!c.role || c.role === 'name') continue
      const dd = Math.min(Math.abs(it.x + it.w / 2 - c.mid), Math.abs(it.x + it.w - (c.x + c.w)), Math.abs(it.x - c.x))
      if (dd < d) { d = dd; best = c }
    }
    if (best && d < 40) return best
  }
  let found = null
  for (const c of cols) if (c.x - 4 <= it.x) found = c
  return found
}

const STOP = /^(toplam|genel toplam|mal hizmet toplam|vergi|ödenecek|odenecek|yalnız|yalniz|not\s*:|iskonto)/i

export function parseItems(pages) {
  const all = []
  let cols = null
  const text = pages.map((p) => toLines(p).map((l) => l.text).join('\n')).join('\n')
  let supplier = ''

  for (const page of pages) {
    const lines = toLines(page)
    let start = 0
    const hi = lines.findIndex((l) => /miktar/i.test(l.text) && /(mal|hizmet|ürün|urun|açıklama|aciklama)/i.test(l.text))
    if (hi >= 0) {
      cols = classify(headerCells(lines[hi]))
      start = hi + 1
      if (!supplier) {
        const s = lines.slice(0, hi).find((l) => /(A\.?\s?Ş\.?|LTD|ŞTİ|STİ|SAN\.|TİC\.|TIC\.|LİMİTED|LIMITED|ANONİM)/i.test(l.text))
        if (s) {
          const seg = []
          for (const it of s.items) { const l = seg[seg.length - 1]; if (l && it.x - (l.x + l.w) > 25) break; seg.push(it) }
          supplier = seg.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim()
        }
      }
    }
    if (!cols) continue
    const body = []
    for (const l of lines.slice(start)) { if (STOP.test(l.text.trim())) break; body.push(l) }
    const idxCol = cols.find((c) => c.role === 'idx')
    const qtyCol = cols.find((c) => c.role === 'qty')
    const anchors = []
    for (const l of body) for (const it of l.items) {
      const c = colOf(cols, it)
      if (idxCol ? (c === idxCol && /^\d{1,3}$/.test(it.str.trim())) : (c === qtyCol && isNumeric(it.str))) anchors.push(l.y)
    }
    const rows = anchors.map(() => ({ name: [], description: [], sku: [], qty: [], cost: [] }))
    for (const l of body) for (const it of l.items) {
      let ai = -1
      anchors.forEach((y, i) => { if (y >= l.y - 2.5) ai = i })
      if (ai < 0) continue
      const c = colOf(cols, it)
      if (c && rows[ai][c.role]) rows[ai][c.role].push(it.str.trim())
    }
    for (const r of rows) {
      let name = r.name.join(' ').replace(/\s+/g, ' ').trim()
      const description = r.description.join(' ').replace(/\s+/g, ' ').trim()
      let sku = r.sku.join(' ').replace(/\s+/g, ' ').trim()
      const combined = [name, description].filter(Boolean).join(' ').trim()
      if (!sku) {
        const code = combined.match(/^(\d{4,}(?:\s+[A-Z]{1,4})?)\s+(.+)$/i)
        if (code) { sku = code[1].trim(); if (!name) name = code[2].trim() }
      }
      if (!name && description) name = description.replace(/\b\d{1,4}\s*(?:gün|gun)\s*(?:vadeli|vade)?\b/ig, '').trim() || description
      if (!name && !sku) continue
      const termMatch = combined.match(/\b(\d{1,4})\s*(?:gün|gun)\s*(?:vadeli|vade)?\b/i)
      if (name) name = name.replace(/\b\d{1,4}\s*(?:gün|gun)\s*(?:vadeli|vade)?\b/ig, '').trim() || name
      const qty = Math.max(0, Math.round(num(r.qty.join(' '))))
      const cost = num(r.cost.join(' '))
      all.push({ name: name || sku, sku, description, term_days: termMatch ? Number(termMatch[1]) : null, qty, cost, line_total: qty * cost })
    }
  }

  let noteNo = (text.match(/\b[A-Z0-9]{3}20\d{2}\d{9}\b/) || [])[0] || ''
  if (!noteNo) noteNo = ((text.match(/(?:irsaliye|fatura|belge)\s*(?:no|numarası)\s*[:：]?\s*([A-Za-z0-9\-/]{4,24})/i) || [])[1]) || ''
  let date = ''
  const dm = text.match(/(?:tarih[iı]?|düzenleme tarihi)\s*[:：]?\s*(\d{2})[./-](\d{2})[./-](\d{4})/i) || text.match(/(\d{2})[./-](\d{2})[./-](20\d{2})/)
  if (dm) date = `${dm[3]}-${dm[2]}-${dm[1]}`
  return { meta: { noteNo, date, supplier }, items: all, raw: text }
}

export async function readPdfIrsaliye(file) {
  const mod = await import('pdfjs-dist')
  const lib = mod.getDocument ? mod : mod.default
  const worker = await import('pdfjs-dist/build/pdf.worker.min.js?url')
  lib.GlobalWorkerOptions.workerSrc = worker.default
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const pages = []
  for (let p = 1; p <= doc.numPages; p++) {
    const c = await (await doc.getPage(p)).getTextContent()
    pages.push(c.items.map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width || 0 })))
  }
  if (!pages.some((pg) => pg.some((i) => i.str.trim()))) throw new Error('PDF içinde okunabilir metin yok (taranmış görüntü olabilir). XML dosyasını kullanın.')
  return parseItems(pages)
}
