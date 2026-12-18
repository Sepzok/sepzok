// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

assertKeyInBothLocales('settings.cloud.account.login')
assertKeyInBothLocales('settings.hub.accountCloud')
assertKeyInBothLocales('settings.page.online.account')
assertKeyInBothLocales('settings.online.sessionDetails.toggle')
assertKeyInBothLocales('settings.online.sessionDetails.hint')
assertKeyInBothLocales('chrome.inviteGate.phonePlaceholder')
assertKeyInBothLocales('settings.cloud.account.emailPlaceholder')
assertKeyInBothLocales('settings.online.legal.signInConfirmTitle')
assertKeyInBothLocales('prompts.modal.cancel')
assertKeyInBothLocales('settings.hint.open')
assertKeyInBothLocales('chrome.inviteGate.sendSms')

/**
 * Settings → Account: one phone form, then legal, then primary Sign in.
 *
 * @param {'zh-CN' | 'en'} locale
 */
function accountSettingsLoginFlow(locale) {
  const signIn = hostCopy(locale, 'settings.cloud.account.login')
  const accountCloud = hostCopy(locale, 'settings.hub.accountCloud')
  const accountTitle = hostCopy(locale, 'settings.page.online.account')
  const phoneTitle = locale === 'en' ? 'Phone form' : '手机号表单'
  const sessionToggle = hostCopy(locale, 'settings.online.sessionDetails.toggle')
  const sessionHint = hostCopy(locale, 'settings.online.sessionDetails.hint')
  const phonePh = hostCopy(locale, 'chrome.inviteGate.phonePlaceholder')
  const emailPh = hostCopy(locale, 'settings.cloud.account.emailPlaceholder')
  const hintOpen = hostCopy(locale, 'settings.hint.open')
  const sendSms = hostCopy(locale, 'chrome.inviteGate.sendSms')
  return {
    id: `account-settings-login-${locale}`,
    flowId: 'account-settings-login',
    title: locale === 'en' ? 'Account sign-in layout' : '账号登录排列',
    locale,
    auth: 'guest',
    needs: 'commercial',
    chapterTitles: { account: accountTitle },
    stepMeta: [{ stepId: 'phone-form', title: phoneTitle, chapterId: 'account' }],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'guest' })
      await waitDock(page, locale)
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
      await tab(page, 'settings').click()
      await page
        .getByText(accountCloud, { exact: true })
        .filter({ visible: true })
        .first()
        .click()
      await page
        .locator('.settings-nav-bar-title')
        .getByText(accountTitle, { exact: true })
        .waitFor({
          state: 'visible',
          timeout: 15_000,
        })
      await page.getByPlaceholder(phonePh).waitFor({ state: 'visible', timeout: 15_000 })
      return {}
    },
    steps: {
      'phone-form': defineActions([
        {
          actionId: 'phone-only',
          type: 'custom',
          title: phoneTitle,
          // Soft-copyright「账号与登录（未登录）」uses this still.
          captureStill: true,
          run: async (page, session) => {
            await page.getByPlaceholder(phonePh).waitFor({ state: 'visible' })
            if ((await page.getByPlaceholder(emailPh).count()) > 0) {
              throw new Error('account-settings-login: password fields must not stack under phone')
            }
            const signIns = page.locator('.btn-primary').filter({
              hasText: signIn,
              visible: true,
            })
            if ((await signIns.count()) !== 1) {
              throw new Error(
                `account-settings-login: expected one Sign in on phone, got ${await signIns.count()}`,
              )
            }
            if (
              (await page
                .locator('.settings-action-row')
                .filter({ hasText: signIn, visible: true })
                .count()) > 0
            ) {
              throw new Error('account-settings-login: Sign in must be a primary button')
            }
            const legalRequired = page.getByTestId('legal-consent-required')
            const experienceOptional = page.getByTestId(
              'experience-consent-optional',
            )
            await legalRequired.waitFor({ state: 'visible' })
            await experienceOptional.waitFor({ state: 'visible' })
            if ((await page.getByTestId('legal-consent-checkbox').count()) !== 1) {
              throw new Error('account-settings-login: expected one required legal checkbox')
            }
            if (
              (await page.getByTestId('experience-consent-checkbox').count()) !== 1
            ) {
              throw new Error(
                'account-settings-login: expected one optional experience checkbox',
              )
            }
            const logo = page.locator('.settings-auth-logo').filter({ visible: true })
            await logo.waitFor({ state: 'visible' })
            const logoImg = logo.locator('img.brand-logo[src="/favicon.svg"]')
            await logoImg.waitFor({ state: 'visible' })
            const navBox = await page.locator('.settings-nav-bar').boundingBox()
            const logoBox = await logo.boundingBox()
            const formBox = await page.getByPlaceholder(phonePh).boundingBox()
            const legalBox = await legalRequired.boundingBox()
            const experienceBox = await experienceOptional.boundingBox()
            const signBox = await signIns.first().boundingBox()
            if (
              !navBox ||
              !logoBox ||
              !formBox ||
              !legalBox ||
              !experienceBox ||
              !signBox
            ) {
              throw new Error(
                'account-settings-login: missing logo / form / legal / experience / sign-in box',
              )
            }
            if (
              !(
                logoBox.y < formBox.y &&
                formBox.y < legalBox.y &&
                legalBox.y < experienceBox.y &&
                experienceBox.y < signBox.y
              )
            ) {
              throw new Error(
                `account-settings-login: expected logo→form→legal→experience→Sign in, got logo=${logoBox.y} form=${formBox.y} legal=${legalBox.y} experience=${experienceBox.y} sign=${signBox.y}`,
              )
            }
            const navBottom = navBox.y + navBox.height
            if (!(logoBox.y > navBottom + 40)) {
              throw new Error(
                `account-settings-login: signed-out block must sit in the middle, not under the nav (logo=${logoBox.y} navBottom=${navBottom})`,
              )
            }
            if ((await page.locator('.settings-auth-stage .settings-group-card').count()) > 0) {
              throw new Error(
                'account-settings-login: signed-out form must not sit in a settings-group-card',
              )
            }
            if ((await page.locator('.settings-auth-secondary').count()) > 0) {
              throw new Error('account-settings-login: recover action must stay off phone login')
            }
            const formEl = page.locator('.settings-auth-form .form-field-group').first()
            const formBoxOuter = await formEl.boundingBox()
            if (!formBoxOuter) {
              throw new Error('account-settings-login: missing form box for edge check')
            }
            const leftDrift = Math.max(
              Math.abs(formBoxOuter.x - legalBox.x),
              Math.abs(formBoxOuter.x - signBox.x),
            )
            if (leftDrift > 1) {
              throw new Error(
                `account-settings-login: form / consents / Sign in left edges must match (form=${formBoxOuter.x} legal=${legalBox.x} sign=${signBox.x})`,
              )
            }
            const sendBtn = page.locator('.form-field-row-action').filter({
              hasText: sendSms,
              visible: true,
            })
            await sendBtn.waitFor({ state: 'visible' })
            await page.getByPlaceholder(phonePh).fill('13800138000')
            const invitePh = hostCopy(locale, 'chrome.inviteGate.codePlaceholder')
            const smsPh = hostCopy(locale, 'chrome.inviteGate.smsPlaceholder')
            const inviteField = page.getByPlaceholder(invitePh)
            if ((await inviteField.count()) > 0) await inviteField.fill('12345678')
            const smsField = page.getByPlaceholder(smsPh)
            if ((await smsField.count()) > 0) await smsField.fill('123456')
            const signInBtn = signIns.first()
            if (await signInBtn.isDisabled()) {
              throw new Error(
                'account-settings-login: Sign in must stay clickable when the agreement is unchecked',
              )
            }
            const enabledBg = await signInBtn.evaluate((el) => {
              const bg = getComputedStyle(el).backgroundColor
              const accent = getComputedStyle(document.documentElement)
                .getPropertyValue('--color-accent')
                .trim()
              const probe = document.createElement('span')
              probe.style.color = accent
              document.body.appendChild(probe)
              const expected = getComputedStyle(probe).color
              probe.remove()
              return {
                bg,
                expected,
                match: bg === expected,
                disabled: el.hasAttribute('disabled'),
              }
            })
            if (enabledBg.disabled || !enabledBg.match) {
              throw new Error(
                `account-settings-login: unchecked agreement must keep the solid sign-in fill (bg=${enabledBg.bg} expected=${enabledBg.expected})`,
              )
            }
            const authHits = []
            const onAuth = (req) => {
              const url = req.url()
              if (/\/v1\/auth\//.test(url) || /\/phone\/login/.test(url)) authHits.push(url)
            }
            page.on('request', onAuth)
            await signInBtn.click()
            const dialog = page.getByRole('dialog', {
              name: hostCopy(locale, 'settings.online.legal.signInConfirmTitle'),
            })
            await dialog.waitFor({ state: 'visible', timeout: 5_000 })
            await dialog
              .getByRole('button', { name: hostCopy(locale, 'prompts.modal.cancel') })
              .click()
            await dialog.waitFor({ state: 'hidden', timeout: 5_000 })
            if (await page.getByTestId('legal-consent-checkbox').isChecked()) {
              throw new Error(
                'account-settings-login: cancel must leave the agreement unchecked',
              )
            }
            if (authHits.length > 0) {
              throw new Error(
                `account-settings-login: unchecked sign-in must not request login (${authHits.join(',')})`,
              )
            }
            page.off('request', onAuth)
            const sendColorInfo = await sendBtn.evaluate((el) => {
              const c = getComputedStyle(el).color
              const a = getComputedStyle(document.documentElement)
                .getPropertyValue('--color-accent')
                .trim()
              const probe = document.createElement('span')
              probe.style.color = a
              document.body.appendChild(probe)
              const expected = getComputedStyle(probe).color
              probe.remove()
              return { color: c, accent: a, expected, match: c === expected }
            })
            if (!sendColorInfo.match) {
              throw new Error(
                `account-settings-login: send-code must use accent when phone is filled (color=${sendColorInfo.color} expected=${sendColorInfo.expected} accent=${sendColorInfo.accent})`,
              )
            }
            if (
              (await page
                .getByTestId('experience-consent-optional')
                .locator('.settings-hint-button')
                .count()) > 0
            ) {
              throw new Error(
                'account-settings-login: experience row explains itself in the line below, without a help button',
              )
            }
            const wrapOk = await page.evaluate(() => {
              const chunks = [
                ...document.querySelectorAll(
                  '.settings-auth-consents .legal-consent-link-chunk',
                ),
              ]
              if (chunks.length < 2) return 'missing-chunks'
              for (const chunk of chunks) {
                if (getComputedStyle(chunk).whiteSpace !== 'nowrap') return 'wrap-allowed'
                const link = chunk.querySelector('.legal-consent-link')
                if (!link) return 'missing-link'
                const box = link.getBoundingClientRect()
                if (box.height > 28) return 'link-wrapped'
              }
              return 'ok'
            })
            if (wrapOk !== 'ok') {
              throw new Error(
                `account-settings-login: legal links must stay on one line each (${wrapOk})`,
              )
            }
            if ((await page.getByText(sessionToggle, { exact: true }).count()) > 0) {
              throw new Error('account-settings-login: session details belongs on privacy switches')
            }
            if ((await page.getByText(sessionHint, { exact: true }).count()) > 0) {
              throw new Error('account-settings-login: session details hint must stay off this page')
            }
            if ((await page.locator('.settings-auth-switch').count()) > 0) {
              throw new Error('account-settings-login: phone factor must not offer another method')
            }
            if ((await page.getByPlaceholder(emailPh).count()) > 0) {
              throw new Error('account-settings-login: email fields must stay off the phone factor')
            }
            if (!hintOpen) {
              throw new Error('account-settings-login: hint open label must resolve')
            }
            return session.docClick(page, signIns.first(), {
              click: false,
              label: 'account-login-phone',
            })
          },
        },
      ]),
    },
    async assert(page) {
      await page.getByPlaceholder(phonePh).waitFor({ state: 'visible' })
      if ((await page.getByPlaceholder(emailPh).count()) > 0) {
        throw new Error('account-settings-login: email form must stay hidden')
      }
      if ((await page.locator('.settings-auth-switch').count()) > 0) {
        throw new Error('account-settings-login: method switch must stay hidden')
      }
      if ((await page.locator('.settings-auth-secondary').count()) > 0) {
        throw new Error('account-settings-login: recover must stay hidden')
      }
    },
  }
}

module.exports = { accountSettingsLoginFlow }
