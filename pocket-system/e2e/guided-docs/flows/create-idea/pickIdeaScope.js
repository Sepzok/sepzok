// @ts-check
const { byName, foregroundStudio } = require('../host.js')
const { hostCopy } = require('../../hostCopy.js')
const { openMakeStep } = require('../createTabs.js')

/**
 * @param {'zh-CN' | 'en'} locale
 */
function ideaScopeLabels(locale) {
  return {
    category: locale === 'en' ? 'Finance' : '财经',
    topic: locale === 'en' ? 'Cash flow' : '收支',
  }
}

/**
 * @param {import('playwright').Page} page
 * @param {string} name
 */
async function clickNamedButtonDom(page, name) {
  const btn = byName(page, name).first()
  await btn.waitFor({ state: 'visible', timeout: 15_000 })
  await btn.click()
}

/**
 * Landing and confirm share the same label; Playwright's click retries the
 * locator after the first tap remounts (or disables) the button.
 *
 * @param {import('playwright').Page} page
 * @param {string} lucky
 */
async function clickLuckyDom(page, lucky) {
  const root = foregroundStudio(page)
  const tap = root.locator('[data-testid="create-idea-spot-tap"]')
  if (await tap.count()) {
    await clickIdeaSpotTap(page)
    return
  }
  const spot = root.locator('[data-testid="create-idea-spot-refresh"]')
  if (await spot.count()) {
    await spot.first().waitFor({ state: 'visible', timeout: 15_000 })
    await page.waitForFunction(() => {
      const fg = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      const el = fg?.querySelector('[data-testid="create-idea-spot-refresh"]')
      return Boolean(
        el instanceof HTMLButtonElement && !el.disabled && el.offsetParent,
      )
    }, null, { timeout: 15_000 })
    await spot.first().click()
    return
  }
  await clickNamedButtonDom(page, lucky)
}

/**
 * Empty create lands with scope closed. Open inspire so theme-tab spark
 * chips are ready for catalog picks.
 *
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function ensureIdeaScopeOpen(page, locale) {
  const root = foregroundStudio(page)
  const bench = root.locator('[data-testid="create-idea-bench"]')
  if (await bench.first().isVisible().catch(() => false)) {
    await bench.first().waitFor({ state: 'visible', timeout: 20_000 })
    return
  }
  // Blank create lands on chat with「找灵感」; prefer that one-tap path.
  const chatInspire = root.locator(
    '[data-testid="create-process-page"] [data-testid="create-inspire-open"]',
  )
  if (await chatInspire.first().isVisible().catch(() => false)) {
    await chatInspire.first().click()
  } else {
    await openMakeStep(root, 'idea')
    const inspireOpen = root.locator('[data-testid="create-inspire-open"]')
    await inspireOpen.first().waitFor({ state: 'visible', timeout: 15_000 })
    await inspireOpen.first().click()
  }
  await bench.first().waitFor({ state: 'visible', timeout: 20_000 })
}

/**
 * Pick catalog parent + child on the theme (fixed direction) chips.
 * Empty create no longer uses a separate「用途」tab or lucky landing.
 *
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {string} lucky
 */
async function pickIdeaScope(page, locale, lucky) {
  const { category, topic } = ideaScopeLabels(locale)
  await ensureIdeaScopeOpen(page, locale)
  await page.waitForFunction(
    ({ luckyName, categoryName, startName }) => {
      const dock = document.querySelector('.studio-create-im-commands')
      const choice = document.querySelector(
        '.studio-create-im-spark-fixed .studio-create-im-choice, .studio-create-im-choice',
      )
      if (!dock || !choice) return false
      const dockLabels = [...dock.querySelectorAll('button')].map((el) =>
        el.innerText.trim(),
      )
      const choiceLabels = [...choice.querySelectorAll('button')].map((el) =>
        el.innerText.trim(),
      )
      const hasFire =
        dockLabels.includes(luckyName) || dockLabels.includes(startName)
      return (
        hasFire &&
        !choiceLabels.includes(luckyName) &&
        choiceLabels.includes(categoryName) &&
        !dockLabels.includes(categoryName)
      )
    },
    {
      luckyName: lucky,
      categoryName: category,
      startName: hostCopy(locale, 'chrome.createGuide.brief.start'),
    },
    { timeout: 15_000 },
  )
  const head = page.locator('.studio-create-im-scope-head')
  const multi = page.locator('.studio-create-im-multi')
  await head.waitFor({ state: 'visible', timeout: 15_000 })
  await multi.waitFor({ state: 'visible', timeout: 15_000 })
  const picks = page.locator('.studio-create-im-scope-picks')
  await picks.waitFor({ state: 'visible', timeout: 15_000 })
  const prefLabel = locale === 'en' ? 'Light app' : '轻应用'
  const openingPicks = await picks.innerText()
  if (!openingPicks.includes(prefLabel)) {
    throw new Error('create-idea: live preference tokens are missing')
  }
  if (openingPicks.includes(locale === 'en' ? 'Not selected' : '还没选')) {
    throw new Error('create-idea: pick strip explains empty state')
  }
  const picksPinned = await page.evaluate(() => {
    const cascade = document.querySelector('.studio-create-im-cascade')
    const picksEl = document.querySelector('.studio-create-im-scope-picks')
    const bodyEl = document.querySelector('.studio-create-im-scope-body')
    const headEl = document.querySelector('.studio-create-im-scope-head')
    if (!cascade || !picksEl || !bodyEl || !headEl) return false
    if (bodyEl.contains(picksEl) || headEl.contains(picksEl)) return false
    const children = [...cascade.children]
    return children.indexOf(picksEl) < children.indexOf(headEl)
  })
  if (!picksPinned) {
    throw new Error('create-idea: pick strip is not above the tabs')
  }
  const wraps = await page.evaluate(() => {
    const picksEl = document.querySelector('.studio-create-im-scope-picks')
    if (!(picksEl instanceof HTMLElement)) return false
    const style = getComputedStyle(picksEl)
    if (style.flexWrap !== 'wrap') return false
    return picksEl.scrollWidth <= picksEl.clientWidth + 1
  })
  if (!wraps) {
    throw new Error('create-idea: pick strip scrolls horizontally')
  }
  if ((await page.locator('.studio-create-im-multi-row').count()) !== 0) {
    throw new Error('create-idea: multi-select still occupies a dedicated row')
  }
  const aligned = await page.evaluate(() => {
    const headEl = document.querySelector('.studio-create-im-scope-head')
    const tabsEl = document.querySelector('.studio-create-im-scope-tabs')
    const multiEl = document.querySelector('.studio-create-im-multi')
    if (!headEl || !tabsEl || !multiEl || !headEl.contains(multiEl)) return false
    const tabsBox = tabsEl.getBoundingClientRect()
    const multiBox = multiEl.getBoundingClientRect()
    return Math.abs(tabsBox.top - multiBox.top) < 12
  })
  if (!aligned) {
    throw new Error('create-idea: multi-select is not on the category tab row')
  }
  await clickNamedButtonDom(page, category)
  await byName(page, topic).waitFor({ state: 'visible', timeout: 15_000 })
  const topicInView = await page.evaluate((name) => {
    const body = document.querySelector('.studio-create-im-scope-body')
    const btn = [...document.querySelectorAll('button')].find(
      (el) => el.innerText.trim() === name,
    )
    if (!body || !btn) return false
    const area = body.getBoundingClientRect()
    const chip = btn.getBoundingClientRect()
    return chip.top >= area.top - 1 && chip.bottom <= area.bottom + 1
  }, topic)
  if (!topicInView) {
    throw new Error(`create-idea: topic ${topic} requires scrolling the picker`)
  }
  await clickNamedButtonDom(page, topic)
  const picked = await picks.innerText()
  if (!picked.includes(topic)) {
    throw new Error(`create-idea: pick strip does not show ${topic}`)
  }
  if (!picked.includes(category)) {
    throw new Error(`create-idea: pick strip does not show parent ${category}`)
  }
  const gameInPrefs = await page.evaluate((label) => {
    const group = document.querySelector(
      '.studio-create-im-scope-pick-group[data-kind="pref"]',
    )
    if (!group) return false
    return [...group.querySelectorAll('.studio-create-im-scope-pick-go')].some(
      (el) => el.textContent.trim() === label,
    )
  }, locale === 'en' ? 'Game' : '游戏')
  if (gameInPrefs) {
    throw new Error('create-idea: game leaked into preference picks')
  }
  if (!picked.includes(prefLabel)) {
    throw new Error('create-idea: pick strip dropped preference tokens')
  }
}

/**
 * Wait until the idea workbench spot has copy (optionally a title).
 * @param {import('playwright').Page} page
 * @param {string} [title]
 */
async function waitIdeaSpot(page, title) {
  const root = foregroundStudio(page)
  const spot = root.locator('[data-testid="create-idea-spot"]')
  const slow = Boolean(page.__androidSurface)
  await spot.first().waitFor({ state: 'visible', timeout: slow ? 45_000 : 20_000 })
  try {
    await page.waitForFunction(
      (want) => {
        const fg = document.querySelector(
          '.studio-session-host[data-park-mode="foreground"]',
        )
        const el = fg?.querySelector('[data-testid="create-idea-spot"]')
        if (!el) return false
        if (el.classList.contains('is-loading')) return false
        const titleEl = el.querySelector('.studio-idea-spot-title')
        const text = ((titleEl && titleEl.textContent) || '').trim()
        if (text.length < 2) return false
        return want ? text.includes(want) : true
      },
      title || '',
      { timeout: slow ? 120_000 : 60_000 },
    )
  } catch (err) {
    const snap = await page
      .evaluate(() => {
        const fg = document.querySelector(
          '.studio-session-host[data-park-mode="foreground"]',
        )
        const el = fg?.querySelector('[data-testid="create-idea-spot"]')
        return {
          title: (
            el?.querySelector('.studio-idea-spot-title')?.textContent || ''
          ).trim(),
          loading: Boolean(el?.classList.contains('is-loading')),
          className: el?.className || '',
        }
      })
      .catch(() => null)
    const message = err instanceof Error ? err.message : String(err)
    throw new Error(
      `idea spot not ready${title ? ` (${title})` : ''}: ${JSON.stringify(snap)}\n${message}`,
    )
  }
  return spot.first()
}

async function clickIdeaSpotTap(page) {
  const root = foregroundStudio(page)
  const tap = root.locator('[data-testid="create-idea-spot-tap"]')
  if (await tap.count()) {
    await tap.first().waitFor({ state: 'visible', timeout: 15_000 })
    await page.waitForFunction(() => {
      const fg = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      const el = fg?.querySelector('[data-testid="create-idea-spot-tap"]')
      return Boolean(
        el instanceof HTMLButtonElement && !el.disabled && el.offsetParent,
      )
    }, null, { timeout: 15_000 })
    await tap.first().click()
    return
  }
  const refresh = root.locator('[data-testid="create-idea-spot-refresh"]')
  await refresh.first().waitFor({ state: 'visible', timeout: 15_000 })
  await refresh.first().click()
}

/**
 * Scope is already open on empty create — tap the idle card to generate.
 *
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {string} [_lucky]
 */
async function openIdeaScopeAndFire(page, locale, _lucky) {
  await ensureIdeaScopeOpen(page, locale)
  await clickIdeaSpotTap(page)
  await waitIdeaSpot(page)
}

/**
 * Prefer the lucky chip when present; otherwise type the label and send
 * (open-scope command bar is 开始制作, not 帮我想一个).
 *
 * @param {import('playwright').Page} page
 * @param {string} lucky
 * @param {'zh-CN' | 'en'} [locale]
 */
async function fireLuckyAfterScope(page, lucky, locale) {
  const root = foregroundStudio(page)
  const spot = root.locator('[data-testid="create-idea-spot-refresh"]')
  if (await spot.count()) {
    await clickLuckyDom(page, lucky)
    return
  }
  const btn = byName(page, lucky).first()
  if (await btn.isVisible().catch(() => false)) {
    await page.waitForFunction(
      (name) => {
        const el = [...document.querySelectorAll('button')].find(
          (row) => row.innerText.trim() === name && row.offsetParent,
        )
        return Boolean(el && !el.disabled)
      },
      lucky,
      { timeout: 15_000 },
    )
    await clickLuckyDom(page, lucky)
    return
  }
  const loc = locale || 'zh-CN'
  const { revealCreateComposer } = require('../create-expense/index.js')
  await revealCreateComposer(page, loc)
  const box = foregroundStudio(page)
    .locator('.studio-create-sheet-foot textarea')
    .first()
  await box.click({ timeout: 8_000 })
  await box.fill('')
  await box.pressSequentially(lucky, { delay: 12, timeout: 30_000 })
  const send = hostCopy(loc, 'studio.action.send')
  await clickNamedButtonDom(page, send)
}

module.exports = {
  ideaScopeLabels,
  pickIdeaScope,
  fireLuckyAfterScope,
  openIdeaScopeAndFire,
  ensureIdeaScopeOpen,
  waitIdeaSpot,
  clickIdeaSpotTap,
  clickLuckyDom,
  clickNamedButtonDom,
}
