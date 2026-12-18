import { createHash } from 'node:crypto'

export function stampShowcase(catalogText, sampleText) {
  const catalog = JSON.parse(catalogText)
  const rows = catalog.apps.filter(row => row.id === 'webgl-asset-showcase')
  if (rows.length !== 1 || rows[0].file !== 'webgl-asset-showcase.sepzok.json') {
    throw new Error('Expected one asset showcase in the sample catalog')
  }
  rows[0].sha256 = createHash('sha256').update(sampleText).digest('hex')
  return JSON.stringify(catalog, null, 2) + '\n'
}
