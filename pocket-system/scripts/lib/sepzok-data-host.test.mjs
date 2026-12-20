import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import {
  assertInsideRoot,
  createPocketDataStore,
  handlePocketDataRpc,
  resolvePocketDataDir,
} from './sepzok-data-host.mjs'

const dirs = []

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function tmp() {
  const dir = mkdtempSync(join(tmpdir(), 'sepzok-data-'))
  dirs.push(dir)
  return dir
}

describe('sepzok-data host', () => {
  it('uses SEPZOK_DATA_DIR and ignores older env keys', () => {
    const sepzok = join(tmp(), 'sepzok-override')
    const older = join(tmp(), 'older-override')
    const home = tmp()
    assert.equal(resolvePocketDataDir({ SEPZOK_DATA_DIR: sepzok }, home), sepzok)
    const ignored = resolvePocketDataDir(
      { ZAOGET_DATA_DIR: older, POCKET_DATA_DIR: older },
      home,
    )
    assert.notEqual(ignored, older)
    assert.equal(ignored, resolvePocketDataDir({}, home))
  })

  it('Darwin web default is Application Support even when the home leaf exists', () => {
    const home = tmp()
    const leaf = join(home, '.sepzok', 'sepzok-data')
    mkdirSync(leaf, { recursive: true })
    const resolved = resolvePocketDataDir({}, home)
    if (process.platform === 'darwin') {
      assert.equal(
        resolved,
        join(home, 'Library', 'Application Support', 'sepzok-data'),
      )
      assert.equal(existsSync(resolved), false)
    } else {
      assert.equal(resolved, leaf)
    }
  })

  it('returns the single home leaf without creating it when not on Darwin', () => {
    const home = tmp()
    const leaf = join(home, '.sepzok', 'sepzok-data')
    const resolved = resolvePocketDataDir({}, home)
    if (process.platform === 'darwin') {
      assert.equal(
        resolved,
        join(home, 'Library', 'Application Support', 'sepzok-data'),
      )
    } else {
      assert.equal(resolved, leaf)
      assert.equal(existsSync(leaf), false)
    }
  })

  it('an empty home parent does not change the default leaf', () => {
    const home = tmp()
    mkdirSync(join(home, '.sepzok'), { recursive: true })
    const resolved = resolvePocketDataDir({}, home)
    if (process.platform === 'darwin') {
      assert.equal(
        resolved,
        join(home, 'Library', 'Application Support', 'sepzok-data'),
      )
    } else {
      assert.equal(resolved, join(home, '.sepzok', 'sepzok-data'))
      assert.equal(existsSync(resolved), false)
    }
  })

  it('rejects traversal', () => {
    const root = tmp()
    assert.throws(() => assertInsideRoot(root, '../x'), /invalid durable path/)
    assert.throws(() => assertInsideRoot(root, 'apps/../secret'), /invalid durable path/)
    assert.throws(
      () => handlePocketDataRpc(createPocketDataStore(root), { method: 'stat', path: '..' }),
      /invalid durable path/,
    )
  })

  it('writes and reads app files on disk', () => {
    const root = tmp()
    const store = createPocketDataStore(root)
    handlePocketDataRpc(store, { method: 'writeBegin', path: 'apps/a1/files/index.html' })
    handlePocketDataRpc(store, {
      method: 'writeChunk',
      path: 'apps/a1/files/index.html',
      b64: Buffer.from('<p>one</p>').toString('base64'),
    })
    handlePocketDataRpc(store, { method: 'writeEnd', path: 'apps/a1/files/index.html' })
    assert.equal(
      readFileSync(join(root, 'apps/a1/files/index.html'), 'utf8'),
      '<p>one</p>',
    )
    const chunk = handlePocketDataRpc(store, {
      method: 'readChunk',
      path: 'apps/a1/files/index.html',
      offset: 0,
      max: 180000,
    })
    assert.equal(Buffer.from(chunk.b64, 'base64').toString('utf8'), '<p>one</p>')
    handlePocketDataRpc(store, { method: 'writeBegin', path: 'apps/b2/files/main.js' })
    handlePocketDataRpc(store, {
      method: 'writeChunk',
      path: 'apps/b2/files/main.js',
      b64: Buffer.from('console.log(1)').toString('base64'),
    })
    handlePocketDataRpc(store, { method: 'writeEnd', path: 'apps/b2/files/main.js' })
    assert.equal(readFileSync(join(root, 'apps/b2/files/main.js'), 'utf8'), 'console.log(1)')
  })

  it('registers an empty app via createApp', () => {
    const root = tmp()
    const store = createPocketDataStore(root)
    const created = handlePocketDataRpc(store, { method: 'createApp', name: '番茄钟' })
    assert.equal(created.name, '番茄钟')
    assert.ok(created.id)
    assert.equal(
      readFileSync(join(root, created.filesRel, 'index.html'), 'utf8').includes(
        'data-pocket-empty-starter',
      ),
      true,
    )
    assert.throws(
      () => handlePocketDataRpc(store, { method: 'createApp', name: '  ' }),
      /名称不能为空/,
    )
  })

  it('createApp writes under workspaces/{applied} after partition', () => {
    const root = tmp()
    writeFileSync(
      join(root, 'workspace.json'),
      JSON.stringify({ applied: 'anonymous', boundCloud: false }),
    )
    const store = createPocketDataStore(root)
    const created = handlePocketDataRpc(store, { method: 'createApp', name: '番茄钟' })
    assert.equal(
      created.root.endsWith(`${join('workspaces', 'anonymous')}`) ||
        created.root.includes(`${join('workspaces', 'anonymous')}`),
      true,
    )
    assert.ok(
      existsSync(join(root, 'workspaces', 'anonymous', 'apps', created.id, 'meta.json')),
    )
    assert.equal(existsSync(join(root, 'apps')), false)
  })

  it('keeps distinct write sessions for unique tmp suffixes', () => {
    const root = tmp()
    const store = createPocketDataStore(root)
    handlePocketDataRpc(store, { method: 'writeBegin', path: 'note.txt.1-aa.tmp' })
    handlePocketDataRpc(store, { method: 'writeBegin', path: 'note.txt.2-bb.tmp' })
    handlePocketDataRpc(store, {
      method: 'writeChunk',
      path: 'note.txt.1-aa.tmp',
      b64: Buffer.from('alpha').toString('base64'),
    })
    handlePocketDataRpc(store, {
      method: 'writeChunk',
      path: 'note.txt.2-bb.tmp',
      b64: Buffer.from('beta').toString('base64'),
    })
    handlePocketDataRpc(store, { method: 'writeEnd', path: 'note.txt.1-aa.tmp' })
    handlePocketDataRpc(store, { method: 'writeEnd', path: 'note.txt.2-bb.tmp' })
    assert.equal(readFileSync(join(root, 'note.txt.1-aa.tmp'), 'utf8'), 'alpha')
    assert.equal(readFileSync(join(root, 'note.txt.2-bb.tmp'), 'utf8'), 'beta')
  })

  it('does not invent files from outside the tree', () => {
    const root = tmp()
    writeFileSync(join(root, '..', 'outside.txt'), 'nope')
    const store = createPocketDataStore(root)
    assert.equal(store.stat('outside.txt').missing, true)
  })

  it('renames a file over an existing dest without deleting dest first', () => {
    const root = tmp()
    const store = createPocketDataStore(root)
    writeFileSync(join(root, 'index.json'), '{"apps":[{"id":"keep"}]}')
    writeFileSync(join(root, 'index.json.tmp'), '{"apps":[{"id":"keep"},{"id":"next"}]}')
    handlePocketDataRpc(store, {
      method: 'rename',
      from: 'index.json.tmp',
      to: 'index.json',
    })
    assert.equal(
      readFileSync(join(root, 'index.json'), 'utf8'),
      '{"apps":[{"id":"keep"},{"id":"next"}]}',
    )
    assert.equal(existsSync(join(root, 'index.json.tmp')), false)
  })

  it('listAppMetas returns slim metas in one shot', () => {
    const root = tmp()
    const store = createPocketDataStore(root)
    mkdirSync(join(root, 'apps', 'a'), { recursive: true })
    mkdirSync(join(root, 'apps', 'b'), { recursive: true })
    writeFileSync(
      join(root, 'apps', 'a', 'meta.json'),
      JSON.stringify({
        id: 'a',
        name: '甲',
        files: { 'index.html': 'x' },
        messages: [{ id: 'm' }],
        restorePoint: { createdAt: 1 },
        conversation: { preview: 'hi', at: 2 },
        quickActions: [{ id: 'add', label: '加一条' }],
        ports: [{ id: 'inbox', direction: 'input', payloadType: 'text' }],
      }),
    )
    writeFileSync(
      join(root, 'apps', 'b', 'meta.json'),
      JSON.stringify({ id: 'b', name: '乙' }),
    )
    const body = handlePocketDataRpc(store, {
      method: 'listAppMetas',
      path: 'apps',
    })
    assert.equal(body.metas.length, 2)
    assert.equal(body.metas[0].id, 'a')
    assert.equal(body.metas[0].files, undefined)
    assert.equal(body.metas[0].restorePoint, undefined)
    assert.equal(body.metas[0].conversation.preview, 'hi')
    assert.equal(body.metas[0].quickActions[0].id, 'add')
    assert.equal(body.metas[0].ports[0].id, 'inbox')
  })
})

it('commits once across independent host instances and leaves the winner intact',()=>{
  const root=tmp()
  const dir='apps/example/db/'
  mkdirSync(join(root,dir),{recursive:true})
  const head=dir+'meta.json'
  const a=createPocketDataStore(root)
  const b=createPocketDataStore(root)
  writeFileSync(join(root,dir,'a.tmp'),'first')
  writeFileSync(join(root,dir,'b.tmp'),'stale')
  assert.equal(a.commitHead(dir+'a.tmp',head,null),true)
  assert.equal(b.commitHead(dir+'b.tmp',head,null),false)
  assert.equal(readFileSync(join(root,head),'utf8'),'first')
  assert.equal(b.commitHead(dir+'b.tmp',head,'first'),true)
})
