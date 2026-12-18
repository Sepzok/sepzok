import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const css = readFileSync(new URL('../styles/settings-auth.css', import.meta.url), 'utf8')

function ruleBody(selector: string): string {
  const start = css.indexOf(`${selector} {`)
  assert.ok(start !== -1, `missing rule ${selector}`)
  return css.slice(start, css.indexOf('}', start))
}

describe('legal consent line wraps between titles', () => {
  it('does not put nowrap on the chunk that carries the joiner text', () => {
    assert.doesNotMatch(ruleBody('.legal-consent-row .legal-consent-link-chunk'), /nowrap/)
  })

  it('keeps each title itself on one line', () => {
    assert.match(ruleBody('.legal-consent-row .legal-consent-link'), /white-space: nowrap/)
  })
})
