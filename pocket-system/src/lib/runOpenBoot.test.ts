import { readStudioViewSource } from '../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('run open boot', () => {
  it('does not flash opening copy while the run host loads', () => {
    const view = readFileSync(join(here, '../views/RunView.tsx'), 'utf8')
    assert.match(view, /className="run-open-boot"/)
    assert.match(view, /aria-busy="true"/)
    assert.match(view, /shownAppIdRef\.current !== appId/)
    assert.doesNotMatch(view, /studio\.run\.opening/)
    assert.doesNotMatch(view, /<Notice>\{t\('studio\.run\.opening'\)\}/)
  })

  it('ready-gates light-app-only grants without waiting on gateway config', () => {
    const view = readFileSync(join(here, '../views/RunView.tsx'), 'utf8')
    const studio = readStudioViewSource()
    assert.match(view, /isLightAppOnlyCapabilityRequests\(grantNow\)/)
    assert.match(studio, /isLightAppOnlyCapabilityRequests\(grantNow\)/)
    assert.match(
      view,
      /Unlock the run shell as soon as the app row exists[\s\S]*?setHostReady\(true\)/,
    )
  })
})
