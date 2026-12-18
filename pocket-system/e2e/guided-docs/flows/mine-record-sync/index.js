// @ts-check
/**
 * E7: online last-write keeps one record; open viewer receives the new rev (E10).
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { openMineCircle } = require('../../settingsDevices.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

assertKeyInBothLocales('settings.mineDevices.status.synced')
assertKeyInBothLocales('settings.hub.deviceConnections')

/**
 * @param {'zh-CN' | 'en'} locale
 */
function mineRecordSyncFlow(locale) {
  const title =
    locale === 'en' ? 'Mine record last-write' : '本人记录后一次保存'

  return {
    id: `mine-record-sync-${locale}`,
    flowId: 'mine-record-sync',
    title,
    locale,
    auth: 'session',
    chapterTitles: {
      sync: locale === 'en' ? 'Sync' : '同步',
    },
    stepMeta: [
      {
        stepId: 'last-write',
        title: locale === 'en' ? 'Same record' : '同一条记录',
        chapterId: 'sync',
      },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await page.waitForFunction(
        () => typeof window.__sepzokHostProbe?.mineDevices === 'function',
        null,
        { timeout: 20_000 },
      )
      return {}
    },
    steps: {
      'last-write': defineActions([
        {
          actionId: 'probe-same-rev',
          type: 'custom',
          title: title,
          captureStill: true,
          run: async (page) => {
            const result = await page.evaluate(() => {
              const probe = window.__sepzokHostProbe
              probe.mineDevices('ensureLocal', { name: '手机' })
              probe.mineDevices('propose', {
                deviceId: 'desk_rec',
                suggestedName: '电脑',
              })
              probe.mineDevices('confirm', {
                deviceId: 'desk_rec',
                name: '书房的电脑',
              })
              probe.mineDevices('placeApp', { packageKey: 'e2e.notes' })
              const a = probe.mineDevices('commitRecord', {
                packageKey: 'e2e.notes',
                key: 'n1',
                value: 'hello',
                parentRev: null,
                mineDeviceIds: ['phone', 'desk_rec'],
                localDeviceId: 'phone',
              })
              if (!a.ok) return { ok: false, error: a.error }
              const b = probe.mineDevices('commitRecord', {
                packageKey: 'e2e.notes',
                key: 'n1',
                value: 'hello world',
                parentRev: a.record.rev,
                mineDeviceIds: ['phone', 'desk_rec'],
                localDeviceId: 'desk_rec',
              })
              if (!b.ok) return { ok: false, error: b.error }
              const applied = probe.mineDevices('applyRecord', {
                local: a.record,
                remote: b.record,
                bothWereOffline: false,
              })
              return {
                ok: applied.ok === true && applied.action === 'update',
                action: applied.action,
                value: applied.record?.value,
                rev: applied.record?.rev,
                sameKey: applied.record?.key === 'n1',
                error: applied.error,
              }
            })
            if (!result.ok) {
              throw new Error(
                `mine-record-sync failed: ${JSON.stringify(result)}`,
              )
            }
            if (result.value !== 'hello world' || !result.sameKey) {
              throw new Error('mine-record-sync: expected one record hello world')
            }
            const hub = hostCopy(locale, 'settings.hub.deviceConnections')
            await tab(page, 'settings').click()
            await page
              .getByText(hub, { exact: true })
              .filter({ visible: true })
              .first()
              .click()
            await openMineCircle(page, locale)
            await page
              .getByTestId('mine-devices-panel')
              .waitFor({ state: 'visible', timeout: 15_000 })
          },
        },
      ]),
    },
  }
}

module.exports = { mineRecordSyncFlow }
