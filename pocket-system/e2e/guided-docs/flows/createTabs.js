// @ts-check

/** @typedef {'idea' | 'plan' | 'preview' | 'history' | 'run'} CreateMakeStep */

/** @type {readonly string[]} */
const TAB_TEST_IDS = ['create-open-chat', 'create-open-make']

/** @type {readonly string[]} */
const STEP_TEST_IDS = [
  'create-open-idea',
  'create-open-plan',
  'create-open-preview',
  'create-open-history',
  'create-open-run',
]

/**
 * @param {import('playwright').Locator} root
 */
function createPageTabs(root) {
  return root.locator('[data-testid="create-page-tabs"]')
}

/**
 * @param {import('playwright').Locator} root
 */
function createPageSteps(root) {
  return root.locator('[data-testid="create-page-steps"]')
}

/**
 * @param {import('playwright').Locator} root
 */
async function openChatTab(root) {
  const tabs = createPageTabs(root)
  await tabs.waitFor({ state: 'visible', timeout: 15_000 })
  const chat = tabs.locator('[data-testid="create-open-chat"]')
  if ((await chat.getAttribute('aria-selected')) !== 'true') {
    await chat.click()
  }
}

/**
 * @param {import('playwright').Locator} root
 */
async function openMakeTab(root) {
  const tabs = createPageTabs(root)
  await tabs.waitFor({ state: 'visible', timeout: 15_000 })
  const make = tabs.locator('[data-testid="create-open-make"]')
  if ((await make.getAttribute('aria-selected')) !== 'true') {
    await make.click()
  }
  await createPageSteps(root).waitFor({ state: 'visible', timeout: 15_000 })
}

/**
 * @param {import('playwright').Locator} root
 * @param {CreateMakeStep} step
 */
async function openMakeStep(root, step) {
  await openMakeTab(root)
  const btn = createPageSteps(root).locator(`[data-testid="create-open-${step}"]`)
  await btn.waitFor({ state: 'visible', timeout: 15_000 })
  if ((await btn.getAttribute('aria-pressed')) !== 'true') {
    await btn.click()
  }
  return btn
}

/**
 * @param {import('playwright').Locator} root
 */
async function assertCreatePageTabs(root) {
  const tabs = createPageTabs(root)
  await tabs.waitFor({ state: 'visible', timeout: 15_000 })
  for (const id of TAB_TEST_IDS) {
    const tab = tabs.locator(`[data-testid="${id}"]`)
    if (!(await tab.isVisible().catch(() => false))) {
      throw new Error(`create sheet tabs: missing ${id}`)
    }
  }
}

/**
 * @param {import('playwright').Locator} root
 */
async function assertCreatePageSteps(root) {
  await openMakeTab(root)
  const steps = createPageSteps(root)
  for (const id of STEP_TEST_IDS) {
    const btn = steps.locator(`[data-testid="${id}"]`)
    if (!(await btn.isVisible().catch(() => false))) {
      throw new Error(`create sheet steps: missing ${id}`)
    }
  }
}

/**
 * @param {import('playwright').Locator} root
 */
async function assertCreateStepsAbsentOnChatTab(root) {
  await openChatTab(root)
  const visible = await createPageSteps(root).isVisible().catch(() => false)
  if (visible) {
    throw new Error('create sheet steps: must be absent on chat tab')
  }
}

/**
 * @param {import('playwright').Locator} root
 */
async function assertCreateTabStepLayout(root) {
  await assertCreatePageTabs(root)
  await assertCreateStepsAbsentOnChatTab(root)
  await assertCreatePageSteps(root)
}

/**
 * Select the make tab inside a foreground host (for page.evaluate dumps).
 * @param {import('playwright').Page} page
 */
async function openMakeTabInForegroundHost(page) {
  await page.evaluate(() => {
    const fg = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    if (!fg) return
    const make = fg.querySelector('[data-testid="create-open-make"]')
    if (
      make instanceof HTMLElement &&
      make.getAttribute('aria-selected') !== 'true'
    ) {
      make.click()
    }
  })
  const root = page.locator(
    '.studio-session-host[data-park-mode="foreground"]',
  )
  await createPageSteps(root).waitFor({ state: 'visible', timeout: 15_000 })
}

module.exports = {
  TAB_TEST_IDS,
  STEP_TEST_IDS,
  createPageTabs,
  createPageSteps,
  openChatTab,
  openMakeTab,
  openMakeStep,
  assertCreatePageTabs,
  assertCreatePageSteps,
  assertCreateStepsAbsentOnChatTab,
  assertCreateTabStepLayout,
  openMakeTabInForegroundHost,
}