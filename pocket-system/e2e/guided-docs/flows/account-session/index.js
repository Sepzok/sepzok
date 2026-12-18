// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

assertKeyInBothLocales('settings.hub.accountCloud')
assertKeyInBothLocales('settings.page.online.account')
assertKeyInBothLocales('settings.cloud.account.logout')
assertKeyInBothLocales('settings.root.user.signedOut')
assertKeyInBothLocales('chrome.inviteGate.phonePlaceholder')
assertKeyInBothLocales('settings.online.legal.reconsentTitle')

/**
 * Signed-in settings chrome must open the account page, not the login form.
 * Soft-copyright uses the still for「账号与登录（已登录）」.
 *
 * @param {'zh-CN' | 'en'} locale
 */
function accountSessionFlow(locale) {
  const accountCloud = hostCopy(locale, 'settings.hub.accountCloud')
  const accountTitle = hostCopy(locale, 'settings.page.online.account')
  const logout = hostCopy(locale, 'settings.cloud.account.logout')
  const signedOut = hostCopy(locale, 'settings.root.user.signedOut')
  const phonePh = hostCopy(locale, 'chrome.inviteGate.phonePlaceholder')
  const reconsentTitle = hostCopy(locale, 'settings.online.legal.reconsentTitle')
  return {
    id: `account-session-${locale}`,
    flowId: 'account-session',
    title: locale === 'en' ? 'Signed-in account page' : '已登录账号页',
    locale,
    auth: 'session',
    needs: 'commercial',
    chapterTitles: { account: accountTitle },
    stepMeta: [{ stepId: 'open-account', title: accountTitle, chapterId: 'account' }],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await tab(page, 'settings').click()
      const title = page.locator('.host-page-title').filter({ visible: true }).first()
      await title.waitFor({ state: 'visible', timeout: 15_000 })
      const titleText = ((await title.textContent()) || '').trim()
      if (!titleText || titleText === signedOut) {
        throw new Error(`account-session: settings title must be signed in, got ${titleText}`)
      }
      // Account leaf is empty under「无线上」; seed official before opening.
      await page.evaluate(() => {
        const key = 'sepzok.cloud.service.v1'
        let prev = {}
        try {
          prev = JSON.parse(localStorage.getItem(key) || '{}') || {}
        } catch {
          prev = {}
        }
        localStorage.setItem(
          key,
          JSON.stringify({
            ...prev,
            profile: 'official',
            autoUpload: false,
          }),
        )
        window.dispatchEvent(new Event('pocket-service-profile'))
      })
      return {}
    },
    steps: {
      'open-account': defineActions([
        {
          actionId: 'open-hub',
          type: 'custom',
          title: accountCloud,
          run: async (page) => {
            await page
              .getByText(accountCloud, { exact: true })
              .filter({ visible: true })
              .first()
              .click()
            await page
              .locator('.settings-nav-bar-title')
              .getByText(accountCloud, { exact: true })
              .waitFor({ state: 'visible', timeout: 15_000 })
          },
        },
        {
          actionId: 'session',
          type: 'custom',
          title: accountTitle,
          captureStill: true,
          run: async (page, session) => {
            await page
              .getByText(accountTitle, { exact: true })
              .filter({ visible: true })
              .first()
              .click()
            await page
              .locator('.settings-nav-bar-title')
              .getByText(accountTitle, { exact: true })
              .waitFor({ state: 'visible', timeout: 15_000 })
            if ((await page.locator('.settings-auth-stage').count()) > 0) {
              throw new Error('account-session: signed-in chrome opened the login form')
            }
            if ((await page.getByPlaceholder(phonePh).count()) > 0) {
              throw new Error('account-session: phone login must stay hidden')
            }
            if (
              (await page.getByText(reconsentTitle, { exact: true }).count()) > 0
            ) {
              throw new Error('account-session: must not show legal reconsent')
            }
            if (
              (await page.getByTestId('legal-consent-required').count()) > 0
            ) {
              throw new Error(
                'account-session: signed-in page must not show unchecked legal consent',
              )
            }
            const logoutBtn = page
              .getByRole('button', { name: logout, exact: true })
              .filter({ visible: true })
              .first()
            await logoutBtn.waitFor({ state: 'visible', timeout: 15_000 })
            return session.docClick(page, logoutBtn, {
              click: false,
              label: 'account-session',
            })
          },
        },
      ]),
    },
    async assert(page) {
      if ((await page.locator('.settings-auth-stage').count()) > 0) {
        throw new Error('account-session: login form still on the account page')
      }
      if ((await page.getByText(reconsentTitle, { exact: true }).count()) > 0) {
        throw new Error('account-session: reconsent still visible')
      }
      await page
        .getByRole('button', { name: logout, exact: true })
        .filter({ visible: true })
        .first()
        .waitFor({ state: 'visible' })
    },
  }
}

module.exports = { accountSessionFlow }
