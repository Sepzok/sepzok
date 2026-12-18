import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  createEmptyAppAtRoot,
  inferCreateRoot,
  parseCreateAppCliArgs,
} from './sepzok-data-app-create.mjs'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const CREATE_SRC = join(SCRIPT_DIR, 'sepzok-data-app-create.mjs')

const dirs = []

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function tmp() {
  const dir = mkdtempSync(join(tmpdir(), 'pocket-create-mjs-'))
  dirs.push(dir)
  return dir
}

describe('parseCreateAppCliArgs (standalone)', () => {
  it('requires --name', () => {
    const parsed = parseCreateAppCliArgs([])
    assert.equal(parsed.ok, false)
    if (!parsed.ok) assert.match(parsed.error, /--name/)
  })

  it('accepts Chinese and English names', () => {
    assert.deepEqual(parseCreateAppCliArgs(['--name', '番茄钟']), {
      ok: true,
      name: '番茄钟',
    })
    assert.deepEqual(parseCreateAppCliArgs(['--name=Timer']), {
      ok: true,
      name: 'Timer',
    })
  })

  it('rejects --id, empty, and oversized names', () => {
    const forged = parseCreateAppCliArgs(['--name', '甲', '--id', 'forged'])
    assert.equal(forged.ok, false)
    if (!forged.ok) assert.match(forged.error, /--id/)
    assert.equal(parseCreateAppCliArgs(['--name', '  ']).ok, false)
    assert.equal(parseCreateAppCliArgs(['--name', 'x'.repeat(65)]).ok, false)
  })
})

describe('createEmptyAppAtRoot', () => {
  it('writes a registered starter and does not list mkdir-only folders', () => {
    const root = tmp()
    const zh = createEmptyAppAtRoot(root, { name: '番茄钟' })
    const en = createEmptyAppAtRoot(root, { name: 'Timer' })
    assert.notEqual(zh.id, en.id)
    mkdirSync(join(root, 'apps/forged/files'), { recursive: true })
    writeFileSync(join(root, 'apps/forged/files/index.html'), '<p>nope</p>')
    const index = JSON.parse(readFileSync(join(root, 'index.json'), 'utf8'))
    const ids = new Set(index.apps.map((row) => row.id))
    assert.deepEqual(ids, new Set([zh.id, en.id]))
    assert.ok(!ids.has('forged'))
    const html = readFileSync(join(root, zh.filesRel, 'index.html'), 'utf8')
    assert.match(html, /data-pocket-empty-starter/)
    assert.ok(existsSync(join(root, 'apps', zh.id, 'meta.json')))
    const meta = JSON.parse(
      readFileSync(join(root, 'apps', zh.id, 'meta.json'), 'utf8'),
    )
    assert.equal(meta.packageKey, `sepzok.user.${zh.id}`)
    assert.equal(meta.packageVersion, '1.0.0')
    assert.equal(meta.icon?.kind, 'catalog')
    assert.equal(meta.icon?.id, 'note')
  })

  it('rejects an empty name and writes nothing', () => {
    const root = tmp()
    assert.throws(() => createEmptyAppAtRoot(root, { name: '   ' }), /名称不能为空/)
    assert.equal(existsSync(join(root, 'index.json')), false)
  })
})

describe('copied create-app.mjs', () => {
  it('registers without importing repo src', () => {
    const root = tmp()
    const dest = join(root, 'create-app.mjs')
    writeFileSync(dest, readFileSync(CREATE_SRC))
    const src = readFileSync(dest, 'utf8')
    assert.match(src, /pocket-desktop-agent-kit: create-app/)
    assert.doesNotMatch(src, /from ['"][^'"]*src\//)
    const stdout = execFileSync(process.execPath, [dest, '--name', '番茄钟'], {
      encoding: 'utf8',
      cwd: root,
    })
    const out = JSON.parse(stdout)
    assert.equal(out.name, '番茄钟')
    assert.equal(out.root, realpathSync(root))
    assert.equal(out.dataRoot, realpathSync(root))
    assert.ok(existsSync(join(out.filesDir, 'index.html')))
    assert.equal(inferCreateRoot(pathToFileURL(dest).href), realpathSync(root))
  })

  it('writes into the applied workspace when workspace.json exists', () => {
    const root = tmp()
    writeFileSync(
      join(root, 'workspace.json'),
      `${JSON.stringify({ applied: 'anonymous', boundCloud: true })}\n`,
    )
    const dest = join(root, 'create-app.mjs')
    writeFileSync(dest, readFileSync(CREATE_SRC))
    const stdout = execFileSync(process.execPath, [dest, '--name', '验收写入'], {
      encoding: 'utf8',
      cwd: root,
    })
    const out = JSON.parse(stdout)
    const tree = realpathSync(join(root, 'workspaces', 'anonymous'))
    assert.equal(out.root, tree)
    assert.equal(out.dataRoot, realpathSync(root))
    assert.ok(out.filesDir.startsWith(tree))
    assert.ok(existsSync(join(tree, 'apps', out.id, 'files', 'index.html')))
    assert.equal(existsSync(join(root, 'apps', out.id)), false)
  })
})

describe('createEmptyAppAtRoot names (parity with src/lib/appNames.ts)', () => {
  function seed(root, rows) {
    writeFileSync(
      join(root, 'index.json'),
      JSON.stringify({
        apps: rows.map((row) => ({ updatedAt: 1, createdAt: 1, ...row })),
      }),
    )
  }

  it('numbers a name another visible app holds, from 2', () => {
    const root = tmp()
    seed(root, [{ id: 'a1', name: '记账' }])
    assert.equal(createEmptyAppAtRoot(root, { name: '记账' }).name, '记账 2')
    assert.equal(createEmptyAppAtRoot(root, { name: '记账' }).name, '记账 3')
  })

  it('compares case-insensitively and replaces a trailing number', () => {
    const root = tmp()
    seed(root, [
      { id: 'a1', name: 'notes ' },
      { id: 'a2', name: '记账 2' },
    ])
    assert.equal(createEmptyAppAtRoot(root, { name: 'Notes' }).name, 'Notes 2')
    assert.equal(createEmptyAppAtRoot(root, { name: '记账 2' }).name, '记账 3')
  })

  it('archived, home, trial and hidden create rows do not hold a name', () => {
    const root = tmp()
    seed(root, [
      { id: 'a1', name: '记账', archivedAt: 5 },
      { id: 'h1', name: '记账', role: 'home' },
      { id: 'trial__x', name: '记账' },
      { id: 'p1', name: '记账', createPending: true },
    ])
    assert.equal(createEmptyAppAtRoot(root, { name: '记账' }).name, '记账')
  })
})
