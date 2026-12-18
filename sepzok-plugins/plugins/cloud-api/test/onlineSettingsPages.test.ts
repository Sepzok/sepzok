import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { resetHostPluginRuntimeForTests } from '../../../src/lib/capability/context.ts'
import { reconcileHostPlugins } from '../../../src/lib/capability/reconcile.ts'
import { findSettingsPageBody } from '../../../src/lib/capability/contributions.ts'
import { collectHostRuntimeInput } from '../../../src/lib/capability/input.ts'
import {
  registerOfficialHostPlugins,
  resetOfficialHostPluginFlagForTests,
} from '../../../src/lib/capability/plugins/registerOfficial.ts'
import { resetSlotBackendsForTests } from '../../../src/lib/capability/slots.ts'
import { resetHostPluginPrefsForTests } from '../../../src/lib/capability/hostPluginPrefs.ts'
import {
  ONLINE_SETTINGS_PAGE_IDS,
  renderCloudOnlineSettingsBody,
} from '../web/onlineSettingsPages.tsx'

const EXPECTED_ONLINE_PAGE_IDS = [
  'online-privacy',
  'online-uploads',
  'online-legal',
  'online-account',
  'online-data',
  'online-journal',
  'online-webhook',
  'online-app-backup',
  'online-connection',
  'legal-doc',
] as const

afterEach(() => {
  resetHostPluginRuntimeForTests()
  resetSlotBackendsForTests()
  resetOfficialHostPluginFlagForTests()
  resetHostPluginPrefsForTests()
})

describe('cloud-api online settings pages', () => {
  it('exports the online settings page id set', () => {
    assert.deepEqual([...ONLINE_SETTINGS_PAGE_IDS], [...EXPECTED_ONLINE_PAGE_IDS])
  })

  it('returns null for pages outside the online set', () => {
    assert.equal(
      renderCloudOnlineSettingsBody({
        page: 'ai',
        ctx: {} as never,
      }),
      null,
    )
  })

  it('requires cloud-api-facade for online-account settings.page', () => {
    resetHostPluginRuntimeForTests()
    const input = collectHostRuntimeInput()
    assert.equal(findSettingsPageBody('online-account', input), null)

    const g = globalThis as Record<string, unknown>
    const prev = g.__POCKET_CLOUD_BUILD__
    g.__POCKET_CLOUD_BUILD__ = true
    try {
      registerOfficialHostPlugins()
      reconcileHostPlugins(collectHostRuntimeInput())
      assert.notEqual(
        findSettingsPageBody('online-account', collectHostRuntimeInput()),
        null,
      )
    } finally {
      if (prev === undefined) delete g.__POCKET_CLOUD_BUILD__
      else g.__POCKET_CLOUD_BUILD__ = prev
    }
  })

  it('SettingsView routes online pages through renderToolSettingsPage only', () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), '../../../')
    const view = readFileSync(join(root, 'src/views/SettingsView.tsx'), 'utf8')
    assert.doesNotMatch(view, /renderOnlineSettingsPage/)
    assert.match(view, /renderToolSettingsPage\(/)
    assert.match(view, /accountExtraRows/)
    assert.match(view, /legalDocId/)
  })
})