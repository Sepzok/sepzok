import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { clampMenuPanelInShell } from './clampMenuPanel.ts'

function fakeRect(
  left: number,
  top: number,
  width: number,
  height: number,
): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON() {
      return {}
    },
  }
}

describe('clampMenuPanelInShell', () => {
  it('shifts right-growing panel left when it would overflow the shell', () => {
    const styles: Record<string, string> = {}
    const root = {
      getBoundingClientRect: () => fakeRect(20, 600, 72, 32),
    } as HTMLElement
    const panel = {
      offsetWidth: 280,
      style: {
        set left(v: string) {
          styles.left = v
        },
        get left() {
          return styles.left || ''
        },
        set right(v: string) {
          styles.right = v
        },
        get right() {
          return styles.right || ''
        },
        set width(v: string) {
          styles.width = v
        },
        get width() {
          return styles.width || ''
        },
        set maxWidth(v: string) {
          styles.maxWidth = v
        },
        get maxWidth() {
          return styles.maxWidth || ''
        },
      },
    } as unknown as HTMLElement
    const shell = {
      getBoundingClientRect: () => fakeRect(0, 0, 200, 800),
    } as Element

    const { left, maxWidth } = clampMenuPanelInShell({ root, panel, shell })
    assert.equal(maxWidth, 176) // 200 - 24
    // Trigger at x=20; panel 176 → right 196 > shellRight-pad 188 → left -8
    assert.equal(left, -8)
    assert.equal(styles.right, 'auto')
    assert.equal(styles.left, '-8px')
  })

  it('keeps panel on-screen when trigger is near the left edge', () => {
    const styles: Record<string, string> = {}
    const root = {
      getBoundingClientRect: () => fakeRect(8, 600, 72, 32),
    } as HTMLElement
    const panel = {
      offsetWidth: 280,
      style: {
        set left(v: string) {
          styles.left = v
        },
        get left() {
          return styles.left || ''
        },
        set right(v: string) {
          styles.right = v
        },
        get right() {
          return styles.right || ''
        },
        set width(v: string) {
          styles.width = v
        },
        get width() {
          return styles.width || ''
        },
        set maxWidth(v: string) {
          styles.maxWidth = v
        },
        get maxWidth() {
          return styles.maxWidth || ''
        },
      },
    } as unknown as HTMLElement
    const shell = {
      getBoundingClientRect: () => fakeRect(0, 0, 390, 800),
    } as Element

    const { left, maxWidth } = clampMenuPanelInShell({ root, panel, shell })
    assert.equal(maxWidth, 280)
    // Trigger at x=8 with pad 12 → nudge right so panel left ≥ 12
    assert.equal(left, 4)
    assert.equal(styles.left, '4px')
    // Still fully inside shell: 8+4+280 = 292 < 378
    assert.ok(8 + left + maxWidth <= 390 - 12)
  })
})

