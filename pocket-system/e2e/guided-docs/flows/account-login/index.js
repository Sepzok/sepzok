// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const {
  E2E_AUTH_INVITE,
  E2E_AUTH_PHONE,
  E2E_AUTH_SMS,
} = require('../../authFixture.js')
const { clickBracket, defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

assertKeyInBothLocales('chrome.inviteGate.sendSms')
assertKeyInBothLocales('chrome.inviteGate.redeem')
assertKeyInBothLocales('chrome.inviteGate.phonePlaceholder')

/**
 * @param {'zh-CN' | 'en'} locale
 */
function accountLoginFlow(locale) {
  const sendSms = hostCopy(locale, 'chrome.inviteGate.sendSms')
  const redeem = hostCopy(locale, 'chrome.inviteGate.redeem')
  const phonePh = hostCopy(locale, 'chrome.inviteGate.phonePlaceholder')
  const smsPh = hostCopy(locale, 'chrome.inviteGate.smsPlaceholder')
  const invitePh = hostCopy(locale, 'chrome.inviteGate.codePlaceholder')
  return {
    id: `account-login-${locale}`,
    flowId: 'account-login',
    title: locale === 'en' ? 'Mock login' : '模拟登录',
    articleId: 'account-login',
    locale,
    auth: 'login',
    needs: 'commercial',
    chapterTitles: { login: locale === 'en' ? 'Sign in' : '登录' },
    stepMeta: [
      { stepId: 'wrong-sms', title: sendSms, chapterId: 'login' },
      { stepId: 'login', title: redeem, chapterId: 'login' },
    ],
    async prepareState(page, _session, ctx) {
      const cloudHits = []
      page.on('request', (req) => {
        const url = req.url()
        if (
          /\/v1\/auth\//.test(url) ||
          /\/phone\/(login|send-code)/.test(url)
        ) {
          cloudHits.push(url)
        }
      })
      await gotoHost(page, ctx.origin, { locale, auth: 'login' })
      await page
        .getByRole('heading', {
          name: hostCopy(locale, 'chrome.inviteGate.title'),
          exact: true,
        })
        .waitFor({ state: 'visible', timeout: 20_000 })
      // Invite gate starts collapsed; open the phone form.
      if (!(await page.getByPlaceholder(phonePh).isVisible().catch(() => false))) {
        await page
          .locator('.invite-gate-secondary')
          .filter({ hasText: redeem })
          .click()
      }
      await page.getByPlaceholder(phonePh).waitFor({ state: 'visible', timeout: 20_000 })
      const legal = page.getByTestId('legal-consent-checkbox')
      if ((await legal.count()) > 0) {
        const checked = await legal.isChecked().catch(() => false)
        if (!checked) await legal.check()
      }
      if ((await tab(page, 'home').count()) > 0) {
        throw new Error('account-login: invite page must show when auth=login')
      }
      return { cloudHits }
    },
    steps: {
      'wrong-sms': defineActions([
        {
          actionId: 'before',
          type: 'move',
          title: sendSms,
          captureStill: true,
          run: async (page, session) => {
            await page.getByPlaceholder(phonePh).fill(E2E_AUTH_PHONE)
            const btn = page.getByRole('button', { name: sendSms })
            return session.docClick(page, btn, { click: false, label: sendSms })
          },
        },
        {
          actionId: 'send-and-fail',
          type: 'custom',
          title: locale === 'en' ? 'Wrong code' : '错验证码',
          run: async (page) => {
            await page.getByRole('button', { name: sendSms }).click()
            const invite = page.getByPlaceholder(invitePh)
            if (await invite.count()) await invite.fill(E2E_AUTH_INVITE)
            await page.getByPlaceholder(smsPh).fill('111111')
            const phoneFit = await page.getByPlaceholder(phonePh).evaluate((el) => ({
              value: el instanceof HTMLInputElement ? el.value : '',
              clientWidth: el.clientWidth,
              scrollWidth: el.scrollWidth,
            }))
            if (phoneFit.value !== E2E_AUTH_PHONE) {
              throw new Error(
                `account-login: phone value ${phoneFit.value} !== ${E2E_AUTH_PHONE}`,
              )
            }
            if (phoneFit.scrollWidth > phoneFit.clientWidth + 1) {
              throw new Error(
                `account-login: phone input clips ${phoneFit.scrollWidth}px > ${phoneFit.clientWidth}px`,
              )
            }
            await page.getByRole('button', { name: redeem }).click()
            await page.getByPlaceholder(phonePh).waitFor({ state: 'visible' })
            if ((await tab(page, 'home').count()) > 0) {
              throw new Error('account-login: wrong sms must stay on the form')
            }
          },
        },
        {
          actionId: 'after',
          type: 'move',
          title: redeem,
          captureStill: true,
          run: async (page, session) => {
            const btn = page.getByRole('button', { name: redeem })
            return session.docClick(page, btn, { click: false, label: redeem })
          },
        },
      ]),
      login: clickBracket({
        beforeTitle: redeem,
        clickTitle: redeem,
        afterTitle: hostCopy(locale, 'chrome.tab.home'),
        prep: async (page) => {
          await page.getByPlaceholder(phonePh).fill(E2E_AUTH_PHONE)
          const invite = page.getByPlaceholder(invitePh)
          if (await invite.count()) await invite.fill(E2E_AUTH_INVITE)
          await page.getByPlaceholder(smsPh).fill(E2E_AUTH_SMS)
        },
        getTarget: (page) => page.getByRole('button', { name: redeem }),
        getAfterTarget: (page) => tab(page, 'home'),
        afterWait: async (page) => {
          await waitDock(page, locale)
        },
      }),
    },
    async assert(page, _ctx, state) {
      await waitDock(page, locale)
      if (state.cloudHits.length) {
        throw new Error(
          `account-login: expected 0 real login requests, got ${state.cloudHits.join(', ')}`,
        )
      }
    },
  }
}

module.exports = { accountLoginFlow }
