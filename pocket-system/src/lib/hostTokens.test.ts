import { readSettingsCss } from '../../scripts/lib/read-settings-css.mjs'
import { readLibraryCss } from '../../scripts/lib/read-styles-source.mjs'
import { readStudioCss } from '../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { describe, it } from 'node:test'
import {
  HOST_TOKEN_KEYS,
  cloneDefaultHostTokens,
  hostTokensToCssBlock,
  migrateHostTokensNavKeys,
  validateHostTokens,
} from './hostTokens.ts'
import { readStyleBundle } from '../styles/styleBundle.ts'

describe('hostTokens', () => {
  it('validates complete defaults', () => {
    const tokens = validateHostTokens(cloneDefaultHostTokens())
    assert.equal(Object.keys(tokens).length, HOST_TOKEN_KEYS.length)
    assert.equal(tokens['--radius'], '8px')
  })

  it('keeps builtin product skins at or below 8px radius', async () => {
    const css = readStyleBundle(new URL('../styles/host-chrome.css', import.meta.url))
    const productSkins = [
      'hum',
      'cobalt',
      'cobalt-dark',
      'editorial',
      'bloom',
      'plain',
      'plain-dark',
    ]
    for (const id of productSkins) {
      const block = css.match(
        new RegExp(`\\[data-skin='${id}'\\]\\s*\\{([\\s\\S]*?)\\n\\}`),
      )
      assert.ok(block, `missing [data-skin='${id}']`)
      const radius = block[1].match(/--radius:\s*([^;]+);/)
      assert.ok(radius, `missing --radius in ${id}`)
      assert.match(radius[1].trim(), /^[1-8]px$/)
    }
    assert.match(css, /\[data-skin='terminal'\][\s\S]*?--radius:\s*4px/)
    assert.match(css, /\[data-skin='terminal-dark'\][\s\S]*?--radius:\s*4px/)
  })

  it('fills only missing nav keys from chrome or accent', () => {
    const filled = migrateHostTokensNavKeys({
      '--color-chrome': 'pink',
      '--color-accent': 'orange',
    })
    assert.equal(filled['--color-nav-bg'], 'pink')
    assert.equal(filled['--color-nav-active'], 'orange')
    assert.equal(filled['--color-bg'], undefined)
  })

  it('throws on missing keys without filling', () => {
    assert.throws(
      () => validateHostTokens({ '--color-bg': '#fff' }),
      /缺少必填/,
    )
  })

  it('builds css block', () => {
    const css = hostTokensToCssBlock('user_x', cloneDefaultHostTokens())
    assert.match(css, /\[data-skin='user_x'\]/)
    assert.match(css, /--color-accent:/)
  })

  it('does not hardcode large radii on host rectangles', async () => {
    const files = [
      'studio.css',
      'library.css',
      'in-use-home.css',
      'shell-nav.css',
      'settings.css',
    ]
      for (const name of files) {
      const css =
        name === 'studio.css'
          ? readStudioCss()
          : name === 'library.css'
            ? readLibraryCss()
            : name === 'settings.css'
              ? readSettingsCss()
              : name === 'shell-nav.css'
                ? readStyleBundle(new URL('../styles/shell-nav.css', import.meta.url))
                : await readFile(new URL(`../styles/${name}`, import.meta.url), 'utf8')
      const leftover: string[] = []
      for (const match of css.matchAll(/border-radius:\s*([^;]+);/g)) {
        const value = match[1].trim()
        if (value === '50%' || value === '999px' || value === '99px') continue
        if (value === '0' || value === 'inherit') continue
        if (value.startsWith('var(--radius)') || value.startsWith('calc(var(--radius) -')) {
          continue
        }
        if (value === '18px 18px 28px 28px') continue
        const px = Number.parseFloat(value)
        if (Number.isFinite(px) && px >= 12) leftover.push(value)
      }
      assert.deepEqual(leftover, [], `${name} still has large radii: ${leftover.join(', ')}`)
    }
  })
})
