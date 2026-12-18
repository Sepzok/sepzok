// @ts-check
/**
 * Soft-copyright still source + acceptance: settings hub + every shipping
 * leaf (2B), including paired gateway children, geek-gated rows, and
 * developer-hub tree. Keep full leaf capture even when the ops deposit
 * manual omits secondary figures for the 60-page budget
 * (`soft_copyright_manual.py` `with_figure=False`).
 * Compatibility-only registry routes are not captured.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

const SETTINGS_KEYS = [
  'settings.search.placeholder',
  'settings.search.clear',
  'settings.hub.accountCloud',
  'settings.hub.personalization',
  'settings.hub.aiInput',
  'settings.hub.deviceConnections',
  'settings.hub.dataPrivacy',
  'settings.hub.helpFeedback',
  'settings.hub.about',
  'settings.nav.wallpaper',
  'settings.nav.p3d',
  'settings.nav.play',
  'settings.nav.draw',
  'settings.nav.voxel',
  'settings.nav.gateway',
  'settings.page.gateway',
  'settings.page.gateway.pair',
  'settings.page.gateway.mcp',
  'settings.page.gateway.packages',
  'settings.page.gateway.agent',
  'settings.page.gateway.appGrant',
  'settings.page.gateway.audit',
  'settings.gateway.nav.pair',
  'settings.gateway.nav.mcp',
  'settings.gateway.nav.packages',
  'settings.gateway.nav.agent',
  'settings.gateway.nav.appGrant',
  'settings.gateway.nav.audit',
  'settings.page.modules',
  'settings.ondevice.engine',
  'settings.nav.developerHub',
  'settings.page.developerHub',
  'settings.nav.studioHarness',
  'settings.page.studioHarness',
  'settings.studioHarness.group.project',
  'settings.studioHarness.group.lightApp',
  'settings.studioHarness.pack.coding',
  'settings.studioHarness.pack.play',
  'settings.studioHarness.pack.p3d',
  'settings.studioHarness.pack.draw',
  'settings.page.online.account',
  'settings.page.online.connection',
  'settings.page.online.officialFeatures',
  'chrome.language.title',
  'settings.nav.appearance',
  'settings.nav.iconPlate',
  'settings.nav.createPrefs',
  'settings.nav.homeAppearance',
  'settings.nav.ai',
  'settings.nav.keyboard',
  'settings.page.ondeviceMemory',
  'settings.page.online.privacy',
  'settings.page.online.uploads',
  'settings.page.online.appBackup',
  'settings.nav.storage',
  'settings.nav.localData',
  'settings.nav.networkAudit',
  'settings.userFeedback.navTitle',
  'settings.page.online.data',
  'settings.page.online.legal',
  'settings.nav.credits',
  'settings.nav.licenses',
  'settings.nav.hostPlugins',
  'settings.nav.studioChrome',
  'settings.nav.harness',
  'settings.nav.appAccess',
  'settings.nav.sessions',
  'settings.nav.developer',
  'settings.page.diagnostics.webhook',
  'library.apps.action.castDisplay',
  'chrome.tab.settings',
]
for (const key of SETTINGS_KEYS) assertKeyInBothLocales(key)

/**
 * @param {import('playwright').Page} page
 * @param {string} hubKey
 * @param {'zh-CN' | 'en'} locale
 */
async function openHub(page, hubKey, locale) {
  const label = hostCopy(locale, hubKey)
  const row = page.getByText(label, { exact: true }).filter({ visible: true }).first()
  await row.scrollIntoViewIfNeeded()
  await row.click()
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function openDeveloperHub(page, locale) {
  const developerNav = hostCopy(locale, 'settings.nav.developerHub')
  const developerPage = hostCopy(locale, 'settings.page.developerHub')
  const row = page
    .locator('.settings-nav-row')
    .filter({
      has: page.locator('.settings-section-title').getByText(developerNav, {
        exact: true,
      }),
    })
    .filter({ visible: true })
    .first()
  await row.scrollIntoViewIfNeeded()
  await row.click()
  await page
    .locator('.settings-nav-bar-title')
    .getByText(developerPage, { exact: true })
    .waitFor({ state: 'visible', timeout: 15_000 })
}

/**
 * @param {import('playwright').Page} page
 */
async function clickSettingsBack(page) {
  const back = page
    .locator('.settings-nav-bar .page-back, .page-back')
    .filter({ visible: true })
    .first()
  if (await back.isVisible().catch(() => false)) {
    await back.click()
  }
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function backToSettingsHub(page, locale) {
  await clickSettingsBack(page)
  await page
    .getByText(hostCopy(locale, 'settings.hub.about'), { exact: true })
    .filter({ visible: true })
    .first()
    .waitFor({ state: 'visible', timeout: 15_000 })
}

async function seedGatewayPair(page) {
  await page.evaluate(() => {
    localStorage.setItem(
      'sepzok.gateway.v1',
      JSON.stringify({
        baseUrl: 'http://127.0.0.1:18402',
        hostSessionSecret: 'e2e-doc-capture-pair',
      }),
    )
  })
}

/**
 * Account leaf is empty when profile is「无线上」(`settings.online.err.offline`).
 * Seed official before opening so the still shows login or session UI.
 * @param {import('playwright').Page} page
 */
async function seedOfficialServiceProfile(page) {
  await page.evaluate(() => {
    const key = 'sepzok.cloud.service.v1'
    let prev = /** @type {Record<string, unknown>} */ ({})
    try {
      prev = JSON.parse(localStorage.getItem(key) || '{}') || {}
    } catch {
      prev = {}
    }
    localStorage.setItem(
      key,
      JSON.stringify({
        profile: 'official',
        selfhostApiBase:
          typeof prev.selfhostApiBase === 'string' ? prev.selfhostApiBase : '',
        selfhostServers: Array.isArray(prev.selfhostServers)
          ? prev.selfhostServers
          : [],
        activeSelfhostId: prev.activeSelfhostId ?? null,
        legalAcceptedVersion: prev.legalAcceptedVersion ?? null,
        experienceImprove: prev.experienceImprove === true,
        autoUpload: false,
        sessionDetails: prev.sessionDetails === true,
        sessionDetailsScope: prev.sessionDetailsScope ?? null,
      }),
    )
    window.dispatchEvent(new Event('pocket-service-profile'))
  })
}

/**
 * Click a visible settings row by hostCopy key (exact text).
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {string} key
 */
async function clickRowByKey(page, locale, key) {
  const label = hostCopy(locale, key)
  const row = page.getByText(label, { exact: true }).filter({ visible: true }).first()
  await row.scrollIntoViewIfNeeded()
  await row.waitFor({ state: 'visible', timeout: 15_000 })
  await row.click()
}

/**
 * Navigate path from settings root, capture still, then back to root.
 * First path key may be `settings.nav.developerHub` (special row open).
 *
 * @param {'zh-CN' | 'en'} locale
 * @param {{
 *   stepId: string,
 *   titleKey: string,
 *   path: string[],
 *   seedGateway?: boolean,
 *   seedOfficialCloud?: boolean,
 *   afterOpen?: (page: import('playwright').Page) => Promise<void>,
 *   skipIfMissing?: boolean,
 * }} opts
 */
function pathLeafStep(locale, opts) {
  const title = hostCopy(locale, opts.titleKey)
  const depth = opts.path.length
  return {
    stepId: opts.stepId,
    title,
    chapterId: 'settings',
    actions: defineActions([
      {
        actionId: 'open',
        type: 'custom',
        title,
        captureStill: true,
        run: async (page, session) => {
          if (opts.seedGateway) await seedGatewayPair(page)
          if (opts.seedOfficialCloud) await seedOfficialServiceProfile(page)
          let opened = 0
          for (let i = 0; i < opts.path.length; i += 1) {
            const key = opts.path[i]
            const label = hostCopy(locale, key)
            const row = page
              .getByText(label, { exact: true })
              .filter({ visible: true })
            if ((await row.count()) === 0) break
            if (i === 0 && key === 'settings.nav.developerHub') {
              await openDeveloperHub(page, locale)
            } else {
              await clickRowByKey(page, locale, key)
            }
            opened += 1
          }
          page.__settingsChromeDepth = opened
          if (opts.afterOpen) await opts.afterOpen(page)
          const heading = page
            .locator('.settings-nav-bar-title')
            .filter({ visible: true })
            .first()
          if (opened === opts.path.length) {
            await page
              .locator('.settings-nav-bar-title')
              .getByText(title, { exact: true })
              .waitFor({ state: 'visible', timeout: 15_000 })
          }
          await page
            .locator('.settings-subpage-body, .settings-page, .settings-groups')
            .filter({ visible: true })
            .first()
            .waitFor({ state: 'visible', timeout: 10_000 })
          return session.docClick(page, heading, { click: false, label: opts.stepId })
        },
      },
      {
        actionId: 'back',
        type: 'custom',
        title: locale === 'en' ? 'Back' : '返回',
        run: async (page) => {
          const n =
            typeof page.__settingsChromeDepth === 'number'
              ? page.__settingsChromeDepth
              : depth
          for (let i = 0; i < n; i += 1) {
            await clickSettingsBack(page)
          }
          await page
            .getByText(hostCopy(locale, 'settings.hub.about'), { exact: true })
            .filter({ visible: true })
            .first()
            .waitFor({ state: 'visible', timeout: 15_000 })
        },
      },
    ]),
  }
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function settingsChromeFlow(locale) {
  const hubKeys = [
    'chrome.language.title',
    'settings.hub.personalization',
    'settings.nav.ai',
    'settings.page.modules',
    'settings.hub.deviceConnections',
    'settings.hub.privacy',
    'settings.hub.dataPrivacy',
    'settings.hub.helpFeedback',
    'settings.hub.about',
  ]
  const modulesTitle = hostCopy(locale, 'settings.page.modules')
  const llmEngineTitle = hostCopy(locale, 'settings.ondevice.engine')
  const developerPage = hostCopy(locale, 'settings.page.developerHub')
  const harnessPage = hostCopy(locale, 'settings.page.studioHarness')
  const groupProject = hostCopy(locale, 'settings.studioHarness.group.project')
  const groupLightApp = hostCopy(locale, 'settings.studioHarness.group.lightApp')
  const packCoding = hostCopy(locale, 'settings.studioHarness.pack.coding')
  /** @type {ReturnType<typeof pathLeafStep>[]} */
  const subSteps = [
    // Hubs
    pathLeafStep(locale, {
      stepId: 'account',
      titleKey: 'settings.hub.accountCloud',
      path: ['settings.hub.accountCloud'],
    }),
    pathLeafStep(locale, {
      stepId: 'personalization',
      titleKey: 'settings.hub.personalization',
      path: ['settings.hub.personalization'],
      afterOpen: async (page) => {
        await page
          .getByText(hostCopy(locale, 'settings.nav.wallpaper'), { exact: true })
          .filter({ visible: true })
          .first()
          .waitFor({ state: 'visible', timeout: 15_000 })
      },
    }),
    pathLeafStep(locale, {
      stepId: 'ai-input',
      titleKey: 'settings.hub.aiInput',
      path: ['settings.hub.aiInput'],
    }),
    pathLeafStep(locale, {
      stepId: 'device',
      titleKey: 'settings.hub.deviceConnections',
      path: ['settings.hub.deviceConnections'],
      afterOpen: async (page) => {
        await page
          .getByText(hostCopy(locale, 'settings.nav.gateway'), { exact: true })
          .filter({ visible: true })
          .first()
          .waitFor({ state: 'visible', timeout: 15_000 })
      },
    }),
    pathLeafStep(locale, {
      stepId: 'privacy',
      titleKey: 'settings.hub.dataPrivacy',
      path: ['settings.hub.dataPrivacy'],
    }),
    pathLeafStep(locale, {
      stepId: 'help',
      titleKey: 'settings.hub.helpFeedback',
      path: ['settings.hub.helpFeedback'],
    }),

    // Account leaves
    pathLeafStep(locale, {
      stepId: 'online-account',
      titleKey: 'settings.page.online.account',
      path: ['settings.hub.accountCloud', 'settings.page.online.account'],
      seedOfficialCloud: true,
      afterOpen: async (page) => {
        const offlineHint = hostCopy(locale, 'settings.online.err.offline')
        const mode = await page.evaluate(
          () => document.documentElement.dataset.pocketViteMode || '',
        )
        if ((await page.getByText(offlineHint, { exact: true }).count()) > 0) {
          if (String(mode).startsWith('commercial')) {
            throw new Error(
              'settings-chrome: online-account still shows offline hint; need commercial build + official profile',
            )
          }
          return
        }
        const loginLabel = hostCopy(locale, 'settings.cloud.account.login')
        const logoutLabel = hostCopy(locale, 'settings.cloud.account.logout')
        const refreshLabel = hostCopy(locale, 'settings.common.refresh')
        const authUi = page
          .getByRole('button', { name: loginLabel })
          .or(page.getByRole('button', { name: logoutLabel }))
          .or(page.getByRole('button', { name: refreshLabel }))
          .filter({ visible: true })
          .first()
        await authUi.waitFor({ state: 'visible', timeout: 15_000 })
      },
    }),
    pathLeafStep(locale, {
      stepId: 'online-connection',
      titleKey: 'settings.page.online.connection',
      path: ['settings.hub.accountCloud', 'settings.page.online.connection'],
      seedOfficialCloud: true,
    }),
    // online-official-features / online-legal / online-app-backup: official cloud
    // build only (isCloudBuild). Soft-copyright uses cloud-app-backup + help assets.

    // Personalization leaves
    pathLeafStep(locale, {
      stepId: 'language',
      titleKey: 'chrome.language.title',
      path: ['chrome.language.title'],
    }),
    pathLeafStep(locale, {
      stepId: 'appearance',
      titleKey: 'settings.nav.appearance',
      path: ['settings.hub.personalization', 'settings.nav.appearance'],
    }),
    pathLeafStep(locale, {
      stepId: 'wallpaper',
      titleKey: 'settings.nav.wallpaper',
      path: ['settings.hub.personalization', 'settings.nav.wallpaper'],
    }),
    pathLeafStep(locale, {
      stepId: 'icon-plate',
      titleKey: 'settings.nav.iconPlate',
      path: ['settings.hub.personalization', 'settings.nav.iconPlate'],
    }),
    pathLeafStep(locale, {
      stepId: 'create-prefs',
      titleKey: 'settings.nav.createPrefs',
      path: ['settings.hub.personalization', 'settings.nav.createPrefs'],
    }),
    pathLeafStep(locale, {
      stepId: 'home-appearance',
      titleKey: 'settings.nav.homeAppearance',
      path: ['settings.hub.personalization', 'settings.nav.homeAppearance'],
    }),

    // AI / input leaves
    pathLeafStep(locale, {
      stepId: 'ai',
      titleKey: 'settings.nav.ai',
      path: ['settings.hub.aiInput', 'settings.nav.ai'],
    }),
    pathLeafStep(locale, {
      stepId: 'modules',
      titleKey: 'settings.page.modules',
      path: ['settings.hub.aiInput', 'settings.page.modules'],
    }),
    {
      stepId: 'ondevice-models',
      title: llmEngineTitle,
      chapterId: 'settings',
      actions: defineActions([
        {
          actionId: 'open',
          type: 'custom',
          title: llmEngineTitle,
          captureStill: true,
          run: async (page, session) => {
            await openHub(page, 'settings.hub.aiInput', locale)
            await clickRowByKey(page, locale, 'settings.page.modules')
            await page
              .locator('.settings-nav-bar-title')
              .getByText(modulesTitle, { exact: true })
              .waitFor({ state: 'visible', timeout: 15_000 })
            const engineRow = page
              .getByText(llmEngineTitle, { exact: true })
              .filter({ visible: true })
            if ((await engineRow.count()) === 0) {
              const modulesHeading = page
                .locator('.settings-nav-bar-title')
                .getByText(modulesTitle, { exact: true })
              return session.docClick(page, modulesHeading, {
                click: false,
                label: 'ondevice-models',
              })
            }
            await clickRowByKey(page, locale, 'settings.ondevice.engine')
            const heading = page
              .locator('.settings-nav-bar-title')
              .getByText(llmEngineTitle, { exact: true })
            await heading.waitFor({ state: 'visible', timeout: 15_000 })
            await page
              .locator('.settings-subpage-body, .settings-groups, .settings-page')
              .filter({ visible: true })
              .first()
              .waitFor({ state: 'visible', timeout: 10_000 })
            return session.docClick(page, heading, { click: false, label: 'ondevice-models' })
          },
        },
        {
          actionId: 'back',
          type: 'custom',
          title: locale === 'en' ? 'Back' : '返回',
          run: async (page) => {
            const modules = page
              .locator('.settings-nav-bar-title')
              .getByText(modulesTitle, { exact: true })
            const hubTitle = hostCopy(locale, 'settings.hub.aiInput')
            const hub = page
              .locator('.settings-nav-bar-title')
              .getByText(hubTitle, { exact: true })
            if (await modules.isVisible().catch(() => false)) {
              await clickSettingsBack(page)
            } else if (!(await hub.isVisible().catch(() => false))) {
              await clickSettingsBack(page)
              await modules.waitFor({ state: 'visible', timeout: 15_000 })
              await clickSettingsBack(page)
            }
            await hub.waitFor({ state: 'visible', timeout: 15_000 })
            await backToSettingsHub(page, locale)
          },
        },
      ]),
    },
    pathLeafStep(locale, {
      stepId: 'keyboard',
      titleKey: 'settings.nav.keyboard',
      path: ['settings.hub.aiInput', 'settings.nav.keyboard'],
    }),
    pathLeafStep(locale, {
      stepId: 'ondevice-memory',
      titleKey: 'settings.page.ondeviceMemory',
      path: ['settings.hub.aiInput', 'settings.page.ondeviceMemory'],
      skipIfMissing: true,
    }),

    // Device / gateway
    pathLeafStep(locale, {
      stepId: 'gateway',
      titleKey: 'settings.page.gateway',
      path: ['settings.hub.deviceConnections', 'settings.nav.gateway'],
      afterOpen: async (page) => {
        const hint = page.locator('.settings-hint-button').filter({ visible: true }).first()
        if ((await hint.count()) < 1) {
          throw new Error('settings-chrome: gateway page missing SettingsHint trigger')
        }
        await hint.click()
        const sheet = page.locator('.settings-hint-sheet').filter({ visible: true }).first()
        await sheet.waitFor({ state: 'visible', timeout: 10_000 })
        const box = await sheet.boundingBox()
        const vp = page.viewportSize()
        if (!box || !vp) {
          throw new Error('settings-chrome: SettingsHint sheet geometry missing')
        }
        if (box.y + box.height < vp.height * 0.55) {
          throw new Error(
            `settings-chrome: SettingsHint sheet not bottom-anchored (y=${box.y} h=${box.height} vh=${vp.height})`,
          )
        }
        await page.keyboard.press('Escape')
        await sheet.waitFor({ state: 'hidden', timeout: 10_000 })
      },
    }),
    pathLeafStep(locale, {
      stepId: 'gateway-pair',
      titleKey: 'settings.page.gateway.pair',
      path: [
        'settings.hub.deviceConnections',
        'settings.nav.gateway',
        'settings.gateway.nav.pair',
      ],
    }),
    pathLeafStep(locale, {
      stepId: 'gateway-mcp',
      titleKey: 'settings.page.gateway.mcp',
      seedGateway: true,
      path: [
        'settings.hub.deviceConnections',
        'settings.nav.gateway',
        'settings.gateway.nav.mcp',
      ],
    }),
    pathLeafStep(locale, {
      stepId: 'gateway-packages',
      titleKey: 'settings.page.gateway.packages',
      seedGateway: true,
      path: [
        'settings.hub.deviceConnections',
        'settings.nav.gateway',
        'settings.gateway.nav.packages',
      ],
    }),
    pathLeafStep(locale, {
      stepId: 'gateway-agent',
      titleKey: 'settings.page.gateway.agent',
      seedGateway: true,
      path: [
        'settings.hub.deviceConnections',
        'settings.nav.gateway',
        'settings.gateway.nav.agent',
      ],
    }),
    pathLeafStep(locale, {
      stepId: 'app-grant',
      titleKey: 'settings.page.gateway.appGrant',
      seedGateway: true,
      path: [
        'settings.hub.deviceConnections',
        'settings.nav.gateway',
        'settings.gateway.nav.appGrant',
      ],
    }),
    pathLeafStep(locale, {
      stepId: 'gateway-audit',
      titleKey: 'settings.page.gateway.audit',
      seedGateway: true,
      path: [
        'settings.hub.deviceConnections',
        'settings.nav.gateway',
        'settings.gateway.nav.audit',
      ],
    }),

    // Data & privacy leaves
    pathLeafStep(locale, {
      stepId: 'online-privacy',
      titleKey: 'settings.page.online.privacy',
      path: ['settings.hub.dataPrivacy', 'settings.page.online.privacy'],
    }),
    pathLeafStep(locale, {
      stepId: 'online-uploads',
      titleKey: 'settings.page.online.uploads',
      path: [
        'settings.hub.dataPrivacy',
        'settings.page.online.privacy',
        'settings.page.online.uploads',
      ],
    }),
    pathLeafStep(locale, {
      stepId: 'storage',
      titleKey: 'settings.nav.storage',
      path: ['settings.hub.dataPrivacy', 'settings.nav.storage'],
    }),
    pathLeafStep(locale, {
      stepId: 'local-data',
      titleKey: 'settings.nav.localData',
      path: ['settings.hub.dataPrivacy', 'settings.nav.localData'],
    }),
    pathLeafStep(locale, {
      stepId: 'network-audit',
      titleKey: 'settings.nav.networkAudit',
      path: ['settings.hub.dataPrivacy', 'settings.nav.networkAudit'],
    }),

    // Help — row is 发送反馈; nav bar title is settings.page.online.data
    pathLeafStep(locale, {
      stepId: 'online-data',
      titleKey: 'settings.page.online.data',
      path: ['settings.hub.helpFeedback', 'settings.userFeedback.navTitle'],
      afterOpen: async (page) => {
        await page
          .getByText(hostCopy(locale, 'settings.userFeedback.navTitle'), {
            exact: true,
          })
          .filter({ visible: true })
          .first()
          .waitFor({ state: 'visible', timeout: 10_000 })
      },
    }),

    // About leaves (hub itself uses special filing still below)
    pathLeafStep(locale, {
      stepId: 'credits',
      titleKey: 'settings.nav.credits',
      path: ['settings.hub.about', 'settings.nav.credits'],
    }),
    pathLeafStep(locale, {
      stepId: 'licenses',
      titleKey: 'settings.nav.licenses',
      path: ['settings.hub.about', 'settings.nav.licenses'],
    }),

    // Developer hub + children
    pathLeafStep(locale, {
      stepId: 'developer-hub',
      titleKey: 'settings.page.developerHub',
      path: ['settings.nav.developerHub'],
    }),
    pathLeafStep(locale, {
      stepId: 'host-plugins',
      titleKey: 'settings.nav.hostPlugins',
      path: ['settings.nav.developerHub', 'settings.nav.hostPlugins'],
    }),
    pathLeafStep(locale, {
      stepId: 'studio-chrome',
      titleKey: 'settings.nav.studioChrome',
      path: ['settings.nav.developerHub', 'settings.nav.studioChrome'],
    }),
    {
      stepId: 'engines',
      title: harnessPage,
      chapterId: 'settings',
      actions: defineActions([
        {
          actionId: 'open',
          type: 'custom',
          title: harnessPage,
          captureStill: true,
          run: async (page, session) => {
            await openDeveloperHub(page, locale)
            await clickRowByKey(page, locale, 'settings.nav.studioHarness')
            const heading = page
              .locator('.settings-nav-bar-title')
              .getByText(harnessPage, { exact: true })
            await heading.waitFor({ state: 'visible', timeout: 15_000 })
            for (const label of [groupProject, groupLightApp, packCoding]) {
              await page
                .getByText(label, { exact: true })
                .filter({ visible: true })
                .first()
                .waitFor({ state: 'visible', timeout: 15_000 })
            }
            return session.docClick(page, heading, { click: false, label: 'engines' })
          },
        },
        {
          actionId: 'back',
          type: 'custom',
          title: locale === 'en' ? 'Back' : '返回',
          run: async (page) => {
            await clickSettingsBack(page)
            await page
              .locator('.settings-nav-bar-title')
              .getByText(developerPage, { exact: true })
              .waitFor({ state: 'visible', timeout: 15_000 })
            await backToSettingsHub(page, locale)
          },
        },
      ]),
    },
    pathLeafStep(locale, {
      stepId: 'harness',
      titleKey: 'settings.nav.harness',
      path: ['settings.nav.developerHub', 'settings.nav.harness'],
    }),
    pathLeafStep(locale, {
      stepId: 'app-access',
      titleKey: 'settings.nav.appAccess',
      path: ['settings.nav.developerHub', 'settings.nav.appAccess'],
    }),
    pathLeafStep(locale, {
      stepId: 'developer-sessions',
      titleKey: 'settings.nav.sessions',
      path: ['settings.nav.developerHub', 'settings.nav.sessions'],
    }),
    pathLeafStep(locale, {
      stepId: 'developer',
      titleKey: 'settings.nav.developer',
      path: ['settings.nav.developerHub', 'settings.nav.developer'],
    }),
    pathLeafStep(locale, {
      stepId: 'online-webhook',
      titleKey: 'settings.page.diagnostics.webhook',
      path: ['settings.nav.developerHub', 'settings.page.diagnostics.webhook'],
    }),
  ]

  return {
    id: `settings-chrome-${locale}`,
    flowId: 'settings-chrome',
    title: locale === 'en' ? 'Settings chrome' : '设置页',
    locale,
    auth: 'session',
    chapterTitles: { settings: hostCopy(locale, 'chrome.tab.settings') },
    stepMeta: [
      { stepId: 'hub', title: hostCopy(locale, 'chrome.tab.settings'), chapterId: 'settings' },
      ...subSteps.map((s) => ({
        stepId: s.stepId,
        title: s.title,
        chapterId: 'settings',
      })),
      { stepId: 'about', title: hostCopy(locale, 'settings.hub.about'), chapterId: 'settings' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await tab(page, 'settings').click()
      await page.locator('.settings-page').filter({ visible: true }).first().waitFor({
        state: 'visible',
        timeout: 15_000,
      })
      return {}
    },
    steps: {
      hub: defineActions([
        {
          actionId: 'frame',
          type: 'move',
          title: hostCopy(locale, 'chrome.tab.settings'),
          captureStill: true,
          run: async (page, session) => {
            for (const key of hubKeys) {
              const label = hostCopy(locale, key)
              const row = page.getByText(label, { exact: true }).filter({ visible: true })
              await row.first().scrollIntoViewIfNeeded()
              if ((await row.count()) < 1) {
                throw new Error(`settings-chrome: missing ${key}`)
              }
            }
            const createKeys = [
              'settings.nav.p3d',
              'settings.nav.play',
              'settings.nav.draw',
              'settings.nav.voxel',
            ]
            for (const key of createKeys) {
              const count = await page
                .getByText(hostCopy(locale, key), { exact: true })
                .filter({ visible: true })
                .count()
              if (count > 0) {
                throw new Error(`settings-chrome: creation launcher leaked into Settings: ${key}`)
              }
            }
            const search = page.locator('.settings-search-input').filter({ visible: true })
            await search.fill(hostCopy(locale, 'settings.nav.wallpaper'))
            await page
              .getByText(hostCopy(locale, 'settings.nav.wallpaper'), { exact: true })
              .filter({ visible: true })
              .first()
              .waitFor({ state: 'visible' })
            await page
              .getByRole('button', {
                name: hostCopy(locale, 'settings.search.clear'),
                exact: true,
              })
              .click()
            const row = page
              .getByText(hostCopy(locale, 'settings.hub.personalization'))
              .filter({ visible: true })
              .first()
            return session.docClick(page, row, { click: false, label: 'settings-hub' })
          },
        },
      ]),
      ...Object.fromEntries(subSteps.map((s) => [s.stepId, s.actions])),
      about: defineActions([
        {
          actionId: 'open',
          type: 'custom',
          title: hostCopy(locale, 'settings.hub.about'),
          captureStill: true,
          run: async (page, session) => {
            await openHub(page, 'settings.hub.about', locale)
            const filing = page.getByTestId('settings-about-filing')
            if ((await filing.count()) > 0) {
              const link = filing.first()
              await link.waitFor({ state: 'visible' })
              const filingHref = await link.getAttribute('href')
              if (filingHref !== 'https://beian.miit.gov.cn/') {
                throw new Error(`settings-chrome: about filing href was ${filingHref}`)
              }
              const className = (await link.getAttribute('class')) ?? ''
              if (className.split(/\s+/).includes('settings-action-row')) {
                throw new Error('settings-chrome: about filing is a settings row')
              }
              return session.docClick(page, link, { click: false, label: 'about' })
            }
            const title = page
              .getByText(hostCopy(locale, 'settings.hub.about'), { exact: true })
              .filter({ visible: true })
              .first()
            return session.docClick(page, title, { click: false, label: 'about' })
          },
        },
        {
          actionId: 'back',
          type: 'custom',
          title: locale === 'en' ? 'Back' : '返回',
          run: async (page) => {
            await backToSettingsHub(page, locale)
          },
        },
      ]),
    },
    async assert(page) {
      await page
        .getByText(hostCopy(locale, 'settings.hub.about'), { exact: true })
        .filter({ visible: true })
        .first()
        .waitFor({ state: 'visible' })
    },
  }
}

/**
 * Desktop host kind: SettingsHint opens a centered layer (not the mobile sheet).
 * @param {'zh-CN' | 'en'} locale
 */
function settingsChromeDesktopHintFlow(locale) {
  const gatewayTitle = hostCopy(locale, 'settings.page.gateway')
  return {
    id: `settings-chrome-desktop-hint-${locale}`,
    flowId: 'settings-chrome-desktop-hint',
    title:
      locale === 'en'
        ? 'Settings hint (desktop)'
        : '设置说明（桌面）',
    locale,
    auth: 'session',
    viewport: Object.freeze({ width: 1440, height: 900 }),
    chapterTitles: { settings: hostCopy(locale, 'chrome.tab.settings') },
    stepMeta: [
      {
        stepId: 'gateway-hint',
        title: gatewayTitle,
        chapterId: 'settings',
      },
    ],
    async prepareState(page, _session, ctx) {
      await page.setViewportSize({ width: 1440, height: 900 })
      await gotoHost(page, ctx.origin, {
        locale,
        auth: 'session',
        extra: { 'pocket-desktop-grid': '1' },
      })
      await page.locator('[data-testid="mac-desktop-dock"]').waitFor({
        state: 'visible',
        timeout: 30_000,
      })
      const settingsLabel = hostCopy(locale, 'chrome.tab.settings')
      await page
        .locator('[data-testid="mac-desktop-dock"]')
        .getByRole('button', { name: settingsLabel, exact: true })
        .click()
      await page.locator('.settings-page').filter({ visible: true }).first().waitFor({
        state: 'visible',
        timeout: 15_000,
      })
      return {}
    },
    steps: {
      'gateway-hint': defineActions([
        {
          actionId: 'open',
          type: 'custom',
          title: gatewayTitle,
          captureStill: true,
          run: async (page, session) => {
            await clickRowByKey(page, locale, 'settings.hub.deviceConnections')
            await clickRowByKey(page, locale, 'settings.nav.gateway')
            await page
              .locator('.settings-nav-bar-title')
              .getByText(gatewayTitle, { exact: true })
              .waitFor({ state: 'visible', timeout: 15_000 })
            const hint = page.locator('.settings-hint-button').filter({ visible: true }).first()
            if ((await hint.count()) < 1) {
              throw new Error(
                'settings-chrome-desktop-hint: gateway page missing SettingsHint trigger',
              )
            }
            await hint.click()
            const layer = page.locator('.settings-hint-layer').filter({ visible: true }).first()
            await layer.waitFor({ state: 'visible', timeout: 10_000 })
            if ((await page.locator('.settings-hint-sheet').filter({ visible: true }).count()) > 0) {
              throw new Error(
                'settings-chrome-desktop-hint: mobile sheet must not open on desktop grid',
              )
            }
            await page.keyboard.press('Escape')
            await layer.waitFor({ state: 'hidden', timeout: 10_000 })
            return session.docClick(page, hint, {
              click: false,
              label: 'gateway-hint-desktop',
            })
          },
        },
      ]),
    },
    async assert(page) {
      await page
        .locator('.settings-nav-bar-title')
        .getByText(gatewayTitle, { exact: true })
        .waitFor({ state: 'visible' })
    },
  }
}

module.exports = { settingsChromeFlow, settingsChromeDesktopHintFlow }
