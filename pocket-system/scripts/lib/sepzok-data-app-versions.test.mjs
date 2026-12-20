import assert from 'node:assert/strict'
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { createEmptyAppAtRoot } from './sepzok-data-app-create.mjs'
import {
  commitVersionAtRoot,
  listVersionsAtRoot,
  parseVersionCliArgs,
  restoreVersionAtRoot,
} from './sepzok-data-app-versions.mjs'

const dirs = []

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function tmp() {
  const dir = mkdtempSync(join(tmpdir(), 'sepzok-versions-'))
  dirs.push(dir)
  return dir
}

describe('sepzok-data app versions', () => {
  it('parses list/commit/restore argv', () => {
    assert.equal(parseVersionCliArgs(['list', '--app', 'a1']).cmd, 'list')
    assert.equal(
      parseVersionCliArgs(['commit', '--app', 'a1', '--label', '第一版']).label,
      '第一版',
    )
    assert.equal(
      parseVersionCliArgs(['restore', '--app', 'a1', '--version', 'v-1']).versionId,
      'v-1',
    )
    assert.equal(parseVersionCliArgs(['commit']).ok, false)
    assert.equal(parseVersionCliArgs(['restore', '--app', 'a1']).ok, false)
  })

  it('commits, lists, and restores on the Studio versions disk layout', async () => {
    const root = tmp()
    const created = createEmptyAppAtRoot(root, { name: '版本测试' })
    const appId = created.id
    const filesDir = join(root, created.filesRel)

    const first = await commitVersionAtRoot({
      root,
      appId,
      label: '空壳',
      now: 1_700_000_000_000,
    })
    assert.equal(first.ok, true)
    assert.ok(first.version?.id)
    assert.equal(first.version.label, '空壳')
    assert.ok(
      existsSync(join(root, 'apps', appId, 'versions', 'index.json')),
    )
    assert.ok(
      existsSync(
        join(root, 'apps', appId, 'versions', `${first.version.id}.json`),
      ),
    )

    writeFileSync(
      join(filesDir, 'main.js'),
      "var el = document.getElementById('app');\nel.textContent = '第二版';\n",
    )
    const second = await commitVersionAtRoot({
      root,
      appId,
      label: '第二版',
      now: 1_700_000_000_100,
    })
    assert.ok(second.version?.id)
    assert.notEqual(second.version.id, first.version.id)

    const listed = await listVersionsAtRoot({ root, appId })
    assert.equal(listed.versions.length, 2)
    assert.equal(listed.versions[0].id, second.version.id)
    assert.equal(listed.versions[1].id, first.version.id)

    const restored = await restoreVersionAtRoot({
      root,
      appId,
      versionId: first.version.id,
      now: 1_700_000_000_200,
    })
    assert.equal(restored.ok, true)
    const main = readFileSync(join(filesDir, 'main.js'), 'utf8')
    assert.match(main, /Sepzok app ready/)
    assert.doesNotMatch(main, /第二版/)
  })
})

it('checks the live schema before rollback and preserves a cleared record declaration', async () => {
  const root = tmp()
  const created = createEmptyAppAtRoot(root, { name: '版本记录' })
  const appId = created.id
  const dir = join(root, 'apps', appId)
  const metaFile = join(dir, 'meta.json')
  const schema = join(root, created.filesRel, 'db-schema.json')
  const meta = JSON.parse(readFileSync(metaFile, 'utf8'))
  writeFileSync(metaFile, JSON.stringify({ ...meta, recordContractVersion: 1,
    recordDeclaration: 'cleared', requestedCapabilities: [] }))
  writeFileSync(schema, JSON.stringify({ version: 1, collections: {} }))
  const saved = await commitVersionAtRoot({ root, appId })
  const restore = () => restoreVersionAtRoot({ root, appId, versionId: saved.version.id })
  mkdirSync(join(dir, 'db'), { recursive: true })
  const head = join(dir, 'db', 'meta.json')
  writeFileSync(head, JSON.stringify({ schemaVersion: 2 }))
  writeFileSync(schema, JSON.stringify({ version: 2, collections: {} }))
  writeFileSync(metaFile, JSON.stringify({ ...meta, recordDeclaration: 'managed' }))
  await assert.rejects(restore(), { code: 'store_schema_mismatch' })
  assert.equal(JSON.parse(readFileSync(schema, 'utf8')).version, 2)
  writeFileSync(head, JSON.stringify({ schemaVersion: 1 }))
  await restore()
  const written = JSON.parse(readFileSync(metaFile, 'utf8'))
  assert.equal(written.recordContractVersion, 1)
  assert.equal(written.recordDeclaration, 'cleared')
  assert.deepEqual(written.requestedCapabilities, [])
})

it('restores session-only settings and clears v1 when a pre-v1 checkpoint has no settings', async () => {
  const root = tmp()
  const { id: appId } = createEmptyAppAtRoot(root, { name: '空间记录' })
  const dir = join(root, 'apps', appId)
  const path = join(dir, 'meta.json')
  const meta = JSON.parse(readFileSync(path, 'utf8'))
  const capabilities = [{ connectionId: 'sepzok-session', capabilities: ['session_data'] }]
  writeFileSync(path, JSON.stringify({ ...meta, requestedCapabilities: capabilities }))
  const saved = await commitVersionAtRoot({ root, appId })
  const versionId = saved.version.id
  const sidecar = join(dir, 'versions', versionId + '.json')
  const record = JSON.parse(readFileSync(sidecar, 'utf8'))
  assert.deepEqual(record.recordSettings.requestedCapabilities, capabilities)
  delete record.recordSettings
  writeFileSync(sidecar, JSON.stringify(record))
  writeFileSync(path, JSON.stringify({ ...meta, recordContractVersion: 1, requestedCapabilities: capabilities }))
  await restoreVersionAtRoot({ root, appId, versionId })
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).recordContractVersion, undefined)
})
