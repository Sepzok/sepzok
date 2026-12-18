import { readComponentsCss } from '../../scripts/lib/read-styles-source.mjs'
import { readSettingsCss } from '../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  NOTICE_CLASS,
  NOTICE_LAYOUT_CLASS,
  NOTICE_TONE_CLASS,
  noticeClassName,
} from './notice.ts'
import { readStyleBundle } from '../styles/styleBundle.ts'

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const stylesDir = join(srcDir, 'styles')

function walkTsx(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'presets' || name === 'node_modules') continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walkTsx(p, acc)
    else if (p.endsWith('.tsx')) acc.push(p)
  }
  return acc
}

describe('host notice', () => {
  it('classifies tone and layout without inventing extra kinds', () => {
    assert.equal(NOTICE_CLASS, 'notice')
    assert.deepEqual(Object.keys(NOTICE_TONE_CLASS), [
      'neutral',
      'ok',
      'warn',
      'error',
    ])
    assert.deepEqual(Object.keys(NOTICE_LAYOUT_CLASS), [
      'inset',
      'bar',
      'overlay',
      'callout',
    ])
    assert.equal(
      noticeClassName({ tone: 'error', sticky: true, flush: true }),
      'notice is-error notice--sticky notice--flush',
    )
    assert.equal(
      noticeClassName({ tone: 'error' }),
      'notice is-error',
    )
    assert.equal(
      noticeClassName({ layout: 'callout', tone: 'ok' }),
      'notice is-ok notice--callout',
    )
  })

  it('keeps layout CSS in settings.css only', () => {
    const settings = readSettingsCss()
    assert.match(settings, /\.notice,\s*\n\.banner\s*\{/)
    assert.match(settings, /\.notice\.is-error/)
    assert.match(settings, /\.notice\.is-ok/)
    assert.match(settings, /\.notice\.is-warn/)
    assert.match(settings, /\.notice\.notice--callout/)
    assert.match(settings, /\.notice\.notice--bar/)
    const overlayStart = settings.indexOf('.notice.notice--overlay {')
    assert.ok(overlayStart >= 0, 'missing .notice.notice--overlay in settings.css')
    const overlayEnd = settings.indexOf('\n}', overlayStart)
    assert.match(settings.slice(overlayStart, overlayEnd), /position:\s*absolute/)
    assert.match(settings.slice(overlayStart, overlayEnd), /box-shadow:/)
    assert.doesNotMatch(
      settings.slice(settings.indexOf('.notice,'), settings.indexOf('.notice,') + 200),
      /position:\s*fixed/,
    )

    const chrome = readStyleBundle(join(stylesDir, 'host-chrome.css'))
    assert.doesNotMatch(chrome, /\.notice\.notice--overlay/)
    assert.doesNotMatch(chrome, /\.runner-preview-to-run-tip/)
    assert.doesNotMatch(chrome, /\.runner-shell\s*>\s*\.notice\.notice--callout/)

    const components = readComponentsCss()
    assert.doesNotMatch(components, /\.notice\.notice--bar/)
    assert.doesNotMatch(components, /\.runner-banner/)
  })

  it('host TSX no longer uses legacy banner classes', () => {
    const hits: string[] = []
    for (const file of walkTsx(srcDir)) {
      const text = readFileSync(file, 'utf8')
      if (
        /className=["'`][^"'`]*\bbanner\b/.test(text) ||
        /className=["'`]runner-banner/.test(text) ||
        /legal-reconsent-banner/.test(text)
      ) {
        hits.push(file.slice(srcDir.length + 1))
      }
    }
    assert.deepEqual(hits, [])
  })
})
