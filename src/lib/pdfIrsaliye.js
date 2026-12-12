// @ts-nocheck
import { createWorker } from 'tesseract.js'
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
    else if (/malzeme\s*(numaras[ıi]|no)|stok\s*(kodu|no)|ürün\s*kodu|urun\s*kodu|product\s*code/.test(t) || t.includes('kod')) role = 'sku'
    else if (t.includes('birim fiyat') || t === 'fiyat') role = 'cost'
    else if (t.includes('tutar') || t.includes('iskonto') || t.includes('kdv') || t.includes('vergi')) role = 'amt'
    else if (/s[ıi]ra/.test(t)) role = 'idx'
    else if (/(açıklama|aciklama)/.test(t)) role = 'description'
    else if (/malzeme\s*tan[ıi]m[ıi]|(mal|hizmet|ürün|urun)/.test(t)) role = 'name'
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

function documentMeta(text, supplier = '') {
  let noteNo = (text.match(/\b[A-Z0-9]{3}20\d{2}\d{9}\b/) || [])[0] || ''
  if (!noteNo) noteNo = ((text.match(/(?:irsaliye|fatura|belge)\s*(?:no|numarası)\s*[:：]?\s*([A-Za-z0-9\-/]{4,24})/i) || [])[1]) || ''
  const dm = text.match(/(?:tarih[iı]?|düzenleme tarihi|sevk tarihi)\s*[:：]?\s*(\d{2})[./-](\d{2})[./-](\d{4})/i) || text.match(/(\d{2})[./-](\d{2})[./-](20\d{2})/)
  return { noteNo, date: dm ? `${dm[3]}-${dm[2]}-${dm[1]}` : '', supplier }
}

// Arçelik e-İrsaliye gibi malzeme numarası / tanımı / miktar sütunlu tabloları
// metin koordinatlarından okur. Satırdaki 8-14 haneli malzeme numarası SKU kabul edilir.
function parseMaterialRows(pages, rawOverride = '') {
  const pageLines = pages.map(page => toLines(page))
  const allLines = pageLines.flat()
  const text = rawOverride || allLines.map(line => line.text).join('\n')
  const headerIndex = allLines.findIndex(line =>
    /miktar/i.test(line.text) && /malzeme|ürün|urun/i.test(line.text)
  )
  const supplierLine = allLines.slice(0, headerIndex >= 0 ? headerIndex : allLines.length)
    .find(line => /(A\.?\s?Ş\.?|LTD|ŞTİ|STİ|SAN\.|TİC\.|TIC\.|LİMİTED|LIMITED|ANONİM)/i.test(line.text))
  const supplier = supplierLine
    ? supplierLine.items.map(item => item.str).join(' ').replace(/\s+/g, ' ').trim()
    : ''
  const header = headerIndex >= 0 ? classify(headerCells(allLines[headerIndex])) : []
  const qtyColumn = header.find(column => column.role === 'qty')
  const skuColumn = header.find(column => column.role === 'sku')
  const items = []
  let lastItem = null

  const bodyLines = headerIndex >= 0 ? allLines.slice(headerIndex + 1) : allLines
  for (const line of bodyLines) {
    if (STOP.test(line.text.trim())) break
    const codeItem = line.items.find(item => /^\d{8,14}$/.test(item.str.trim()))
    if (codeItem) {
      const numericItems = line.items.filter(item =>
        item !== codeItem && /^\d{1,6}(?:[,.]\d+)?$/.test(item.str.trim())
      )
      let qtyItem = qtyColumn
        ? numericItems.filter(item => item.x >= qtyColumn.x - 25).sort((a, b) => b.x - a.x)[0]
        : numericItems.sort((a, b) => b.x - a.x)[0]
      if (!qtyItem && numericItems.length) qtyItem = numericItems[numericItems.length - 1]
      const qty = qtyItem ? Math.max(0, Math.round(num(qtyItem.str))) : 0
      if (qty <= 0) continue

      const nameParts = line.items
        .filter(item => item !== codeItem && item !== qtyItem &&
          item.x > codeItem.x + codeItem.w - 1 &&
          (!qtyItem || item.x < qtyItem.x))
        .sort((a, b) => a.x - b.x)
        .map(item => item.str.trim())
        .filter(Boolean)
      const name = nameParts.join(' ').replace(/\s+/g, ' ').trim()
      if (!name) continue
      const termMatch = name.match(/\b(\d{1,4})\s*(?:gün|gun)\s*(?:vadeli|vade)?\b/i)
      const cleanName = name.replace(/\b\d{1,4}\s*(?:gün|gun)\s*(?:vadeli|vade)?\b/ig, '').trim() || name
      lastItem = {
        name: cleanName, sku: codeItem.str.trim(), description: name,
        term_days: termMatch ? Number(termMatch[1]) : null,
        qty, cost: 0, price: 0, line_total: 0, _y: line.y
      }
      items.push(lastItem)
      continue
    }

    // Uzun ürün tanımları bir sonraki PDF metin satırına taşmışsa aynı satıra ekle.
    if (lastItem && qtyColumn) {
      const continuation = line.items
        .filter(item => item.x > (skuColumn?.x || 0) && item.x < qtyColumn.x && !/^\d{8,14}$/.test(item.str.trim()))
        .map(item => item.str.trim()).filter(Boolean).join(' ')
      if (continuation && items.length && Math.abs(line.y - (lastItem._y || line.y)) <= 14) {
        lastItem.name = (lastItem.name + ' ' + continuation).trim()
        lastItem.description = lastItem.name
      }
    }
    if (lastItem) lastItem._y = line.y
  }

  for (const item of items) delete item._y
  return items.length ? { meta: documentMeta(text, supplier), items, raw: text, tableUsed: true } : null
}

export function parseItems(pages) {
  const structured = parseMaterialRows(pages)
  if (structured) return structured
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
        const code = combined.match(/\b(\d{4,6}[-\s]+[A-Z]{1,5}(?:[-\s]+[A-Z0-9]{1,4})?)\b/i)
        if (code) {
          sku = code[1].replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim()
          if (!name) name = combined.replace(code[1], '').trim()
          else name = name.replace(code[1], '').trim()
        }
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

function parseOcrText(raw, ocrWords = []) {
  const structured = ocrWords.length ? parseMaterialRows([ocrWords], raw) : null
  if (structured) return { ...structured, ocrUsed: true }
  const lines = raw.split(/\r?\n/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const all = []
  const codeRe = /\b\d{4,6}[-\s]+[A-Z]{1,5}(?:[-\s]+[A-Z0-9]{1,4})?\b/i
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const materialCode = line.match(/\b(\d{8,14})\b/)
    if (materialCode) {
      const qtyMatch = line.match(/\b(\d{1,5}(?:[.,]\d+)?)\s*(?:adet|ad\.?|pcs)\b/i)
      const fallbackQty = !qtyMatch ? (line.match(/\b(\d{1,5}[.,]\d+)\s*$/) || [])[1] : null
      const qtyText = qtyMatch?.[1] || fallbackQty
      const qty = qtyText ? Math.max(0, Math.round(num(qtyText))) : 0
      if (qty > 0) {
        const name = line
          .replace(/^\s*\d{1,3}\s+/, '')
          .replace(materialCode[0], '')
          .replace(qtyMatch?.[0] || fallbackQty || '', '')
          .replace(/\b(?:adet|ad\.?|pcs)\b/ig, '')
          .replace(/\s+/g, ' ').trim()
        if (name) {
          const term = name.match(/\b(\d{1,4})\s*(?:gün|gun)\s*(?:vadeli|vade)?\b/i)
          all.push({ name, sku: materialCode[1], description: name, term_days: term ? Number(term[1]) : null, qty, cost: 0, price: 0, line_total: 0, ocr: true })
          continue
        }
      }
    }
    const cm = line.match(codeRe)
    if (!cm) continue
    const code = cm[0].replace(/[-_]+/g, ' ').toLocaleUpperCase('tr-TR').replace(/\s+/g, ' ').trim()
    const context = [line, lines[i + 1] || '', lines[i + 2] || ''].join(' ')
    const tail = line.slice((cm.index || 0) + cm[0].length).replace(/^[|:–—-]\s*/, '').trim()
    const term = context.match(/\b(\d{1,4})\s*(?:gün|gun)\s*(?:vadeli|vade)?\b/i)
    const tailNumbers = tail.match(/\d[\d.,]*/g) || []
    let qty = 0
    const explicitQty = context.match(/\b(\d{1,4})\s*(?:adet|ad\.?|pcs)\b/i)
    if (explicitQty) qty = Number(explicitQty[1])
    else {
      const possible = tailNumbers.map(num).filter((n) => Number.isInteger(n) && n > 0 && n <= 999)
      if (possible.length && tailNumbers.length > 1 && !(possible.length === 1 && /\bkg\b/i.test(tail))) qty = possible[possible.length - 1]
    }
    const amounts = tailNumbers.map(num).filter((n) => n >= 100)
    const cost = amounts.length ? amounts[0] : 0
    const description = context.trim()
    const name = tail.replace(/\b\d{1,4}\s*(?:gün|gun)\s*(?:vadeli|vade)?\b/ig, '').replace(/\b\d[\d.,]*\b/g, '').trim() || code
    all.push({ name, sku: code, description, term_days: term ? Number(term[1]) : null, qty, cost, line_total: qty * cost, ocr: true })
  }
  const noteNo = (raw.match(/(?:irsaliye|fatura|belge)\s*(?:no|numarası)\s*[:：]?\s*([A-Za-z0-9/-]{4,24})/i) || [])[1] || ''
  const dm = raw.match(/(?:tarih[iı]?|düzenleme tarihi)?\s*[:：]?\s*(\d{2})[./-](\d{2})[./-](20\d{2})/i)
  return { meta: { noteNo, date: dm ? dm[3] + '-' + dm[2] + '-' + dm[1] : '', supplier: '' }, items: all, raw, ocrUsed: true }
}

export async function readPdfIrsaliye(file, onProgress = () => {}) {
  const mod = await import('pdfjs-dist')
  const lib = mod.getDocument ? mod : mod.default
  const workerUrl = await import('pdfjs-dist/build/pdf.worker.min.js?url')
  lib.GlobalWorkerOptions.workerSrc = workerUrl.default
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const pages = []
  const pageObjects = []
  let textCount = 0
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    pageObjects.push(page)
    const content = await page.getTextContent()
    const items = content.items.map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width || 0 }))
    textCount += items.reduce((n, i) => n + i.str.trim().length, 0)
    pages.push(items)
  }
  if (textCount >= 60) {
    const parsed = parseItems(pages)
    if (parsed.items.length) return parsed
  }
  onProgress('PDF taranmış görüntü olarak algılandı. OCR başlatılıyor…')
  const ocrWorker = await createWorker('tur+eng', 1, {
    logger: (m) => { if (m.status === 'recognizing text') onProgress('OCR okunuyor: %' + Math.round((m.progress || 0) * 100)) },
    workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js',
    corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.1',
    langPath: 'https://tessdata.projectnaptha.com/4.0.0'
  })
  try {
    const ocrPages = []
    const ocrWordPages = []
    for (let i = 0; i < pageObjects.length; i++) {
      const page = pageObjects[i]
      const viewport = page.getViewport({ scale: 2 })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      const context = canvas.getContext('2d')
      await page.render({ canvasContext: context, viewport }).promise
      const result = await ocrWorker.recognize(canvas)
      ocrPages.push(result.data.text || '')
      ocrWordPages.push((result.data.words || []).filter(word => word.text && (word.confidence == null || word.confidence >= 35)).map(word => ({
        str: word.text, x: word.bbox.x0, y: -word.bbox.y0, w: word.bbox.x1 - word.bbox.x0
      })))
      onProgress('Sayfa ' + (i + 1) + '/' + pageObjects.length + ' OCR tamamlandı')
    }
    const rawOcr = ocrPages.join('\n')
    const structuredOcr = parseMaterialRows(ocrWordPages, rawOcr)
    const result = structuredOcr
      ? { ...structuredOcr, ocrUsed: true }
      : parseOcrText(rawOcr, ocrWordPages.flat())
    if (!result.items.length) throw new Error('Taranmış PDF okundu ancak malzeme numarası ve miktar içeren ürün satırı bulunamadı. PDF netliğini kontrol edin.')
    return result
  } finally {
    await ocrWorker.terminate()
  }
}

export async function readXmlIrsaliye(file) {
  const raw = await file.text()
  const doc = new DOMParser().parseFromString(raw, 'application/xml')
  if (doc.querySelector('parsererror')) throw new Error('XML dosyası geçerli bir e-Fatura / e-İrsaliye belgesi değil.')
  const nodes = Array.from(doc.getElementsByTagName('*'))
  const byLocal = (root, name) => Array.from(root.getElementsByTagName('*')).find((n) => n.localName === name)?.textContent?.trim() || ''
  const lineNodes = nodes.filter((n) => n.localName === 'InvoiceLine' || n.localName === 'DespatchLine')
  const items = lineNodes.map((line) => {
    const item = Array.from(line.getElementsByTagName('*')).find((n) => n.localName === 'Item') || line
    const name = byLocal(item, 'Name') || byLocal(item, 'Description')
    const description = byLocal(item, 'Description') || byLocal(line, 'Note')
    const sku = byLocal(item, 'ID') || byLocal(line, 'ID')
    const qtyText = byLocal(line, 'InvoicedQuantity') || byLocal(line, 'DeliveredQuantity') || byLocal(line, 'Quantity')
    const costText = byLocal(line, 'PriceAmount')
    const totalText = byLocal(line, 'LineExtensionAmount')
    const qty = Math.max(0, Math.round(num(qtyText)))
    const cost = num(costText)
    const context = [description, byLocal(line, 'Note'), byLocal(line, 'PaymentTerms')].join(' ')
    const term = context.match(/\b(\d{1,4})\s*(?:gün|gun)\s*(?:vadeli|vade)?\b/i)
    return { name: name || sku, sku, description: context.trim(), qty, cost, line_total: num(totalText) || qty * cost, term_days: term ? Number(term[1]) : null }
  }).filter((it) => it.name && it.qty > 0)
  const supplierNode = nodes.find((n) => n.localName === 'AccountingSupplierParty' || n.localName === 'DespatchSupplierParty')
  const supplier = supplierNode ? (byLocal(supplierNode, 'RegistrationName') || byLocal(supplierNode, 'Name')) : ''
  const noteNo = byLocal(doc, 'ID')
  const date = byLocal(doc, 'IssueDate')
  if (!items.length) throw new Error('XML içinde ürün satırı bulunamadı.')
  return { meta: { noteNo, date, supplier }, items, raw, xmlUsed: true }
}
