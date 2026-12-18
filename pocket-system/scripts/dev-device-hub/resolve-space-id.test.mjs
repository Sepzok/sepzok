import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { resolveSpaceId, tryResolveSpaceId } from './resolve-space-id.mjs'

describe('resolveSpaceId', () => {
  it('rejects literal folder name pocket-system as DSH_SPACE_ID', () => {
    assert.throws(
      () => resolveSpaceId('/tmp/repo', { DSH_SPACE_ID: 'pocket-system' }),
      /文件夹名/,
    )
  })

  it('uses DSH_SPACE_ID when it is a real id', () => {
    assert.equal(
      resolveSpaceId('/tmp/repo', { DSH_SPACE_ID: '29716758-b77d-4041-aa16-a90f2b90dc5d' }),
      '29716758-b77d-4041-aa16-a90f2b90dc5d',
    )
  })

  it('tryResolveSpaceId returns ok:false instead of throw', () => {
    const r = tryResolveSpaceId('/tmp/no-such-repo-path-xyz', {})
    assert.equal(r.ok, false)
    assert.match(String(r.error), /workspace\.json|DSH_SPACE_ID/)
  })
})

describe('resolveSpaceId from workspace store', () => {
  it('matches repo path in a fake HOME workspace.json', () => {
    const home = mkdtempSync(join(tmpdir(), 'dsh-space-'))
    const repo = join(home, 'pocket-system')
    mkdirSync(repo)
    const storeDir = join(home, '.dsh', 'storages')
    mkdirSync(storeDir, { recursive: true })
    const wid = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
    writeFileSync(
      join(storeDir, 'workspace.json'),
      JSON.stringify({
        tables: {
          workspaces: {
            [wid]: { path: repo, title: 'pocket-system' },
            other: { path: '/elsewhere', title: 'x' },
          },
        },
      }),
    )
    const prevHome = process.env.HOME
    process.env.HOME = home
    try {
      assert.equal(resolveSpaceId(repo, {}), wid)
    } finally {
      if (prevHome == null) delete process.env.HOME
      else process.env.HOME = prevHome
    }
  })
})
