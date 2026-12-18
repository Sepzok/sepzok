import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const src = readFileSync(
  new URL('../../plugins/node-base/web/components/HomeDeviceMenu.tsx', import.meta.url),
  'utf8',
)

describe('HomeDeviceMenu semantics', () => {
  it('is a disclosure of buttons, not a listbox that holds other controls', () => {
    assert.doesNotMatch(src, /role="listbox"|role="option"|aria-haspopup="listbox"/)
    assert.match(src, /aria-current=\{selected \? 'true' : undefined\}/)
  })

  it('never nests a button inside the row select button', () => {
    const start = src.indexOf('className="home-device-menu-row-select"')
    const end = src.indexOf('</button>', start)
    const inner = src.slice(start, end)
    assert.doesNotMatch(inner, /<button/)
    assert.match(src.slice(end), /data-testid="home-material-todo"/)
  })
})
