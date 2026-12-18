// @ts-check
/**
 * Session-data demo — open space on live dsh-session-data, list notes, write one.
 * Requires loopback http://127.0.0.1:4531 (apiVersion 0.2) with note module.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

const FLOW_KEYS = [
  'prompts.capabilityGrant.confirm',
  'settings.mineDevices.sessionConsentTitle',
  'settings.mineDevices.sensorAllow',
  'settings.mineDevices.sessionSpacePickTitle',
]
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

const TEMPLATE_ID = 'demo-session-data'
/** Fresh space per process so write stills are not buried under prior e2e notes. */
const ACCEPT_SPACE = `会话数据验收-${Date.now().toString(36).slice(-6)}`
const SESSION_BASE = 'http://127.0.0.1:4531'

/**
 * @param {import('playwright').Page} page
 */
function runAppFrame(page) {
  return page
    .locator('.runner-shell:not(.runner-shell-home) iframe.runner-frame')
    .filter({ visible: true })
    .first()
    .contentFrame()
}

/**
 * @param {import('playwright').Page} page
 * @param {string} templateId
 */
async function copyOfficial(page, templateId) {
  const copied = await page.evaluate(async (id) => {
    const probe = window['__sepzokHostProbe']
    if (!probe || typeof probe.copyOfficial !== 'function') {
      return { error: 'no_probe' }
    }
    return probe.copyOfficial(id)
  }, templateId)
  if (!copied || copied.error === 'no_probe') {
    throw new Error(`session-data-demo: host probe missing for ${templateId}`)
  }
  if (!copied.id) {
    throw new Error(
      `session-data-demo: copyOfficial ${templateId} returned ${JSON.stringify(copied)}`,
    )
  }
  return copied
}

/**
 * Seed accept space + note module via page fetch (same loopback the host uses).
 * @param {import('playwright').Page} page
 */
async function ensureAcceptSpace(page) {
  const seeded = await page.evaluate(
    async ({ base, title }) => {
      const health = await fetch(`${base}/health`).then((r) => r.json())
      if (!health || health.ok !== true || String(health.apiVersion) !== '0.2') {
        return { ok: false, error: 'health', health }
      }
      const spacesRes = await fetch(`${base}/v1/spaces`)
      const spacesBody = await spacesRes.json()
      const spaces = Array.isArray(spacesBody.spaces) ? spacesBody.spaces : []
      let space = spaces.find(
        (s) => s && (s.title === title || s.name === title),
      )
      if (!space) {
        const created = await fetch(`${base}/v1/spaces`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-user-id': 'admin',
            'x-user-name': 'admin',
          },
          body: JSON.stringify({ title }),
        })
        const body = await created.json()
        if (!created.ok || !body.space?.id) {
          return { ok: false, error: 'create_space', body }
        }
        space = body.space
      }
      const install = await fetch(`${base}/v1/modules/note/install`, {
        method: 'POST',
        headers: {
          'x-space-id': space.id,
          'x-user-id': 'admin',
          'x-user-name': 'admin',
        },
      })
      const installBody = await install.json().catch(() => ({}))
      if (!install.ok) {
        return { ok: false, error: 'install_note', installBody }
      }
      return { ok: true, spaceId: space.id, title }
    },
    { base: SESSION_BASE, title: ACCEPT_SPACE },
  )
  if (!seeded || seeded.ok !== true) {
    throw new Error(
      `session-data-demo: seed accept space failed ${JSON.stringify(seeded)}`,
    )
  }
  return seeded
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function dismissCapabilityGrantIfAny(page, locale) {
  const allow = hostCopy(locale, 'prompts.capabilityGrant.confirm')
  const btn = page
    .getByRole('button', { name: allow, exact: true })
    .filter({ visible: true })
  if ((await btn.count()) > 0) {
    await btn.first().click()
    await page.waitForTimeout(300)
  }
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function sessionDataDemoFlow(locale) {
  const title =
    locale === 'en' ? 'Session data demo' : '会话数据演示'
  // ASCII title avoids IME flakiness in headless; product path still uses Chinese UI chrome.
  const noteTitle = `e2e-note-${Date.now().toString(36)}`

  return {
    id: `session-data-demo-${locale}`,
    flowId: 'session-data-demo',
    title,
    locale,
    auth: 'session',
    chapterTitles: {
      open: locale === 'en' ? 'Open space' : '打开空间',
      list: locale === 'en' ? 'List notes' : '列出笔记',
      write: locale === 'en' ? 'Write note' : '写入笔记',
    },
    stepMeta: [
      {
        stepId: 'open-space',
        title: locale === 'en' ? 'Open and allow' : '打开并允许',
        chapterId: 'open',
      },
      {
        stepId: 'list-notes',
        title: locale === 'en' ? 'List notes' : '列出笔记',
        chapterId: 'list',
      },
      {
        stepId: 'write-note',
        title: locale === 'en' ? 'Write a note' : '写入一条笔记',
        chapterId: 'write',
      },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await page.waitForFunction(
        () => typeof window['__sepzokHostProbe']?.copyOfficial === 'function',
        null,
        { timeout: 15_000 },
      )
      await ensureAcceptSpace(page)
      // Real local health — do not mock session.data ready.
      await page.evaluate(async () => {
        const probe = window['__sepzokHostProbe']
        if (probe?.mineEnv) {
          await probe.mineEnv('resetHostMesh')
          await probe.mineEnv('setShare', { allowSession: true })
        }
      })
      const copied = await copyOfficial(page, TEMPLATE_ID)
      const opened = await page.evaluate((appId) => {
        const probe = window['__sepzokHostProbe']
        return probe.openApp(appId)
      }, copied.id)
      if (!opened || opened.ok !== true) {
        throw new Error(
          `session-data-demo: openApp failed ${JSON.stringify(opened)}`,
        )
      }
      await dismissCapabilityGrantIfAny(page, locale)
      const frame = runAppFrame(page)
      await frame
        .getByTestId('session-data-demo-open')
        .waitFor({ state: 'visible', timeout: 15_000 })
      return { appId: copied.id, noteTitle }
    },
    steps: {
      'open-space': defineActions([
        {
          actionId: 'open-allow',
          type: 'click',
          title: locale === 'en' ? 'Open session data' : '打开会话数据',
          captureStill: true,
          run: async (page, _session, state) => {
            await dismissCapabilityGrantIfAny(page, locale)
            const frame = runAppFrame(page)
            await frame.getByTestId('session-data-demo-open').click()

            const spacePick = page.getByTestId('session-data-space-pick')
            const consent = page.getByTestId('session-data-consent-modal')
            const pickOrConsentDeadline = Date.now() + 20_000
            let picked = false
            while (Date.now() < pickOrConsentDeadline) {
              if (await spacePick.isVisible().catch(() => false)) {
                const btn = page
                  .getByRole('button', { name: ACCEPT_SPACE, exact: true })
                  .filter({ visible: true })
                if ((await btn.count()) < 1) {
                  const labels = await spacePick.locator('button').allTextContents()
                  throw new Error(
                    `session-data-demo: space pick missing ${ACCEPT_SPACE} got=${JSON.stringify(labels)}`,
                  )
                }
                await btn.first().click()
                picked = true
                break
              }
              if (await consent.isVisible().catch(() => false)) break
              // Device-name pick (local + peer both ready) — choose 本机 / local.
              const devicePick = page.getByTestId('mine-device-pick-modal')
              if (await devicePick.isVisible().catch(() => false)) {
                const localBtn = devicePick
                  .getByRole('button')
                  .filter({ hasText: /本机|This device|local/i })
                  .first()
                if ((await localBtn.count()) > 0) await localBtn.click()
                else await devicePick.getByRole('button').first().click()
              }
              await page.waitForTimeout(150)
            }

            await consent.waitFor({ state: 'visible', timeout: 20_000 })
            const allow = hostCopy(locale, 'settings.mineDevices.sensorAllow')
            await page
              .getByRole('button', { name: allow, exact: true })
              .filter({ visible: true })
              .first()
              .click()

            const openDeadline = Date.now() + 20_000
            let meta = ''
            let toast = ''
            while (Date.now() < openDeadline) {
              meta =
                (await frame
                  .getByTestId('session-data-demo-meta')
                  .textContent()
                  .catch(() => '')) || ''
              toast =
                (await frame.locator('#toast').textContent().catch(() => '')) ||
                ''
              if (/失败|error|无权|unavailable|没有/i.test(toast) && !/还没有打开/.test(toast)) {
                // Real failure toasts (not the idle meta copy).
                if (/打开失败|读取失败|身份|会话数据/.test(toast) || /error|fail/i.test(toast)) {
                  throw new Error(
                    `session-data-demo: open failed toast=${JSON.stringify(toast)}`,
                  )
                }
              }
              if (
                meta.includes(ACCEPT_SPACE) ||
                /可修改|只读/.test(meta) ||
                /已打开/.test(toast)
              ) {
                break
              }
              await page.waitForTimeout(150)
            }
            if (
              !meta.includes(ACCEPT_SPACE) &&
              !/可修改|只读/.test(meta) &&
              !/已打开/.test(toast)
            ) {
              throw new Error(
                `session-data-demo: open did not bind space picked=${picked} meta=${JSON.stringify(meta)} toast=${JSON.stringify(toast)}`,
              )
            }
            state.openedMeta = meta
          },
        },
      ]),
      'list-notes': defineActions([
        {
          actionId: 'list',
          type: 'click',
          title: locale === 'en' ? 'List notes' : '列出笔记',
          captureStill: true,
          run: async (page) => {
            const frame = runAppFrame(page)
            await frame.getByTestId('session-data-demo-list').click()
            const list = frame.getByTestId('session-data-demo-notes')
            await list.waitFor({ state: 'visible', timeout: 10_000 })
            const deadline = Date.now() + 10_000
            while (Date.now() < deadline) {
              const text = (await list.textContent()) || ''
              const toast =
                (await frame.locator('#toast').textContent().catch(() => '')) ||
                ''
              if (/失败|error|无权|forbidden/i.test(toast)) {
                throw new Error(
                  `session-data-demo: list failed toast=${JSON.stringify(toast)}`,
                )
              }
              if (/共\s*\d+|notes|条/.test(toast) || text.length > 0) {
                return
              }
              await page.waitForTimeout(150)
            }
          },
        },
      ]),
      'write-note': defineActions([
        {
          actionId: 'write',
          type: 'click',
          title: locale === 'en' ? 'Write note' : '写入笔记',
          captureStill: true,
          run: async (page, session, state) => {
            const frame = runAppFrame(page)
            const title = String(state.noteTitle || noteTitle)
            const input = frame.getByTestId('session-data-demo-title')
            await input.waitFor({ state: 'visible', timeout: 10_000 })
            await input.click()
            await input.fill('')
            await input.fill(title)
            // Ensure vanilla input value is what create() reads.
            await input.evaluate((el, value) => {
              el.value = value
              el.dispatchEvent(new Event('input', { bubbles: true }))
            }, title)
            const createBtn = frame.getByTestId('session-data-demo-create')
            if (await createBtn.isDisabled()) {
              throw new Error('session-data-demo: create button still disabled')
            }
            const beforeVal = await input.inputValue()
            if (beforeVal.trim() !== title.trim()) {
              throw new Error(
                `session-data-demo: title not set got=${JSON.stringify(beforeVal)} want=${JSON.stringify(title)}`,
              )
            }
            await createBtn.evaluate((el) => {
              el.click()
            })
            const list = frame.getByTestId('session-data-demo-notes')
            const deadline = Date.now() + 20_000
            let sawWriteToast = false
            while (Date.now() < deadline) {
              const text = (await list.textContent()) || ''
              const toast =
                (await frame.locator('#toast').textContent().catch(() => '')) ||
                ''
              if (
                /失败|error|无权|forbidden|没有修改|先写一个标题|请先打开/i.test(
                  toast,
                )
              ) {
                throw new Error(
                  `session-data-demo: write failed toast=${JSON.stringify(toast)} list=${JSON.stringify(text)}`,
                )
              }
              if (/已写入/.test(toast)) sawWriteToast = true
              if (text.includes(title)) {
                // Keep the new row in the still viewport (long lists scroll it away).
                await list.evaluate((el, t) => {
                  el.scrollTop = 0
                  const nodes = [...el.querySelectorAll('*')]
                  const hit = nodes.find((n) =>
                    (n.textContent || '').includes(t),
                  )
                  if (hit && typeof hit.scrollIntoView === 'function') {
                    hit.scrollIntoView({ block: 'nearest', inline: 'nearest' })
                  }
                }, title)
                const row = frame.getByText(title, { exact: false }).first()
                await row.waitFor({ state: 'visible', timeout: 5_000 })
                return session.docClick(page, row, {
                  click: false,
                  label: title,
                })
              }
              if (
                sawWriteToast &&
                /共\s*\d+/.test(toast) &&
                !text.includes(title)
              ) {
                throw new Error(
                  `session-data-demo: wrote but list missing title toast=${JSON.stringify(toast)} list=${JSON.stringify(text)}`,
                )
              }
              await page.waitForTimeout(150)
            }
            const dump = (await list.textContent()) || ''
            const toast =
              (await frame.locator('#toast').textContent().catch(() => '')) || ''
            throw new Error(
              `session-data-demo: note not listed after write title=${JSON.stringify(title)} sawWriteToast=${sawWriteToast} toast=${JSON.stringify(toast)} list=${JSON.stringify(dump)}`,
            )
          },
        },
      ]),
    },
  }
}

module.exports = { sessionDataDemoFlow }
