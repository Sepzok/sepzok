import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DSH_DESKTOP_DESKTOP_QUERY,
  DSH_DESKTOP_HOME_QUERY,
  DSH_DESKTOP_LINKED_ADMIN_QUERY,
  DSH_DESKTOP_LINKED_RAIL_QUERY,
  DSH_DESKTOP_MINE_ADMIN_QUERY,
  DSH_DESKTOP_MINE_RAIL_QUERY,
  DSH_DESKTOP_RUN_QUERY,
  DSH_DESKTOP_STUDIO_QUERY,
  isDshDesktopDesktopBoot,
  isDshDesktopHomeBoot,
  isDshDesktopLinkedAdminBoot,
  isDshDesktopLinkedHostBoot,
  isDshDesktopLinkedRailBoot,
  isDshDesktopMineAdminBoot,
  isDshSaasLabBoot,
  DSH_SAAS_LAB_QUERY,
  isDshDesktopMineRailBoot,
  isDshDesktopRunBoot,
  isDshDesktopStudioBoot,
  readDshDesktopRunAppId,
  readDshDesktopStudioAppId,
} from './dshDesktopBoot.ts'

describe('dshDesktopBoot', () => {
  it('reads pocket-dsh-run app id', () => {
    assert.equal(readDshDesktopRunAppId('?pocket-dsh-run=note-a'), 'note-a')
    assert.equal(readDshDesktopRunAppId('?foo=1'), null)
    assert.equal(isDshDesktopRunBoot(`?${DSH_DESKTOP_RUN_QUERY}=x`), true)
    assert.equal(isDshDesktopRunBoot(''), false)
  })

  it('reads pocket-dsh-studio app id', () => {
    assert.equal(
      readDshDesktopStudioAppId('?pocket-dsh-studio=note-b'),
      'note-b',
    )
    assert.equal(readDshDesktopStudioAppId('?pocket-dsh-run=note-a'), null)
    assert.equal(isDshDesktopStudioBoot(`?${DSH_DESKTOP_STUDIO_QUERY}=y`), true)
    assert.equal(isDshDesktopStudioBoot(''), false)
  })

  it('prefers distinct query keys when both appear', () => {
    const search = '?pocket-dsh-studio=studio-1&pocket-dsh-run=run-1'
    assert.equal(readDshDesktopStudioAppId(search), 'studio-1')
    assert.equal(readDshDesktopRunAppId(search), 'run-1')
  })

  it('reads pocket-dsh-home boot flag', () => {
    assert.equal(isDshDesktopHomeBoot('?pocket-dsh-home=1'), true)
    assert.equal(isDshDesktopHomeBoot(`?${DSH_DESKTOP_HOME_QUERY}`), true)
    assert.equal(isDshDesktopHomeBoot('?pocket-dsh-home=0'), false)
    assert.equal(isDshDesktopHomeBoot(''), false)
  })

  it('reads pocket-dsh-desktop boot flag', () => {
    assert.equal(isDshDesktopDesktopBoot('?pocket-dsh-desktop=1'), true)
    assert.equal(isDshDesktopDesktopBoot(`?${DSH_DESKTOP_DESKTOP_QUERY}`), true)
    assert.equal(isDshDesktopDesktopBoot('?pocket-dsh-desktop=0'), false)
    assert.equal(isDshDesktopDesktopBoot('?pocket-dsh-home=1'), false)
    assert.equal(isDshDesktopDesktopBoot(''), false)
  })

  it('main.tsx early-returns DshDesktopApp for desktop embed (not full App)', async () => {
    const { readFileSync } = await import('node:fs')
    const { dirname, join } = await import('node:path')
    const { fileURLToPath } = await import('node:url')
    const here = dirname(fileURLToPath(import.meta.url))
    const main = readFileSync(join(here, '../main.tsx'), 'utf8')
    const deskApp = readFileSync(join(here, '../dsh/DshDesktopApp.tsx'), 'utf8')
    assert.match(main, /isDshDesktopDesktopBoot/)
    assert.match(main, /dshDesktop/)
    assert.match(main, /DshDesktopApp/)
    assert.match(main, /import\('\.\/dsh\/DshDesktopApp\.tsx'\)/)
    // Desktop branch must come before createRoot(<App />) fallthrough.
    const deskIdx = main.indexOf("import('./dsh/DshDesktopApp.tsx')")
    const appIdx = main.indexOf('<App />')
    assert.ok(deskIdx > 0 && appIdx > deskIdx)
    assert.match(deskApp, /DesktopCompositor/)
    assert.match(deskApp, /InUseHomeView/)
    assert.doesNotMatch(deskApp, /from ['\"]\.\.\/App['\"]/)
  })

  it('reads mine-rail / mine-admin boot flags', () => {
    assert.equal(isDshDesktopMineRailBoot(`?${DSH_DESKTOP_MINE_RAIL_QUERY}=1`), true)
    assert.equal(isDshDesktopMineAdminBoot(`?${DSH_DESKTOP_MINE_ADMIN_QUERY}=true`), true)
    assert.equal(isDshDesktopMineRailBoot('?pocket-dsh-home=1'), false)
    assert.equal(isDshDesktopMineAdminBoot('?foo=1'), false)
  })

  it('reads saas lab boot flag', () => {
    assert.equal(isDshSaasLabBoot(`?${DSH_SAAS_LAB_QUERY}=1`), true)
    assert.equal(isDshSaasLabBoot(`?${DSH_SAAS_LAB_QUERY}=true`), true)
    assert.equal(isDshSaasLabBoot('?pocket-dsh-mine-admin=1'), false)
  })

  it('reads linked-rail / linked-admin boot flags', () => {
    assert.equal(isDshDesktopLinkedRailBoot(`?${DSH_DESKTOP_LINKED_RAIL_QUERY}=1`), true)
    assert.equal(
      isDshDesktopLinkedAdminBoot(`?${DSH_DESKTOP_LINKED_ADMIN_QUERY}=1`),
      true,
    )
    assert.equal(isDshDesktopLinkedRailBoot('?pocket-dsh-home=1'), false)
  })

  it('linked host covers rail, admin, phone home, and desktop embed', () => {
    assert.equal(
      isDshDesktopLinkedHostBoot(`?${DSH_DESKTOP_LINKED_RAIL_QUERY}=1`),
      true,
    )
    assert.equal(
      isDshDesktopLinkedHostBoot(`?${DSH_DESKTOP_LINKED_ADMIN_QUERY}=1`),
      true,
    )
    assert.equal(isDshDesktopLinkedHostBoot('?pocket-dsh-home=1'), true)
    assert.equal(isDshDesktopLinkedHostBoot('?pocket-dsh-desktop=1'), true)
    assert.equal(isDshDesktopLinkedHostBoot('?pocket-dsh-mine-rail=1'), false)
    assert.equal(isDshDesktopLinkedHostBoot(''), false)
  })
})
