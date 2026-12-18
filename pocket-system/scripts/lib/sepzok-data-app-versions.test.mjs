import assert from 'node:assert/strict'
import {
  existsSync,
  mkdtempSync,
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
