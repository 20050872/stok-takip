const compact = (value) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleUpperCase('tr-TR')
  .replace(/[^A-Z0-9]/g, '')

const modelTokens = (value) => (String(value ?? '').toLocaleUpperCase('tr-TR').match(/[A-Z0-9]{10,}/g) || [])
  .filter(token => /[A-Z]/.test(token) && /\d/.test(token))

const wordTokens = (value) => new Set(
  String(value ?? '').toLocaleUpperCase('tr-TR')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^A-Z0-9]+/).filter(Boolean)
)

export function findExistingProduct(item, products = []) {
  const itemSku = compact(item?.sku)
  if (itemSku) {
    const bySku = products.find(product => compact(product.sku) === itemSku)
    if (bySku) return bySku
  }

  const itemName = compact(item?.name)
  if (itemName) {
    const byName = products.find(product => compact(product.name) === itemName)
    if (byName) return byName
  }

  const wantedTokens = new Set([
    ...modelTokens(item?.sku),
    ...modelTokens(item?.name),
    ...modelTokens(item?.description)
  ])
  if (wantedTokens.size) {
    const matches = products.filter(product => {
      const productTokens = new Set([
        ...modelTokens(product?.sku),
        ...modelTokens(product?.name)
      ])
      return [...wantedTokens].some(token => productTokens.has(token))
    })
    if (matches.length === 1) return matches[0]
  }

  // Bazı eski ürün kartlarında sadece kısa ürün adı kayıtlıdır (örn. "A 100 B ARCELIK").
  // Daha uzun irsaliye tanımı bu kartın tüm ayırt edici kelimelerini içeriyorsa,
  // ancak tek bir aday varsa aynı ürün kabul edilir.
  const wantedWords = wordTokens([item?.name, item?.description, item?.sku].filter(Boolean).join(' '))
  const subsetMatches = products.filter(product => {
    const existingWords = wordTokens([product?.name, product?.sku].filter(Boolean).join(' '))
    return existingWords.size >= 3 && [...existingWords].every(word => wantedWords.has(word))
  })
  return subsetMatches.length === 1 ? subsetMatches[0] : null
}
