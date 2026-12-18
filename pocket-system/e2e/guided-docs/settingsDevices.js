// @ts-check
const { hostCopy } = require('./hostCopy.js')

/**
 * From the 设备与互联 hub, open the 我的设备圈 page contributed by node-mine.
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function openMineCircle(page, locale) {
  await page
    .getByTestId('settings-device-connections')
    .waitFor({ state: 'visible', timeout: 15_000 })
  await page
    .getByText(hostCopy(locale, 'settings.mineDevices.circleTitle'), { exact: true })
    .filter({ visible: true })
    .first()
    .click()
  await page
    .getByTestId('settings-plugin-node-mine')
    .waitFor({ state: 'visible', timeout: 15_000 })
}

module.exports = { openMineCircle }
