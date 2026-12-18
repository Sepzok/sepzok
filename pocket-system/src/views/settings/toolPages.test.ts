import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { KERNEL_SETTINGS_PAGE_IDS } from './kernelPages.tsx'
import { collectHostRuntimeInput } from '../../lib/capability/input.ts'
import {
  TOOL_SETTINGS_PAGE_IDS,
  renderToolSettingsPage,
} from './toolPages.tsx'

const here = dirname(fileURLToPath(import.meta.url))
const viewsDir = join(here, '..')

describe('toolPages page table', () => {
  it('lists each moved page id once', () => {
    const ids: readonly string[] = TOOL_SETTINGS_PAGE_IDS
    assert.equal(new Set(ids).size, ids.length)
  })

  it('is disjoint from kernel page ids', () => {
    const tool = new Set<string>(TOOL_SETTINGS_PAGE_IDS)
    for (const id of KERNEL_SETTINGS_PAGE_IDS) {
      assert.equal(tool.has(id), false, id)
    }
  })

  it('returns null for pages outside the table', () => {
    // Pages outside the table never touch ctx, so an empty cast is enough here.
    const ctx = {} as Parameters<typeof renderToolSettingsPage>[1]
    const input = collectHostRuntimeInput()
    assert.equal(renderToolSettingsPage('root', ctx, input), null)
    assert.equal(renderToolSettingsPage('online-account', ctx, input), null)
    assert.equal(renderToolSettingsPage('about', ctx, input), null)
  })

  it('no longer branches on moved pages inside SettingsView', () => {
    const view = readFileSync(join(viewsDir, 'SettingsView.tsx'), 'utf8')
    assert.doesNotMatch(view, /effectivePage === 'developer-hub'/)
    assert.doesNotMatch(view, /effectivePage === 'application-update'/)
    assert.doesNotMatch(view, /effectivePage === 'storage'/)
    assert.doesNotMatch(view, /effectivePage === 'gateway'/)
  })

  it('keeps the big page bodies in pages/ files', () => {
    const pages = readdirSync(join(viewsDir, 'settings/pages'))
    for (const name of [
      'DeveloperHubSettingsPage.tsx',
      'AppVersionSettingsPage.tsx',
      'AppUpdateSettingsPage.tsx',
      'AppUpdateSourceSettingsPage.tsx',
      'AppUpdateAutoSettingsPage.tsx',
    ]) {
      assert.ok(pages.includes(name), name)
    }
  })
})
