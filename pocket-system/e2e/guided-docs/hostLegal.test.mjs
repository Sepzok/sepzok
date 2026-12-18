import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const host = readFileSync(join(here, 'flows/host.js'), 'utf8')
const actionPair = readFileSync(join(here, 'flows/create-action-pair/index.js'), 'utf8')
const actionPairByok = readFileSync(
  join(here, 'flows/create-action-pair-byok/index.js'),
  'utf8',
)

describe('host legal reconsent e2e path', () => {
  it('dismisses and accepts via product labels, then asserts chrome is clear', () => {
    assert.match(host, /async function dismissLegalReconsent/)
    assert.match(host, /async function acceptLegalReconsent/)
    assert.match(host, /async function assertNoLegalReconsentBlocking/)
    assert.match(host, /settings\.online\.legal\.launchExperience/)
    assert.match(host, /settings\.online\.legal\.launchAgree/)
    assert.match(host, /\[data-testid="legal-prompt"\]/)
    assert.match(host, /await assertNoLegalReconsentBlocking\(page\)/)
    assert.match(host, /gotoHost[\s\S]*assertNoLegalReconsentBlocking/)
    assert.match(host, /prepareAndroidHost[\s\S]*assertNoLegalReconsentBlocking/)
  })

  it('forbids stripping the legal modal DOM or swallowing dismiss failures on create pair', () => {
    assert.doesNotMatch(host, /modal-backdrop[\s\S]{0,80}\.remove\(/)
    assert.doesNotMatch(
      host,
      /dismissLegalReconsent[\s\S]{0,40}click\(\{\s*force:\s*true/,
    )
    assert.doesNotMatch(actionPair, /dismissLegalReconsent\(page\)\.catch\(/)
    assert.doesNotMatch(actionPairByok, /dismissLegalReconsent\(page\)\.catch\(/)
    assert.doesNotMatch(actionPair, /backdrops\.forEach\(\(el\) => \{\s*if \(el instanceof HTMLElement\) el\.click\(\)/)
    assert.match(
      host,
      /do not remove \.modal-backdrop|do not strip \.modal-backdrop/,
    )
  })
})
