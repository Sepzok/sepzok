// @ts-check
/**
 * 项目入口：底栏「项目」→ 空态选文件夹 → 绑内存根 → 写文件 + 跑命令见输出。
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, openProjectFromChat, waitDock } = require('../host.js')

const KEYS = [
  'chrome.dock.project',
  'chrome.project.empty',
  'chrome.project.pickRoot',
  'chrome.project.rootLabel',
]
for (const key of KEYS) assertKeyInBothLocales(key)

/**
 * @param {import('playwright').Page} page
 * @param {string} label
 */
async function bindMemoryProject(page, label) {
  await page.evaluate((rootLabel) => {
    const files = {
      'README.md': '# demo\n',
      'src/main.ts': 'console.log(1)\n',
    }
    const a = window.__sepzokHostProbe
    const b = window.__zaogetHostProbe
    const bind = a?.bindMemoryProject || b?.bindMemoryProject
    if (typeof bind !== 'function') {
      throw new Error('bindMemoryProject probe missing')
    }
    bind(rootLabel, files)
  }, label)
}

/**
 * @param {import('playwright').Page} page
 */
async function demoEditAndRun(page) {
  return page.evaluate(async () => {
    const a = window.__sepzokHostProbe
    const b = window.__zaogetHostProbe
    const demo = a?.demoProjectEditAndRun || b?.demoProjectEditAndRun
    if (typeof demo !== 'function') {
      throw new Error('demoProjectEditAndRun probe missing')
    }
    return demo()
  })
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function projectCodingFlow(locale) {
  const project = hostCopy(locale, 'chrome.dock.project')
  const empty = hostCopy(locale, 'chrome.project.empty')
  const sessionTitle =
    locale === 'en' ? 'Session without create plan' : '会话无创作计划'
  const editRunTitle =
    locale === 'en' ? 'Edit file and run command' : '改文件并跑命令见输出'

  return {
    id: `project-coding-${locale}`,
    flowId: 'project-coding',
    title: locale === 'en' ? 'Project coding' : '项目编码',
    articleId: 'project-coding',
    locale,
    auth: 'session',
    chapterTitles: {
      entry: locale === 'en' ? 'Project' : '项目',
    },
    stepMeta: [
      { stepId: 'open-project', title: project, chapterId: 'entry' },
      { stepId: 'empty-root', title: empty, chapterId: 'entry' },
      { stepId: 'session-no-plan', title: sessionTitle, chapterId: 'entry' },
      { stepId: 'edit-and-run', title: editRunTitle, chapterId: 'entry' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      return {}
    },
    steps: {
      'open-project': defineActions([
        {
          actionId: 'open-project',
          type: 'move',
          title: project,
          captureStill: true,
          run: async (page, session) => {
            const desktop = page.locator('[data-guide-target="dock-project"]').filter({
              visible: true,
            })
            if ((await desktop.count()) > 0) {
              return session.docClick(page, desktop.first(), { label: project })
            }
            await openProjectFromChat(page)
            return session.docClick(
              page,
              page.locator('[data-testid="project-view"]').filter({ visible: true }),
              { click: false, label: project },
            )
          },
        },
        {
          actionId: 'wait-project',
          type: 'custom',
          title: project,
          run: async (page) => {
            await page
              .locator('[data-testid="project-empty"]')
              .waitFor({ state: 'visible', timeout: 15_000 })
          },
        },
      ]),
      'empty-root': defineActions([
        {
          actionId: 'assert-empty',
          type: 'move',
          title: empty,
          captureStill: true,
          run: async (page, session) => {
            const emptyEl = page
              .locator('[data-testid="project-empty"]')
              .filter({ visible: true })
            await emptyEl.waitFor({ state: 'visible' })
            const text = await emptyEl.innerText()
            if (!text.includes(empty)) {
              throw new Error(
                `project empty copy missing: ${text.slice(0, 120)}`,
              )
            }
            const plan = page.locator(
              '[data-testid="create-plan-pin"], [data-testid="create-plan-bar"], .create-plan-pin',
            )
            if (await plan.first().isVisible().catch(() => false)) {
              throw new Error('project empty must not show create-plan chrome')
            }
            const h1 = await page.locator('.page-title').first().innerText()
            if (h1 !== project) {
              throw new Error(`project title want "${project}", got "${h1}"`)
            }
            if (/日常|专用|做应用|编程|创作|Light apps|轻应用/.test(h1)) {
              throw new Error(`forbidden project entry title: ${h1}`)
            }
            return session.docClick(page, emptyEl, {
              click: false,
              label: empty,
            })
          },
        },
      ]),
      'session-no-plan': defineActions([
        {
          actionId: 'bind-root',
          type: 'move',
          title: sessionTitle,
          captureStill: true,
          run: async (page, session) => {
            await bindMemoryProject(
              page,
              locale === 'en' ? 'demo-project' : '演示项目',
            )
            const sessionEl = page
              .locator('[data-testid="project-session"]')
              .filter({ visible: true })
            await sessionEl.waitFor({ state: 'visible', timeout: 10_000 })
            await page
              .locator('[data-testid="project-root-label"]')
              .waitFor({ state: 'visible' })
            const plan = page.locator(
              '[data-testid="create-plan-pin"], [data-testid="create-plan-bar"], .create-plan-pin',
            )
            if (await plan.first().isVisible().catch(() => false)) {
              throw new Error(
                'project session must not show create-plan chrome',
              )
            }
            await page
              .locator('[data-testid="project-composer"]')
              .waitFor({ state: 'visible' })
            return session.docClick(page, sessionEl, {
              click: false,
              label: sessionTitle,
            })
          },
        },
      ]),
      'edit-and-run': defineActions([
        {
          actionId: 'write-and-echo',
          type: 'move',
          title: editRunTitle,
          captureStill: true,
          run: async (page, session) => {
            const result = await demoEditAndRun(page)
            if (!result || result.path !== 'notes/hello.txt') {
              throw new Error(
                `demo path want notes/hello.txt, got ${JSON.stringify(result)}`,
              )
            }
            if (!String(result.contents || '').includes('hello from project')) {
              throw new Error(
                `written file missing body: ${String(result.contents).slice(0, 80)}`,
              )
            }
            if (!String(result.stdout || '').includes('hello-from-project')) {
              throw new Error(
                `stdout missing hello-from-project: ${JSON.stringify(result)}`,
              )
            }
            const writeEnd = page
              .locator(
                '[data-testid="project-tool-end"][data-tool="write_file"]',
              )
              .filter({ visible: true })
            await writeEnd.first().waitFor({ state: 'visible', timeout: 10_000 })
            const runEnd = page
              .locator(
                '[data-testid="project-tool-end"][data-tool="run_command"]',
              )
              .filter({ visible: true })
            await runEnd.first().waitFor({ state: 'visible', timeout: 10_000 })
            const detail = page
              .locator(
                '[data-testid="project-tool-end"][data-tool="run_command"] [data-testid="project-tool-detail"]',
              )
              .filter({ visible: true })
            await detail.first().waitFor({ state: 'visible' })
            const detailText = await detail.first().innerText()
            if (!detailText.includes('hello-from-project')) {
              throw new Error(
                `run_command detail missing stdout: ${detailText.slice(0, 200)}`,
              )
            }
            return session.docClick(page, runEnd.first(), {
              click: false,
              label: editRunTitle,
            })
          },
        },
      ]),
    },
  }
}

module.exports = { projectCodingFlow }
