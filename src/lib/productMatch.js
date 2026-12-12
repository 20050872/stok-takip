const compact = (value) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleUpperCase('tr-TR')
  .replace(/[^A-Z0-9]/g, '')

const modelTokens = (value) => (String(value ?? '').toLocaleUpperCase('tr-TR').match(/[A-Z0-9]{10,}/g) || [])
  .filter(token => /[A-Z]/.test(token) && /\d/.test(token))

export function findExistingProduct(item, products = []) {
  const itemSku = compact(item?.sku)
  if (itemSku) {
    const bySku = products.find(product => compact(product.sku) === itemSku)
    if (bySku) return bySku
  }

  const byName = products.find(product => compact(product.name) === compact(item?.name))
  if (byName && item?.name) return byName

  const wantedTokens = new Set([
    ...modelTokens(item?.sku),
    ...modelTokens(item?.name),
    ...modelTokens(item?.description)
  ])
  if (!wantedTokens.size) return null

  const matches = products.filter(product => {
    const productTokens = new Set([
      ...modelTokens(product?.sku),
      ...modelTokens(product?.name)
    ])
    return [...wantedTokens].some(token => productTokens.has(token))
  })
  return matches.length === 1 ? matches[0] : null
}
