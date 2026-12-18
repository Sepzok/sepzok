import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveHostUiKind } from './hostUiKind.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('hostUiKind', () => {
  it('defaults to mobile without window desktop signals', () => {
    assert.equal(resolveHostUiKind(), 'mobile')
  })

  it('isDesktopGridEnabled delegates to hostUiKind desktop', () => {
    const slots = readFileSync(
      join(here, '../desktop/desktopSlots.ts'),
      'utf8',
    )
    assert.match(slots, /from ['\"]\.\.\/lib\/hostUiKind\.ts['\"]/)
    assert.match(
      slots,
      /export function isDesktopGridEnabled\(\)[\s\S]*?isHostUiDesktop\(\)/,
    )
  })

  it('does not resolve kind from viewport width', () => {
    const src = readFileSync(join(here, 'hostUiKind.ts'), 'utf8')
    assert.doesNotMatch(src, /innerWidth|clientWidth|matchMedia/)
    assert.match(src, /pocket-desktop-grid/)
    assert.match(src, /pocket-dsh-desktop/)
    assert.match(src, /appassets\.sepzok\.desktop/)
    assert.match(src, /VITE_SEPZOK_HOST_UI/)
  })
})
