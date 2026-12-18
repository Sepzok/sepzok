import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  showBottomNavForSurface,
  showHostTopbar,
  type AppSurface,
} from './appSurface.ts'

describe('appSurface', () => {
  it('shows topbar only in edit mode', () => {
    assert.equal(showHostTopbar({ mode: 'edit', presentation: 'workbench' }), true)
    assert.equal(showHostTopbar({ mode: 'use', presentation: 'workbench' }), false)
    assert.equal(showHostTopbar({ mode: 'use', presentation: 'standalone' }), false)
  })

  it('hides bottom nav for standalone use', () => {
    const standalone: AppSurface = { mode: 'use', presentation: 'standalone' }
    assert.equal(showBottomNavForSurface(standalone), false)
    assert.equal(
      showBottomNavForSurface({ mode: 'use', presentation: 'workbench' }),
      true,
    )
  })
})
