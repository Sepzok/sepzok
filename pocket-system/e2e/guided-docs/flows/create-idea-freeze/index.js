// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { byName, gotoHost } = require('../host.js')
const {
  prepareIdeaCreate,
  revealCreateComposer,
} = require('../create-expense/index.js')
const {
  fireLuckyAfterScope,
  ensureIdeaScopeOpen,
  waitIdeaSpot,
  clickIdeaSpotTap,
} = require('../create-idea/pickIdeaScope.js')

const FIRST_IDEA = '记花销'
const SECOND_IDEA = '喝水记录'
const HOLD_MS = 2500
const SAMPLE_MS = 1500

const FLOW_KEYS = ['studio.createIm.discard']
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

/**
 * @param {'zh-CN' | 'en'} locale
 */
function copy(locale) {
  return (key) => hostCopy(locale, key)
}

/**
 * Sample rAF while the idea placeholder is held. A frozen main thread
 * never returns (Playwright timeout) or yields huge gaps.
 * @param {import('playwright').Page} page
 */
async function sampleMainThreadWhileHeld(page) {
  return page.evaluate((sampleMs) => {
    return new Promise((resolve) => {
      const gaps = []
      let last = performance.now()
      const t0 = last
      const tick = (now) => {
        gaps.push(now - last)
        last = now
        if (now - t0 >= sampleMs) {
          const live = document.querySelector('.studio-im-live')
          const measure = document.querySelector('.studio-im-live-measure')
          const dots = document.querySelector('.studio-im-pending-dots')
          resolve({
            samples: gaps.length,
            maxGap: gaps.length ? Math.max(...gaps) : 0,
            apply: window.__ideaFreezeApply || 0,
            flips: window.__ideaFreezeOverflowFlips || 0,
            log: window.__ideaFreezeLog || [],
            live: live
              ? {
                  className: live.className,
                  text: (live.textContent || '').trim().slice(0, 80),
                  liveW: live.clientWidth,
                  measureW: measure ? measure.scrollWidth : 0,
                  dotsW: dots
                    ? Math.round(dots.getBoundingClientRect().width * 100) / 100
                    : 0,
                  overflow: live.classList.contains('is-overflow'),
                }
              : null,
          })
        } else {
          requestAnimationFrame(tick)
        }
      }
      requestAnimationFrame(tick)
    })
  }, SAMPLE_MS)
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function createIdeaFreezeFlow(locale) {
  const t = copy(locale)
  const lucky = t('studio.createIm.discard')

  return {
    id: `create-idea-freeze-${locale}`,
    flowId: 'create-idea-freeze',
    title: locale === 'en' ? 'Create idea freeze probe' : '创建：点子页卡死探测',
    articleIds: ['start-first'],
    locale,
    auth: 'session',
    extraQuery: {
      'pocket-create-replay': 'expense-v1',
      'pocket-create-idea-hold': String(HOLD_MS),
      'pocket-debug-idea': '1',
    },
    chapterTitles: {
      start: locale === 'en' ? 'Discard and next idea' : '丢弃换下一条',
    },
    stepMeta: [
      {
        stepId: 'type-letter',
        title: locale === 'en' ? 'Type a letter' : '输入一个字母',
        chapterId: 'start',
        articleId: 'start-first',
      },
      {
        stepId: 'lucky',
        title: lucky,
        chapterId: 'start',
        articleId: 'start-first',
      },
    ],
    async prepareState(page, _session, ctx) {
      const consoles = []
      page.on('console', (msg) => {
        const text = msg.text()
        consoles.push(text)
        if (
          text.includes('[idea-freeze]') ||
          text.includes('[pocket:main]') ||
          text.includes('ResizeObserver')
        ) {
          console.log(`  console ${msg.type()}: ${text}`)
        }
      })
      await prepareIdeaCreate(page, locale, ctx, lucky, {
        'pocket-create-idea-hold': String(HOLD_MS),
        'pocket-debug-idea': '1',
      })
      await clickIdeaSpotTap(page)
      await waitIdeaSpot(page, FIRST_IDEA)
      return { locale, consoles }
    },
    steps: {
      'type-letter': defineActions([
        {
          actionId: 'type-a',
          type: 'custom',
          title: locale === 'en' ? 'Type a letter' : '输入一个字母',
          run: async (page, _session, state) => {
            // Idea page gates the composer until「补充说明」.
            await revealCreateComposer(page, locale)
            const box = page.locator('.studio-create-sheet-foot textarea').first()
            await box.waitFor({ state: 'visible', timeout: 20_000 })
            await box.click({ timeout: 8_000 })
            try {
              await box.press('a', { timeout: 8_000 })
            } catch (err) {
              const last = (state.consoles || []).slice(-20).join('\n')
              throw new Error(
                `create-idea-freeze: typing a froze the page\n${last}\n${err instanceof Error ? err.message : err}`,
              )
            }
            let probe
            try {
              probe = await sampleMainThreadWhileHeld(page)
            } catch (err) {
              throw new Error(
                `create-idea-freeze: main thread did not paint after typing a\n${err instanceof Error ? err.message : err}`,
              )
            }
            console.log(
              `  type-letter samples=${probe.samples} maxGap=${Math.round(probe.maxGap)}`,
            )
            if (probe.samples < 20) {
              throw new Error(
                `create-idea-freeze: only ${probe.samples} rAF samples after typing a`,
              )
            }
            if (probe.maxGap > 800) {
              throw new Error(
                `create-idea-freeze: rAF gap ${Math.round(probe.maxGap)}ms after typing a`,
              )
            }
            const value = await box.inputValue()
            if (!value.includes('a')) {
              throw new Error(
                `create-idea-freeze: composer did not keep typed letter (${JSON.stringify(value)})`,
              )
            }
            try {
              await box.press('Backspace', { timeout: 8_000 })
            } catch (err) {
              throw new Error(
                `create-idea-freeze: Backspace froze the page\n${err instanceof Error ? err.message : err}`,
              )
            }
            const cleared = await box.inputValue()
            if (cleared.includes('a')) {
              throw new Error(
                `create-idea-freeze: composer still has typed letter (${JSON.stringify(cleared)})`,
              )
            }
            await box.evaluate((el) => {
              if (el instanceof HTMLElement) el.blur()
            })
          },
        },
      ]),
      lucky: defineActions([
        {
          actionId: 'open-fire-probe',
          type: 'custom',
          title: lucky,
          run: async (page) => {
            await ensureIdeaScopeOpen(page, locale)
            await fireLuckyAfterScope(page, lucky)
            let probe
            try {
              probe = await sampleMainThreadWhileHeld(page)
            } catch (err) {
              const snap = await page.evaluate(() => ({
                idea:
                  document.querySelector('[data-testid="create-idea-spot"]')
                    ?.textContent || '',
                live: document.querySelector('.studio-im-live')?.textContent || '',
                log: window.__ideaFreezeLog || [],
                apply: window.__ideaFreezeApply || 0,
              }))
              throw new Error(
                `create-idea-freeze: main thread did not paint for ${SAMPLE_MS}ms (frozen)\n${JSON.stringify(snap).slice(0, 1500)}\n${err instanceof Error ? err.message : err}`,
              )
            }
            console.log(
              `  probe samples=${probe.samples} maxGap=${Math.round(probe.maxGap)} apply=${probe.apply} flips=${probe.flips} live=${JSON.stringify(probe.live)}`,
            )
            console.log(`  probe log ${JSON.stringify(probe.log).slice(0, 2000)}`)
            const chrome = (probe.log || []).filter(
              (row) => row && row.event === 'create-im-chrome',
            )
            const afterFire = chrome.filter((row) => row.ideaBusy || row.sparkBusy)
            if (!afterFire.length) {
              throw new Error(
                `create-idea-freeze: no chrome after fire\n${JSON.stringify(chrome).slice(0, 800)}`,
              )
            }
            if (afterFire.some((row) => row.hideIdeaBar)) {
              throw new Error(
                `create-idea-freeze: idea bar unmounted during hold\n${JSON.stringify(afterFire).slice(0, 800)}`,
              )
            }
            const benchGone = await page.evaluate(
              () => !document.querySelector('[data-testid="create-idea-bench"]'),
            )
            if (benchGone) {
              throw new Error('create-idea-freeze: idea workbench unmounted during hold')
            }
            if (!probe.log.some((row) => row && row.event === 'after-paint')) {
              throw new Error(
                `create-idea-freeze: missing after-paint before generate\n${JSON.stringify(probe.log).slice(0, 800)}`,
              )
            }
            if (probe.samples < 20) {
              throw new Error(
                `create-idea-freeze: only ${probe.samples} rAF samples in ${SAMPLE_MS}ms (main thread stalled)`,
              )
            }
            if (probe.maxGap > 800) {
              throw new Error(
                `create-idea-freeze: rAF gap ${Math.round(probe.maxGap)}ms`,
              )
            }
            if (probe.apply > 80) {
              throw new Error(
                `create-idea-freeze: ProcessLiveLine apply ${probe.apply} times (ResizeObserver loop)`,
              )
            }
            if (probe.flips > 8) {
              throw new Error(
                `create-idea-freeze: overflow class flipped ${probe.flips} times`,
              )
            }
            if (
              !probe.log.some(
                (row) => row && row.event === 'idea-hold' && row.usedIdea === 1,
              )
            ) {
              throw new Error(
                `create-idea-freeze: missing idea-hold on discard generate\n${JSON.stringify(probe.log).slice(0, 800)}`,
              )
            }
            await waitIdeaSpot(page, SECOND_IDEA)
          },
        },
      ]),
    },
  }
}

module.exports = {
  createIdeaFreezeFlow,
  sampleMainThreadWhileHeld,
}
