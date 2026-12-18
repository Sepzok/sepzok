// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { frameOnly } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

assertKeyInBothLocales('chrome.tab.home')
assertKeyInBothLocales('chrome.inviteGate.title')

/**
 * Guest skip (`pocket-e2e-auth=guest`): home without a session.
 * Pair of account-login, which must stay on the invite page.
 *
 * @param {'zh-CN' | 'en'} locale
 */
function guestHomeFlow(locale) {
  const home = hostCopy(locale, 'chrome.tab.home')
  const inviteTitle = hostCopy(locale, 'chrome.inviteGate.title')
  return {
    id: `guest-home-${locale}`,
    flowId: 'guest-home',
    title: locale === 'en' ? 'Guest home' : '访客首页',
    articleId: 'home-inuse',
    locale,
    auth: 'guest',
    chapterTitles: { home: locale === 'en' ? 'Home' : '首页' },
    stepMeta: [{ stepId: 'open-home', title: home, chapterId: 'home' }],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'guest' })
      await waitDock(page, locale)
      return {}
    },
    steps: {
      'open-home': frameOnly({
        title: home,
        getTarget: (page) =>
          page
            .locator('.in-use-home, .apps-icon-grid, .pocket-empty')
            .filter({ visible: true })
            .first(),
      }),
    },
    async assert(page) {
      await waitDock(page, locale)
      const invite = page.getByRole('heading', {
        name: inviteTitle,
        exact: true,
      })
      if ((await invite.count()) > 0) {
        throw new Error('guest-home: invite page must not show when auth=guest')
      }
      if ((await tab(page, 'home').count()) < 1) {
        throw new Error('guest-home: expected home after guest skip')
      }
      await page.waitForFunction(
        () => {
          const probe = window['__sepzokHostProbe']
          return Boolean(probe && typeof probe.snapshot === 'function')
        },
        undefined,
        { timeout: 20_000 },
      )
      const snap = await page.evaluate(() => {
        const probe = window['__sepzokHostProbe']
        if (!probe || typeof probe.snapshot !== 'function') {
          return { error: 'no_probe' }
        }
        return probe.snapshot()
      })
      if (!snap || snap.error === 'no_probe') {
        throw new Error('guest-home: expected host probe')
      }
      if (snap.hasToken) {
        throw new Error('guest-home: guest must not write a session')
      }
      if (snap.inviteOpen) {
        throw new Error('guest-home: invite page must be settled')
      }
      if (/eyJ|sessionToken/.test(JSON.stringify(snap))) {
        throw new Error('guest-home: snapshot leaked a token')
      }
      const remix = page.locator('.in-use-home .home-remix-card')
      const icons = page.locator('.in-use-home .apps-icon-cell, .in-use-home .apps-screen-pager .apps-icon-name')
      const remixCount = await remix.count()
      const iconCount = await icons.count()
      if (iconCount === 0) {
        if (remixCount !== 4) {
          throw new Error(`guest-home: expected 4 remix cards on empty home, got ${remixCount}`)
        }
        const box = await remix.first().boundingBox()
        if (!box || box.height < 8 || box.width < 8) {
          throw new Error('guest-home: remix cards must be visible, not zero-size')
        }
      } else if (remixCount > 0 && remixCount !== 4) {
        throw new Error(`guest-home: expected 4 remix cards, got ${remixCount}`)
      }
      const wallpaperLabel = page
        .locator(
          '.in-use-home--launcher .apps-icon-name, .in-use-home--launcher .home-remix-title',
        )
        .first()
      if ((await wallpaperLabel.count()) < 1) {
        throw new Error('guest-home: expected a wallpaper label')
      }
      const paint = await wallpaperLabel.evaluate((el) => {
        const style = getComputedStyle(el)
        const tone = document.documentElement.getAttribute('data-host-wallpaper-tone')
        return {
          tone,
          color: style.color,
          shadow: style.textShadow,
          stroke: style.webkitTextStrokeWidth || style.getPropertyValue('-webkit-text-stroke-width'),
        }
      })
      const lightInk = paint.tone !== 'dark'
      if (lightInk) {
        if (paint.color !== 'rgb(15, 23, 42)') {
          throw new Error(
            `guest-home: light wallpaper label must be dark ink, got ${paint.color}`,
          )
        }
        if (!/rgba?\(\s*255,\s*255,\s*255/.test(paint.shadow)) {
          throw new Error(
            `guest-home: light wallpaper label must use a light shadow, got ${paint.shadow}`,
          )
        }
      } else if (paint.color !== 'rgb(248, 250, 252)') {
        throw new Error(
          `guest-home: dark wallpaper label must be white, got ${paint.color}`,
        )
      } else if (!/rgba?\(\s*0,\s*0,\s*0/.test(paint.shadow)) {
        throw new Error(
          `guest-home: dark wallpaper label must use a dark shadow, got ${paint.shadow}`,
        )
      }
      const blurPx = [...paint.shadow.matchAll(/(\d+(?:\.\d+)?)px/g)]
        .map((m) => Number(m[1]))
        .sort((a, b) => b - a)[0]
      if (!(blurPx <= 2.5)) {
        throw new Error(
          `guest-home: wallpaper label shadow blur must be <= 2.5px, got ${paint.shadow}`,
        )
      }
      const strokePx = Number.parseFloat(String(paint.stroke || '0'))
      if (!(strokePx > 0 && strokePx <= 1)) {
        throw new Error(
          `guest-home: wallpaper label must use a hairline glyph stroke, got ${paint.stroke}`,
        )
      }
    },
  }
}

module.exports = { guestHomeFlow }
