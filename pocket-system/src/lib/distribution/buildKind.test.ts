import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isTestBuildFor } from './buildKind.ts'

describe('isTestBuildFor', () => {
  it('flags the dev server and the preview-track install', () => {
    assert.equal(isTestBuildFor({ devServer: true, distribution: null }), true)
    assert.equal(isTestBuildFor({ devServer: false, distribution: 'dev' }), true)
  })

  it('leaves official sideload and store installs unmarked', () => {
    assert.equal(isTestBuildFor({ devServer: false, distribution: 'geek' }), false)
    assert.equal(isTestBuildFor({ devServer: false, distribution: 'store' }), false)
    assert.equal(isTestBuildFor({ devServer: false, distribution: null }), false)
  })
})

describe('build badge contract', () => {
  it('is mounted app-wide, ignores pointer input and uses the safe area', async () => {
    const { readFileSync } = await import('node:fs')
    const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8')
    assert.match(app, /<BuildBadge \/>/)
    const css = readFileSync(
      new URL('../../styles/components/components-shell-backdrop.css', import.meta.url),
      'utf8',
    )
    const rule = css.slice(css.indexOf('.build-badge {'), css.indexOf('}', css.indexOf('.build-badge {')))
    assert.match(rule, /pointer-events:\s*none/)
    assert.match(rule, /var\(--safe-top/)
    assert.match(rule, /var\(--safe-left/)
  })
})
