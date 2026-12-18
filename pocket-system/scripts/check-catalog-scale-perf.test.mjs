import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const script = join(root, 'scripts/check-catalog-scale-perf.mjs')

describe('check-catalog-scale-perf', () => {
  it('encodes batch listAppMetas + virtual list + slim row contracts', () => {
    const src = readFileSync(script, 'utf8')
    assert.match(src, /listAppMetas/)
    assert.match(src, /VirtualHostList/)
    assert.match(src, /createPlan:\\s\*_createPlan/)
    assert.match(src, /serial per-id/)
    assert.match(src, /hostProbeCatalogPerf/)
    assert.match(src, /setApps \+ snapshot write without PNG hydrate on boot/)
    assert.match(src, /plugin_runtime on boot idle/)
    assert.match(src, /HOST_UI_COOLDOWN_MS\\s\*=\\s\*1200/)
    assert.match(src, /One waiter per tick/)
    assert.match(src, /CATALOG_SCALE_LIST_APPS_WARM_MS\\s\*=\\s\*400/)
    assert.match(src, /openStudio navigates before deferred hydrate/)
    assert.match(src, /library stays mounted after visit/)
    assert.match(src, /StudioSurface must not block first paint/)
    assert.match(src, /home→chats nav budget 1200ms/)
    assert.match(src, /chats→studio nav budget 200ms/)
    assert.match(src, /studio→chats nav budget 280ms/)
    assert.match(src, /chats→home nav budget 1200ms/)
    assert.match(src, /home ShellPager stays mounted/)
    assert.match(src, /StudioSessionHost paints boot sheet/)
    assert.match(src, /studio-session-body stretches under session host/)
    assert.match(src, /LibraryView freezes while inactive/)
  })

  it('exits 0 on the current tree', () => {
    const r = spawnSync(process.execPath, [script], {
      cwd: root,
      encoding: 'utf8',
    })
    assert.equal(r.status, 0, r.stderr || r.stdout)
    assert.match(r.stdout, /check-catalog-scale-perf: ok/)
  })
})
