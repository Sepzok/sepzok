// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

assertKeyInBothLocales('settings.hub.dataPrivacy')
assertKeyInBothLocales('settings.page.online.privacy')
assertKeyInBothLocales('settings.page.online.uploads')
assertKeyInBothLocales('settings.online.uploads.empty')
assertKeyInBothLocales('settings.online.uploads.delete')
assertKeyInBothLocales('settings.online.uploads.channel.feedback')

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} label
 */
function navRow(page, label) {
  return page
    .locator('.settings-nav-row')
    .filter({ hasText: label, visible: true })
    .first()
}

/**
 * Privacy → Sent uploads: ledger row visible, then local delete.
 *
 * @param {'zh-CN' | 'en'} locale
 */
function privacyUploadsFlow(locale) {
  const dataPrivacy = hostCopy(locale, 'settings.hub.dataPrivacy')
  const privacyTitle = hostCopy(locale, 'settings.page.online.privacy')
  const uploadsTitle = hostCopy(locale, 'settings.page.online.uploads')
  const feedbackLabel = hostCopy(locale, 'settings.online.uploads.channel.feedback')
  const deleteLabel = hostCopy(locale, 'settings.online.uploads.delete')
  const emptyLabel = hostCopy(locale, 'settings.online.uploads.empty')
  return {
    id: `privacy-uploads-${locale}`,
    flowId: 'privacy-uploads',
    title: locale === 'en' ? 'Sent uploads ledger' : '已发送上传台账',
    locale,
    auth: 'guest',
    chapterTitles: { privacy: privacyTitle },
    stepMeta: [
      { stepId: 'open-uploads', title: uploadsTitle, chapterId: 'privacy' },
      { stepId: 'delete-row', title: deleteLabel, chapterId: 'privacy' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'guest' })
      await waitDock(page, locale)
      await page.evaluate(() => {
        const key = 'sepzok.diagnostics.cloudUploadLedger.v1'
        const row = {
          id: 'e2e_upload_1',
          channel: 'feedback',
          ts: Date.now(),
          categories: ['messages'],
          summary: 'e2e feedback summary',
          correlationId: 'corr_e2e_1',
        }
        localStorage.setItem(key, JSON.stringify([row]))
      })
      await tab(page, 'settings').click()
      return {}
    },
    steps: {
      'open-uploads': defineActions([
        {
          actionId: 'open-hub',
          type: 'custom',
          title: dataPrivacy,
          run: async (page) => {
            const hub = navRow(page, dataPrivacy)
            await hub.waitFor({ state: 'visible', timeout: 15_000 })
            await hub.scrollIntoViewIfNeeded()
            await hub.click()
            await page
              .getByRole('heading', { name: dataPrivacy, exact: true })
              .waitFor({ state: 'visible', timeout: 15_000 })
            const privacy = navRow(page, privacyTitle)
            await privacy.waitFor({ state: 'visible', timeout: 15_000 })
            await privacy.scrollIntoViewIfNeeded()
            await privacy.click()
            await page
              .getByRole('heading', { name: privacyTitle, exact: true })
              .waitFor({ state: 'visible', timeout: 15_000 })
            const uploads = navRow(page, uploadsTitle)
            await uploads.waitFor({ state: 'visible', timeout: 15_000 })
            await uploads.scrollIntoViewIfNeeded()
            await uploads.click()
            await page
              .getByRole('heading', { name: uploadsTitle, exact: true })
              .waitFor({ state: 'visible', timeout: 15_000 })
            await page.getByText(feedbackLabel, { exact: false }).first().waitFor({
              state: 'visible',
              timeout: 15_000,
            })
          },
        },
      ]),
      'delete-row': defineActions([
        {
          actionId: 'delete-local',
          type: 'custom',
          title: deleteLabel,
          run: async (page) => {
            const del = page
              .getByRole('button', { name: deleteLabel, exact: true })
              .filter({ visible: true })
            await del.first().click()
            const dialog = page.locator('[role="dialog"]')
            const dialogShown = await dialog
              .waitFor({ state: 'visible', timeout: 4_000 })
              .then(() => true)
              .catch(() => false)
            if (dialogShown) {
              await dialog
                .getByRole('button', { name: deleteLabel, exact: true })
                .click()
            }
            await page.getByText(emptyLabel, { exact: false }).waitFor({
              state: 'visible',
              timeout: 15_000,
            })
          },
        },
      ]),
    },
  }
}

module.exports = { privacyUploadsFlow }
