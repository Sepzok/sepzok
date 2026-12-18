import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const shared = join(root, 'src/lib/presets/webgl-shared')
const json = value => JSON.stringify(value, null, 2) + '\n'
export const digest = data => createHash('sha256').update(data).digest('hex')
export const core = {
  'textures-core': ['starterAssets.js'],
  'sfx-core': ['sfxAssets.js'],
  'character-kit': ['GLTFLoader.js', 'characterEmbeds.generated.js', 'characterKit.js'],
  'actor2d-core': ['actor2dSample.generated.js', 'actor2dPose.js', 'actor2dCore.js'],
  'props-kit': ['propsKit.js'],
  'env-kit': ['envKit.js'],
  'enemy-kit': ['enemyKit.js'],
  'bgm-kit': ['bgmKit.js'],
}
export function coreBody(id) {
  return core[id].map(name => readFileSync(join(shared, name), 'utf8')).join('\n')
}
export function verify(meta, body) {
  if (Buffer.byteLength(body) !== meta.bytes || digest(body) !== meta.sha256) {
    throw new Error('Asset size or SHA-256 mismatch: ' + meta.id)
  }
}

function run([command, id, directory]) {
  const plugins = JSON.parse(readFileSync(join(root, 'asset-plugins/catalog.json'), 'utf8'))
  const catalogPath = join(root, 'src/lib/assetKits/installed.json')
  const catalog = JSON.parse(readFileSync(join(root, 'public/asset-kits/catalog.json'), 'utf8'))
  const installed = JSON.parse(readFileSync(catalogPath, 'utf8'))
  const base = catalog.modules.filter(m => Object.hasOwn(core, m.id))
  if (new Set(base.map(m => m.id)).size !== 8 || base.length !== 8) throw new Error('Invalid core catalog')
  for (const m of base) verify(m, coreBody(m.id))
  const active = new Set(installed.map(m => m.id))
  const selected = plugins.find(m => m.id === id)
  const target = m => join(root, 'public/asset-plugins', m.sha256 + '.txt')
  if (command === 'list') {
    for (const m of plugins) console.log(m.id, active.has(m.id) ? 'installed' : 'available', m.bytes)
    return
  }
  if (command !== 'check' && (!selected || !['install', 'remove'].includes(command))) {
    throw new Error('Use list, check, install <id> <pack-directory>, or remove <id>')
  }
  let bytes
  if (command === 'install') {
    const manifest = JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'))
    if (manifest.id !== id || manifest.sha256 !== selected.sha256 || manifest.bytes !== selected.bytes) {
      throw new Error('Unexpected asset plugin manifest')
    }
    bytes = readFileSync(join(directory, 'body.js'))
    verify(selected, bytes)
    active.add(id)
  }
  if (command === 'remove') active.delete(id)
  const enabled = plugins.filter(m => active.has(m.id))
  for (const m of enabled) verify(m, m === selected && bytes ? bytes : readFileSync(target(m)))
  const next = enabled
  if (command === 'check') {
    if (JSON.stringify(next) !== JSON.stringify(installed)) throw new Error('Unexpected asset metadata')
    console.log('Verified 8 core modules and ' + enabled.length + ' installed asset plugins')
    return
  }
  if (bytes) {
    mkdirSync(join(root, 'public/asset-plugins'), { recursive: true })
    const file = target(selected)
    writeFileSync(file + '.tmp', bytes, { flag: 'wx' })
    renameSync(file + '.tmp', file)
  }
  writeFileSync(catalogPath + '.tmp', json(next), { flag: 'wx' })
  renameSync(catalogPath + '.tmp', catalogPath)
  if (command === 'remove') rmSync(target(selected), { force: true })
  console.log(command, id, '— rebuild to apply')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) run(process.argv.slice(2))
