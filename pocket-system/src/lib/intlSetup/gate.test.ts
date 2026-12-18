import { beforeEach as beforeChannel, afterEach as afterChannel } from 'node:test'
const channel = globalThis as { __POCKET_CLOUD_BUILD__?: boolean }
beforeChannel(() => { channel.__POCKET_CLOUD_BUILD__ = true })
afterChannel(() => { delete channel.__POCKET_CLOUD_BUILD__ })
import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { installChannelSlot } from '../capability/query.ts'
import { legalDocPath } from '../legal/docs.ts'
import {
  LOCALE_CHOSEN_KEY,
  LOCALE_STORAGE_KEY,
  readStoredLocale,
  resolveBootLocale,
  writeStoredLocale,
} from '../i18n/storage.ts'
import { confirmLocaleChoice } from '../i18n/runtime.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  isIntlFullAndroidShell,
  shouldHoldIntlLocale,
  shouldReleaseIntlLocaleHold,
  shouldShowIntlSetup,
  type IntlLocaleHoldInput,
} from './gate.ts'
import {
  INTL_DEV_SETUP_DISMISS_KEY,
  INTL_DEV_SETUP_KEY,
  applyIntlDevSetup,
  dismissIntlDevSetup,
  intlDevSetupOptions,
  openCreateDevFormIfOffered,
  readIntlDevSetup,
  readIntlDevSetupDismissed,
  settingsPageForIntlDevSetup,
  shouldOfferDevFormAtCreate,
} from './devSetup.ts'

const here = dirname(fileURLToPath(import.meta.url))
const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

function input(
  patch: Partial<IntlLocaleHoldInput> = {},
): IntlLocaleHoldInput {
  return {
    chosen: false,
    androidShell: true,
    localeGate: 'full',
    injected: true,
    ...patch,
  }
}

afterEach(() => {
  memory.clear()
  setLocaleForTests('zh-CN')
})

describe('intl locale hold', () => {
  it('holds English before the label is injected, and on a full channel after it', () => {
    assert.equal(shouldHoldIntlLocale(input({ injected: false })), true)
    assert.equal(shouldHoldIntlLocale(input({ injected: true })), true)
    assert.equal(
      shouldHoldIntlLocale(input({ localeGate: 'other', injected: false })),
      true,
    )
    assert.equal(
      shouldHoldIntlLocale(input({ localeGate: 'other', injected: true })),
      false,
    )
    assert.equal(
      shouldHoldIntlLocale(input({ localeGate: 'off', injected: true })),
      false,
    )
    assert.equal(
      shouldHoldIntlLocale(input({ androidShell: false, injected: true })),
      false,
    )
    assert.equal(
      shouldHoldIntlLocale(input({ chosen: true, injected: false })),
      false,
    )
  })

  it('shows the gate only for a full Android channel after injection', () => {
    assert.equal(shouldShowIntlSetup(input()), true)
    assert.equal(shouldShowIntlSetup(input({ androidShell: false })), false)
    assert.equal(shouldShowIntlSetup(input({ localeGate: 'off' })), false)
    assert.equal(shouldShowIntlSetup(input({ localeGate: 'other' })), false)
    assert.equal(shouldShowIntlSetup(input({ injected: false })), false)
    assert.equal(shouldShowIntlSetup(input({ chosen: true })), false)
    assert.equal(isIntlFullAndroidShell(input({ chosen: true })), true)
    assert.equal(isIntlFullAndroidShell(input({ androidShell: false })), false)
  })

  it('releases the hold only after a non-full channel is injected', () => {
    assert.equal(shouldReleaseIntlLocaleHold(input({ injected: false })), false)
    assert.equal(shouldReleaseIntlLocaleHold(input()), false)
    assert.equal(
      shouldReleaseIntlLocaleHold(input({ localeGate: 'other', injected: true })),
      true,
    )
    assert.equal(
      shouldReleaseIntlLocaleHold(
        input({ localeGate: 'other', injected: true, androidShell: false }),
      ),
      false,
    )
  })

  it('does not write the phone language while the intl full hold is on', () => {
    installLocalStorageMock()
    assert.equal(resolveBootLocale('zh-CN', true), 'en')
    assert.equal(memory.has(LOCALE_STORAGE_KEY), false)
    writeStoredLocale('zh-CN')
    assert.equal(resolveBootLocale('en-US', true), 'en')
    assert.equal(readStoredLocale(), 'zh-CN')
  })

  it('still seeds zh-CN from the phone language when the hold is off', () => {
    installLocalStorageMock()
    assert.equal(resolveBootLocale('zh-CN', false), 'zh-CN')
    assert.equal(readStoredLocale(), 'zh-CN')
    assert.equal(resolveBootLocale('en-US', false), 'zh-CN')
  })

  it('confirming Chinese writes the locale and the chosen mark', () => {
    installLocalStorageMock()
    confirmLocaleChoice('zh-CN')
    assert.equal(readStoredLocale(), 'zh-CN')
    assert.equal(memory.get(LOCALE_CHOSEN_KEY), '1')
    assert.equal(resolveBootLocale('en-US', true), 'zh-CN')
  })
})

describe('intl dev setup', () => {
  it('maps each choice to an existing settings page and only official turns priority on', () => {
    installLocalStorageMock()
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    assert.equal(settingsPageForIntlDevSetup('phone'), 'ai')
    assert.equal(settingsPageForIntlDevSetup('computer'), 'gateway-pair')
    assert.equal(settingsPageForIntlDevSetup('official'), 'online-account')

    applyIntlDevSetup('phone')
    assert.equal(readIntlDevSetup(), 'phone')
    assert.equal(memory.get('sepzok.cloud.preferOfficial.v1'), '0')

    applyIntlDevSetup('computer')
    assert.equal(readIntlDevSetup(), 'computer')
    assert.equal(memory.get('sepzok.cloud.preferOfficial.v1'), '0')

    assert.throws(() => applyIntlDevSetup('mine'), /unknown intl dev setup/)

    applyIntlDevSetup('official')
    assert.equal(readIntlDevSetup(), 'official')
    assert.equal(memory.get('sepzok.cloud.preferOfficial.v1'), '1')

    assert.throws(() => applyIntlDevSetup('byok'), /unknown intl dev setup/)
    installChannelSlot(null)
  })

  it('offers the own-key choice only where ai.byok ships', () => {
    installLocalStorageMock()
    installChannelSlot({ capabilities: { 'ai.byok': 'off' } })
    assert.deepEqual(intlDevSetupOptions(), ['computer', 'official'])
    assert.throws(() => applyIntlDevSetup('phone'), /unknown intl dev setup/)
    memory.set(INTL_DEV_SETUP_KEY, 'phone')
    assert.equal(readIntlDevSetup(), null)
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    assert.deepEqual(intlDevSetupOptions(), ['phone', 'computer', 'official'])
    installChannelSlot(null)
  })

  it('excludes account setup and old official choices in open builds', () => {
    installLocalStorageMock()
    channel.__POCKET_CLOUD_BUILD__ = false
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    assert.deepEqual(intlDevSetupOptions(), ['phone', 'computer'])
    for (const stale of ['mine', 'official']) {
      memory.set(INTL_DEV_SETUP_KEY, stale)
      assert.equal(readIntlDevSetup(), null)
    }
    installChannelSlot(null)
  })

  it('migrates legacy mine choice to official', () => {
    installLocalStorageMock()
    memory.set(INTL_DEV_SETUP_KEY, 'mine')
    assert.equal(readIntlDevSetup(), 'official')
    assert.equal(memory.get(INTL_DEV_SETUP_KEY), 'official')
    assert.equal(memory.get('sepzok.cloud.preferOfficial.v1'), '1')
  })

  it('skip hides the first prompt and a later choice clears the skip', () => {
    installLocalStorageMock()
    dismissIntlDevSetup()
    assert.equal(readIntlDevSetupDismissed(), true)
    assert.equal(readIntlDevSetup(), null)
    applyIntlDevSetup('computer')
    assert.equal(readIntlDevSetup(), 'computer')
    assert.equal(readIntlDevSetupDismissed(), false)
    assert.equal(memory.has(INTL_DEV_SETUP_DISMISS_KEY), false)
  })

  it('does not offer a create-time sheet, including the old query flag', () => {
    assert.equal(shouldOfferDevFormAtCreate(), false)
    assert.equal(openCreateDevFormIfOffered(), false)
    const src = readFileSync(join(here, 'devSetup.ts'), 'utf8')
    assert.doesNotMatch(src, /pocket-dev-form/)
    assert.doesNotMatch(src, /devFormOfferEnabled/)
  })

  it('keeps the English legal pack when the interface locale is Chinese', () => {
    installChannelSlot({ legalPack: 'en' })
    assert.equal(
      legalDocPath('privacy-policy', 'zh-CN'),
      '/legal/en/privacy-policy.html',
    )
    installChannelSlot(null)
  })

  it('wires the first-run gate and keeps the two-choice switch for other packages', () => {
    const runtime = readFileSync(join(here, '../i18n/runtime.ts'), 'utf8')
    const app = readAppSource()
    const row = readFileSync(
      join(here, '../../components/online-settings/PreferOfficialCloudRow.tsx'),
      'utf8',
    )
    const setup = readFileSync(
      join(here, '../../components/IntlFirstSetup.tsx'),
      'utf8',
    )
    const choice = readFileSync(
      join(here, '../../components/online-settings/IntlDevSetupChoice.tsx'),
      'utf8',
    )
    const swipe = readFileSync(join(here, '../../app/HostSwipePage.tsx'), 'utf8')
    assert.match(runtime, /resolveBootLocale/)
    assert.match(runtime, /liveIntlLocaleHold/)
    assert.match(app, /IntlFirstSetup/)
    assert.match(row, /intlFullAndroidTopSlot/)
    assert.match(row, /reserved=\{intlSlot === 'reserved'\}/)
    assert.doesNotMatch(row, /setInterval/)
    assert.match(row, /IntlDevSetupChoice/)
    assert.match(row, /PreferOfficialCloudChoice/)
    assert.match(choice, /isIntlFullAndroidShell/)
    assert.doesNotMatch(setup, /DevFormSheet/)
    assert.match(setup, /LanguageStep|intl-setup-language-title/)
    assert.doesNotMatch(app, /DevFormSheet/)
    assert.doesNotMatch(app, /dev-form-sheet/)
    assert.doesNotMatch(app, /shouldOfferDevFormAtCreate/)
    assert.match(
      app,
      /slotView\.kind === 'studio'[\s\S]{0,120}beginNewAppStudio\(\)/,
    )
    assert.equal(shouldOfferDevFormAtCreate(), false)
    assert.equal(openCreateDevFormIfOffered(), false)
    assert.match(choice, /export function IntlDevSetupChoice/)
    assert.doesNotMatch(choice, /chrome\.intlSetup\.devLead/)
    assert.doesNotMatch(choice, /intl-first-setup-lead/)
    assert.match(choice, /intl-first-setup-option-hint/)
    assert.match(choice, /chrome\.intlSetup\.dev\.\$\{id\}Hint/)
    assert.match(choice, /intlDevSetupOptions\(\)/)
    assert.doesNotMatch(choice, /const OPTIONS/)
    assert.doesNotMatch(choice, /'mine'/)
    assert.doesNotMatch(swipe, /openCreateDevFormIfOffered/)
    assert.doesNotMatch(swipe, /DevFormSheet/)
    assert.match(swipe, /onCreate=\{\(\) => \{\s*beginNewAppStudio\(\)/)
    assert.match(INTL_DEV_SETUP_KEY, /^sepzok\.intl\.devSetup\.v1$/)
    const zhChrome = readFileSync(
      join(here, '../i18n/locales/zh-CN/chrome.ts'),
      'utf8',
    )
    assert.match(zhChrome, /chrome\.intlSetup\.devTitle': '选择适合你的方式'/)
    assert.match(zhChrome, /chrome\.intlSetup\.dev\.official': '使用随造云'/)
    assert.match(zhChrome, /chrome\.intlSetup\.dev\.phone': '我有自己的 AI 订阅'/)
    assert.match(
      zhChrome,
      /chrome\.intlSetup\.dev\.computer': '电脑上已有编程助手'/,
    )
    // Phone guidance is the hint on the choice. The old risk key is not referenced.
    assert.match(
      zhChrome,
      /chrome\.intlSetup\.dev\.phoneHint': '在本机填写服务商提供的密钥'/,
    )
    assert.doesNotMatch(zhChrome, /chrome\.intlSetup\.guide\.phone\.risk/)
    assert.doesNotMatch(zhChrome, /第三方/)
    assert.doesNotMatch(zhChrome, /在哪开发/)
    assert.doesNotMatch(zhChrome, /模型密钥/)
    const studio = readStudioViewSource()
    assert.match(studio, /LinkedSetupSheet/)
    assert.match(studio, /CloudSetupSheet/)
    assert.match(studio, /shouldOfferLinkedSetupAtCreate/)
    assert.match(studio, /shouldOfferCloudSetupAtCreate/)
    const cloudSheet = readFileSync(
      join(here, '../../components/CloudSetupSheet.tsx'),
      'utf8',
    )
    // Home and create both show skip/leave — home must not hide the control.
    assert.match(cloudSheet, /data-testid="cloud-setup-skip"/)
    assert.doesNotMatch(
      cloudSheet,
      /intent === 'create' \? \(\s*<button[\s\S]*cloud-setup-skip/,
    )
    assert.match(cloudSheet, /chrome\.intlSetup\.leaveHome/)
    assert.match(cloudSheet, /cloud-setup-leave-home/)
    // Home volume: embedded sheet so HomePagerChrome stays clickable.
    assert.match(cloudSheet, /intl-first-setup--embedded/)
    assert.match(
      cloudSheet,
      /intent === 'home'[\s\S]*?intl-first-setup--embedded/,
    )
    const intlCss = readFileSync(
      join(here, '../../styles/intl-first-setup.css'),
      'utf8',
    )
    assert.match(
      intlCss,
      /\.intl-first-setup\.intl-first-setup--embedded\s*\{[\s\S]*?position:\s*relative/,
    )
    assert.match(
      intlCss,
      /\.intl-first-setup\.intl-first-setup--embedded\s*\{[\s\S]*?inset:\s*auto/,
    )
    // Mine URL connect retired — official only.
    assert.doesNotMatch(cloudSheet, /postDshOpenMineCloud/)
    assert.doesNotMatch(cloudSheet, /id === 'mine'/)
    assert.match(cloudSheet, /OPTIONS[\s\S]*\['official'\]/)
  })

  it('create offer skips after choice or dismiss', () => {
    installLocalStorageMock()
    assert.equal(readIntlDevSetup(), null)
    assert.equal(readIntlDevSetupDismissed(), false)
    dismissIntlDevSetup()
    assert.equal(readIntlDevSetupDismissed(), true)
    applyIntlDevSetup('computer')
    assert.equal(readIntlDevSetup(), 'computer')
    assert.equal(readIntlDevSetupDismissed(), false)
  })
})
