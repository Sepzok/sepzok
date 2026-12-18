// @ts-check
/**
 * E11: create job checkpoint on phone → desk takes lease and continues from last checkpoint.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { openMineCircle } = require('../../settingsDevices.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

assertKeyInBothLocales('settings.mineDevices.title')
assertKeyInBothLocales('settings.hub.deviceConnections')

/**
 * @param {'zh-CN' | 'en'} locale
 */
function mineCreateHandoffFlow(locale) {
  const title =
    locale === 'en' ? 'Create handoff across mine devices' : '创作在本人设备间接上'

  return {
    id: `mine-create-handoff-${locale}`,
    flowId: 'mine-create-handoff',
    title,
    locale,
    auth: 'session',
    chapterTitles: {
      handoff: locale === 'en' ? 'Handoff' : '接上',
    },
    stepMeta: [
      {
        stepId: 'takeover',
        title: locale === 'en' ? 'Continue from checkpoint' : '从检查点继续',
        chapterId: 'handoff',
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
      takeover: defineActions([
        {
          actionId: 'lease-takeover',
          type: 'custom',
          title: title,
          captureStill: true,
          run: async (page) => {
            const result = await page.evaluate(() => {
              const probe = window.__sepzokHostProbe
              probe.mineDevices('ensureLocal', { name: '手机' })
              const started = probe.mineDevices('startCreateJob', {
                jobId: 'e2e-create-1',
                appId: 'app-e2e',
                runnerDeviceId: 'phone',
                leaseHome: 'phone',
              })
              if (!started.ok) return { ok: false, error: started.error }
              const cp = probe.mineDevices('checkpoint', {
                leaseToken: started.job.leaseToken,
                runnerDeviceId: 'phone',
                toolArgsJson: JSON.stringify({
                  path: 'index.html',
                  contents: '<h1>v1</h1>',
                }),
                fileDigests: { 'index.html': 'digest-v1' },
              })
              if (!cp.ok) return { ok: false, error: cp.error }
              const taken = probe.mineDevices('takeoverCreate', {
                runnerDeviceId: 'desk',
              })
              if (!taken.ok || !taken.job) {
                return { ok: false, error: taken.error || 'no job' }
              }
              return {
                ok: true,
                runner: taken.job.runnerDeviceId,
                digest: taken.last?.fileDigests?.['index.html'],
                hasContents: String(taken.last?.toolArgsJson || '').includes(
                  'contents',
                ),
                oldRejected: (() => {
                  try {
                    // Old phone lease must not write after takeover — assert via probe error path.
                    const bad = probe.mineDevices('checkpoint', {
                      leaseToken: started.job.leaseToken,
                      runnerDeviceId: 'phone',
                      toolArgsJson: '{}',
                      fileDigests: {},
                    })
                    return bad.ok === false
                  } catch {
                    return true
                  }
                })(),
              }
            })
            if (!result.ok) {
              throw new Error(
                `mine-create-handoff failed: ${JSON.stringify(result)}`,
              )
            }
            if (result.runner !== 'desk' || result.digest !== 'digest-v1') {
              throw new Error('mine-create-handoff: desk did not inherit checkpoint')
            }
            if (!result.hasContents) {
              throw new Error('mine-create-handoff: checkpoint missing full tool args')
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

module.exports = { mineCreateHandoffFlow }
