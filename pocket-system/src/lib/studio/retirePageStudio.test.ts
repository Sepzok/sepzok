import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  RETIRED_PAGE_HARNESS_ID,
  RETIRED_PAGE_STUDIO_PRESET_ID,
  isRetiredPageStudioApp,
  retirePageStudioApp,
} from './retirePageStudio.ts'

describe('retirePageStudio', () => {
  it('leaves ordinary light apps untouched', () => {
    const app = {
      presetId: 'sepzok-ledger',
      files: { 'index.html': '<html></html>' },
    }
    assert.equal(isRetiredPageStudioApp(app), false)
    assert.equal(retirePageStudioApp(app), app)
  })

  it('clears page-studio markers and materializes HTML from page data', () => {
    const app = {
      presetId: RETIRED_PAGE_STUDIO_PRESET_ID,
      studioHarnessId: RETIRED_PAGE_HARNESS_ID,
      files: {
        'index.html': '',
        'page.theme.json': JSON.stringify({
          format: { kind: 'poster' },
          tokens: { bg: '#fff', ink: '#111' },
          css: '',
        }),
        'page.data.json': JSON.stringify({
          title: '周末菜单',
          kicker: '周六',
          lines: ['套餐一'],
        }),
      },
    }
    assert.equal(isRetiredPageStudioApp(app), true)
    const next = retirePageStudioApp(app)
    assert.notEqual(next, app)
    assert.equal(next.presetId, undefined)
    assert.equal(next.studioHarnessId, undefined)
    assert.match(next.files?.['index.html'] || '', /周末菜单/)
    assert.match(next.files?.['index.html'] || '', /套餐一/)
  })
})
