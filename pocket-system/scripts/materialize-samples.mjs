import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { digest } from './asset-plugins.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const samples = join(root, 'vendor/sepzok-samples')
export function materialize(row) {
  if (basename(row.file) !== row.file) throw new Error('Invalid sample name')
  const raw = readFileSync(join(samples, row.file), 'utf8')
  if (digest(raw) !== row.sha256) throw new Error('Sample checksum mismatch: ' + row.id)
  if (!row.file.endsWith('.recipe.json')) return raw
  const { pack, shared } = JSON.parse(raw)
  for (const [path, names] of Object.entries(shared)) {
    if (!Object.hasOwn(pack.app.files, path) || pack.app.files[path] !== null) throw new Error('Bad sample slot ' + path)
    pack.app.files[path] = names.map(name => {
      if (!/^[\w.-]+\.js$/.test(name)) throw new Error('Invalid sample dependency')
      const body = readFileSync(join(root, 'src/lib/presets/webgl-shared', name), 'utf8')
      // Keep the schema expected by both original 2D actor samples.
      return name.startsWith('actor2d') ? body.replaceAll('Sepzok 2D Actor', 'Pocket 2D Actor')
        .replaceAll('sepzap-2d-actor', 'pocket-2d-actor') : body
    }).join('\n')
  }
  const result = JSON.stringify(pack) + '\n'
  if (digest(result) !== row.appSha256) throw new Error('Inconsistent shared assets: ' + row.id)
  return result
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2]
  if (!out) throw new Error('Specify a new output directory')
  mkdirSync(out)
  const catalog = JSON.parse(readFileSync(join(samples, 'catalog.json'), 'utf8'))
  for (const row of catalog.apps) {
    if (!row.file) continue
    const body = materialize(row)
    row.file = row.file.replace(/\.recipe\.json$/, '.sepzok.json')
    row.sha256 = digest(body)
    delete row.appSha256
    writeFileSync(join(out, row.file), body, { flag: 'wx' })
  }
  writeFileSync(join(out, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n', { flag: 'wx' })
}
