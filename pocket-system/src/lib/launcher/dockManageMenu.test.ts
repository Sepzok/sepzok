import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveAppsListGesture } from '../appsActionItems.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('dock manage menu', () => {
  it('left dock control opens a menu with manage apps', () => {
    const dock = readFileSync(join(here, '../../components/LauncherDock.tsx'), 'utf8')
    assert.match(dock, /data-testid="dock-project"/)
    assert.match(dock, /aria-haspopup="menu"/)
    assert.match(dock, /data-testid="dock-manage-apps"/)
    assert.match(dock, /onOpenSlot\('manage'\)/)
    assert.doesNotMatch(dock, /requestManageApps/)
    assert.match(dock, /chrome\.dock\.manageApps/)
    assert.match(dock, /onOpenSlot\('project'\)/)
  })

  it('long-press on the apps grid does not enter manage', () => {
    assert.equal(
      resolveAppsListGesture({ selectMode: false, kind: 'long-press' }),
      'ignore',
    )
    assert.equal(
      resolveAppsListGesture({ selectMode: false, kind: 'tap' }),
      'primary',
    )
  })

  it('settings gates online-connection and keeps mine connect URL-free', () => {
    const settings = readFileSync(join(here, '../../views/SettingsView.tsx'), 'utf8')
    assert.match(settings, /onlineConnectionSettingsVisible/)
    assert.match(settings, /registryRows\('online-account', \['online-connection'\]\)/)
    assert.doesNotMatch(settings, /online-official-features/)
    const connection = readFileSync(
      join(here, '../../components/online-settings/OnlineConnectionPage.tsx'),
      'utf8',
    )
    assert.doesNotMatch(connection, /selfhostServiceUiAllowed/)
    assert.doesNotMatch(connection, /sepzok-mine:v1/)
    assert.doesNotMatch(connection, /addSelfhostServer/)
    assert.doesNotMatch(connection, /settings\.online\.selfhost\.url/)
  })
})
