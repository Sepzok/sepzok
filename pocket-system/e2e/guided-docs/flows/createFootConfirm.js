// @ts-check
const { foregroundStudio } = require('./host.js')

/**
 * Open the create-foot confirm floating panel if it is not already open.
 * @param {import('playwright').Page} page
 */
async function ensureCreateFootConfirmOpen(page) {
  const root = foregroundStudio(page)
  const panel = root.locator('[data-testid="create-foot-confirm-panel"]')
  if (await panel.isVisible().catch(() => false)) return panel
  const open = root.locator('[data-testid="create-foot-confirm-open"]')
  if (await open.isVisible().catch(() => false)) {
    await open.click()
    await panel.waitFor({ state: 'visible', timeout: 15_000 })
    return panel
  }
  const pinned = root.locator('[data-testid="create-foot-confirm"]')
  if (await pinned.isVisible().catch(() => false)) return pinned
  const foot = root.locator('.studio-create-sheet-foot')
  if (await foot.isVisible().catch(() => false)) return foot
  throw new Error('create foot confirm missing')
}

/**
 * @param {import('playwright').Page} page
 * @param {string} testId
 */
async function clickCreateFootConfirmAction(page, testId) {
  if (testId === 'create-plan-confirm') {
    const btn = createFootConfirmAction(page, testId)
    await btn.waitFor({ state: 'visible', timeout: 15_000 })
    await btn.click()
    return btn
  }
  const panel = await ensureCreateFootConfirmOpen(page)
  const btn = panel.locator(`[data-testid="${testId}"]`)
  await btn.waitFor({ state: 'visible', timeout: 15_000 })
  await btn.click()
  return btn
}

/**
 * Locator for a plan action inside the floating panel (may be closed).
 * @param {import('playwright').Page} page
 * @param {string} testId
 */
function createFootConfirmAction(page, testId) {
  const root = `[data-testid="${testId === 'create-plan-confirm' ? 'create-foot-confirm' : 'create-foot-confirm-panel'}"]`
  return foregroundStudio(page).locator(
    `${root} [data-testid="${testId}"]`,
  )
}

module.exports = {
  ensureCreateFootConfirmOpen,
  clickCreateFootConfirmAction,
  createFootConfirmAction,
}
