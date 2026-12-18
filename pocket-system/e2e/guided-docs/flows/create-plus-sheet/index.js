// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const {
  openCreateFromHome,
  revealCreateComposer,
} = require('../create-expense/index.js')

const FLOW_KEYS = [
  'studio.composer.plus',
  'studio.composer.attach',
  'studio.composer.flow',
  'studio.composer.flow.standard',
  'studio.composer.liveOutput',
  'studio.composer.plusTab.output',
  'studio.composer.plusTab.more',
  'studio.heavy.label',
  'studio.composer.model',
  'settings.absorb.parallel.toggle',
  'settings.absorb.jobs.toggle',
  'settings.absorb.barge.toggle',
  'settings.absorb.explore.toggle',
]
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

const SWITCH_MIN = 44

/**
 * @param {import('@playwright/test').Locator} panel
 * @param {string} label
 */
async function openPlusTab(panel, label) {
  const tab = panel.locator('[role="tab"][data-plus-tab]', { hasText: label }).first()
  await tab.waitFor({ state: 'attached', timeout: 8_000 })
  await tab.evaluate((el) => {
    const list = el.parentElement
    if (list) {
      const left = el.offsetLeft
      const right = left + el.offsetWidth
      if (left < list.scrollLeft) list.scrollLeft = left
      else if (right > list.scrollLeft + list.clientWidth) {
        list.scrollLeft = right - list.clientWidth
      }
    }
  })
  await tab.click()
  const selected = await tab.getAttribute('aria-selected')
  if (selected !== 'true') {
    throw new Error(`create-plus-sheet: tab ${label} not selected`)
  }
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function createPlusSheetFlow(locale) {
  const plus = hostCopy(locale, 'studio.composer.plus')
  const flowTab = hostCopy(locale, 'studio.composer.flow')
  const modelTab = hostCopy(locale, 'studio.composer.model')
  const outputTab = hostCopy(locale, 'studio.composer.plusTab.output')
  const standard = hostCopy(locale, 'studio.composer.flow.standard')
  const outputSwitchLabels = [
    hostCopy(locale, 'studio.composer.liveOutput'),
    hostCopy(locale, 'studio.heavy.label'),
  ]
  const flowSwitchLabels = [
    hostCopy(locale, 'settings.absorb.parallel.toggle'),
    hostCopy(locale, 'settings.absorb.jobs.toggle'),
    hostCopy(locale, 'settings.absorb.barge.toggle'),
    hostCopy(locale, 'settings.absorb.explore.toggle'),
  ]
  return {
    id: `create-plus-sheet-${locale}`,
    flowId: 'create-plus-sheet',
    title: locale === 'en' ? 'Create plus sheet' : '创建加号',
    locale,
    auth: 'session',
    extraQuery: { 'pocket-create-replay': 'expense-v1' },
    chapterTitles: {
      plus: locale === 'en' ? 'More' : '更多',
    },
    stepMeta: [
      { stepId: 'open-plus', title: plus, chapterId: 'plus' },
      { stepId: 'plus-model', title: modelTab, chapterId: 'plus' },
      { stepId: 'plus-output', title: outputTab, chapterId: 'plus' },
      { stepId: 'plus-flow', title: flowTab, chapterId: 'plus' },
    ],
    async prepareState(page, _session, ctx) {
      await openCreateFromHome(page, locale, ctx)
      await revealCreateComposer(page, locale)
      return {}
    },
    steps: {
      'open-plus': defineActions([
        {
          actionId: 'open',
          type: 'move',
          title: plus,
          captureStill: true,
          run: async (page, session) => {
            const btn = page
              .locator('.studio-create-sheet .studio-composer-plus')
              .filter({ visible: true })
              .first()
            await btn.waitFor({ state: 'visible', timeout: 15_000 })
            await session.docClick(page, btn, { label: plus })
            const panel = page.locator('.studio-plus-panel').filter({ visible: true })
            await panel.waitFor({ state: 'visible', timeout: 8_000 })
            return session.docClick(page, panel, { click: false, label: 'plus-panel' })
          },
        },
      ]),
      'plus-model': defineActions([
        {
          actionId: 'open',
          type: 'move',
          title: modelTab,
          captureStill: true,
          run: async (page, session) => {
            const panel = page.locator('.studio-plus-panel').filter({ visible: true })
            await panel.waitFor({ state: 'visible', timeout: 8_000 })
            await openPlusTab(panel, modelTab)
            await panel.locator('.studio-plus-models').waitFor({ state: 'visible', timeout: 8_000 })
            return session.docClick(page, panel, { click: false, label: 'plus-model' })
          },
        },
      ]),
      'plus-output': defineActions([
        {
          actionId: 'open',
          type: 'move',
          title: outputTab,
          captureStill: true,
          run: async (page, session) => {
            const panel = page.locator('.studio-plus-panel').filter({ visible: true })
            await panel.waitFor({ state: 'visible', timeout: 8_000 })
            await openPlusTab(panel, outputTab)
            for (const label of outputSwitchLabels) {
              await panel
                .locator('.studio-plus-switch', { hasText: label })
                .first()
                .waitFor({ state: 'visible', timeout: 8_000 })
            }
            return session.docClick(page, panel, { click: false, label: 'plus-output' })
          },
        },
      ]),
      'plus-flow': defineActions([
        {
          actionId: 'open',
          type: 'move',
          title: flowTab,
          captureStill: true,
          run: async (page, session) => {
            const panel = page.locator('.studio-plus-panel').filter({ visible: true })
            await panel.waitFor({ state: 'visible', timeout: 8_000 })
            await openPlusTab(panel, flowTab)
            const option = panel
              .locator('.studio-plus-flow-option', { hasText: standard })
              .first()
            if (await option.count()) {
              const pressed = await option.getAttribute('aria-pressed')
              if (pressed !== 'true') await option.click()
            }
            for (const label of flowSwitchLabels) {
              await panel
                .locator('.studio-plus-switch', { hasText: label })
                .first()
                .waitFor({ state: 'visible', timeout: 8_000 })
            }
            return session.docClick(page, panel, { click: false, label: 'plus-flow' })
          },
        },
      ]),
    },
    async assert(page) {
      const chip = page.locator('.studio-create-sheet .studio-model-chip')
      if ((await chip.count()) > 0) {
        throw new Error('create-plus-sheet: model chip must not sit above composer')
      }
      const picker = page.locator('.studio-model-picker')
      if ((await picker.count()) > 0) {
        throw new Error('create-plus-sheet: model picker overlay must not exist')
      }
      const panel = page.locator('.studio-plus-panel').filter({ visible: true })
      await panel.waitFor({ state: 'visible', timeout: 8_000 })
      const tablist = panel.locator('.studio-plus-tablist')
      const overflowX = await tablist.evaluate((el) => getComputedStyle(el).overflowX)
      if (overflowX !== 'auto' && overflowX !== 'scroll') {
        throw new Error(`create-plus-sheet: tablist overflow-x is ${overflowX}`)
      }
      const shrink = await panel
        .locator('.studio-plus-tab')
        .first()
        .evaluate((el) => getComputedStyle(el).flexShrink)
      if (shrink !== '0') {
        throw new Error(`create-plus-sheet: tab flex-shrink is ${shrink}`)
      }
      const tabChrome = await panel.locator('.studio-plus-tabs').evaluate((el) => {
        const style = getComputedStyle(el)
        return {
          height: style.height,
          minHeight: style.minHeight,
          maxHeight: style.maxHeight,
        }
      })
      if (tabChrome.height !== '48px' || tabChrome.minHeight !== '48px') {
        throw new Error(
          `create-plus-sheet: tab bar height is ${tabChrome.height}/${tabChrome.minHeight}`,
        )
      }
      const tabBottom = async () => {
        const box = await tablist.boundingBox()
        if (!box) throw new Error('create-plus-sheet: tablist has no box')
        return Math.round(box.y + box.height)
      }
      const firstBottom = await tabBottom()

      await openPlusTab(panel, modelTab)
      const modelBottom = await tabBottom()
      if (Math.abs(modelBottom - firstBottom) > 1) {
        throw new Error(
          `create-plus-sheet: tab bar jumped ${firstBottom} → ${modelBottom} on model`,
        )
      }
      const modelTitle = hostCopy(locale, 'studio.composer.model')
      const modelHeading = panel
        .locator('.studio-plus-section-title', { hasText: modelTitle })
        .first()
      if ((await modelHeading.count()) < 1) {
        throw new Error(`create-plus-sheet: missing model section ${modelTitle}`)
      }
      const models = panel.locator('.studio-plus-models')
      if ((await models.count()) < 1) {
        throw new Error('create-plus-sheet: missing .studio-plus-models')
      }
      if ((await panel.locator('.studio-plus-model').count()) < 1) {
        throw new Error('create-plus-sheet: missing model options')
      }
      if ((await panel.locator('.studio-plus-flow-option').count()) > 0) {
        throw new Error('create-plus-sheet: flow options must not share the model tab')
      }

      await openPlusTab(panel, outputTab)
      const outputBottom = await tabBottom()
      if (Math.abs(outputBottom - firstBottom) > 1) {
        throw new Error(
          `create-plus-sheet: tab bar jumped ${firstBottom} → ${outputBottom} on output`,
        )
      }
      if ((await panel.locator('.studio-plus-models').count()) > 0) {
        throw new Error('create-plus-sheet: models must not share the output tab')
      }
      for (const label of outputSwitchLabels) {
        const row = panel.locator('.studio-plus-switch', { hasText: label }).first()
        if ((await row.count()) < 1) {
          throw new Error(`create-plus-sheet: missing switch ${label}`)
        }
        const box = await row.boundingBox()
        if (!box || box.height < SWITCH_MIN) {
          throw new Error(
            `create-plus-sheet: "${label}" height ${box?.height ?? 0} < ${SWITCH_MIN}`,
          )
        }
      }

      await openPlusTab(panel, flowTab)
      const flowBottom = await tabBottom()
      if (Math.abs(flowBottom - firstBottom) > 1) {
        throw new Error(
          `create-plus-sheet: tab bar jumped ${firstBottom} → ${flowBottom} on flow`,
        )
      }
      if ((await panel.locator('.studio-plus-flow-option').count()) > 0) {
        throw new Error('create-plus-sheet: retired flow kinds must stay hidden')
      }
      for (const label of flowSwitchLabels) {
        const row = panel.locator('.studio-plus-switch', { hasText: label }).first()
        if ((await row.count()) < 1) {
          throw new Error(`create-plus-sheet: missing switch ${label}`)
        }
        const box = await row.boundingBox()
        if (!box || box.height < SWITCH_MIN) {
          throw new Error(
            `create-plus-sheet: "${label}" height ${box?.height ?? 0} < ${SWITCH_MIN}`,
          )
        }
      }

      const overflow = await panel
        .locator('.studio-plus-body')
        .evaluate((el) => getComputedStyle(el).overflowY)
      if (overflow !== 'auto' && overflow !== 'scroll') {
        throw new Error(`create-plus-sheet: body overflow-y is ${overflow}`)
      }

      const edges = await tablist.evaluate((el) => ({
        overflow: el.scrollWidth > el.clientWidth + 2,
        fadeEnd: el.parentElement?.classList.contains('is-overflow-end') === true,
        fadeStart: el.parentElement?.classList.contains('is-overflow-start') === true,
      }))
      if (edges.overflow && !edges.fadeEnd && !edges.fadeStart) {
        throw new Error('create-plus-sheet: overflowing tabs have no fade cue')
      }
    },
  }
}

module.exports = { createPlusSheetFlow }
