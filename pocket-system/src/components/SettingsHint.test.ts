import { readSettingsCss } from '../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const componentsRoot = join(fileURLToPath(new URL('.', import.meta.url)))

function listTsxFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    const st = statSync(path)
    if (st.isDirectory()) {
      out.push(...listTsxFiles(path))
    } else if (name.endsWith('.tsx') && !name.includes('.test.')) {
      out.push(path)
    }
  }
  return out
}

/** True when a settings-intro-with-hint block holds only a SettingsHint trigger. */
function hasLoneSettingsHintIntro(source: string): boolean {
  const re = /<div[^>]*settings-intro-with-hint[^>]*>([\s\S]*?)<\/div>/g
  let match: RegExpExecArray | null
  while ((match = re.exec(source))) {
    const inner = match[1]
    if (!/<SettingsHint/.test(inner)) continue
    const stripped = inner
      .replace(/<SettingsHint[\s\S]*?<\/SettingsHint>/g, '')
      .replace(/<[^>]+>/g, '')
      .trim()
    if (!stripped) return true
  }
  return false
}

const hint = readFileSync(new URL('./SettingsHint.tsx', import.meta.url), 'utf8')
const group = readFileSync(new URL('./SettingsGroup.tsx', import.meta.url), 'utf8')
const field = readFileSync(new URL('./Field.tsx', import.meta.url), 'utf8')
const css = readSettingsCss()
const llm = readFileSync(new URL('./OnDeviceLlmPanel.tsx', import.meta.url), 'utf8')
const ai = readFileSync(new URL('./AiHubPanel.tsx', import.meta.url), 'utf8')
const privacyHub = readFileSync(
  new URL('./online-settings/hubs.tsx', import.meta.url),
  'utf8',
)
const experience = readFileSync(
  new URL('./online-settings/OnlineExperiencePage.tsx', import.meta.url),
  'utf8',
)
const preferCloud = readFileSync(
  new URL('./online-settings/PreferOfficialCloudChoice.tsx', import.meta.url),
  'utf8',
)
const uploads = readFileSync(
  new URL('./online-settings/OnlineUploadsPage.tsx', import.meta.url),
  'utf8',
)
const legal = readFileSync(
  new URL('./online-settings/OnlineLegalPages.tsx', import.meta.url),
  'utf8',
)
const connection = readFileSync(
  new URL('./online-settings/OnlineConnectionPage.tsx', import.meta.url),
  'utf8',
)
const gateway = readFileSync(
  new URL('./GatewaySettingsPanel.tsx', import.meta.url),
  'utf8',
)
const memory = readFileSync(
  new URL('./OnDeviceMemoryPanel.tsx', import.meta.url),
  'utf8',
)
const storage = readFileSync(
  new URL('./StorageManagerPanel.tsx', import.meta.url),
  'utf8',
)
const speech = readFileSync(
  new URL('../../plugins/speech-capture/web/SpeechSettingsPanel.tsx', import.meta.url),
  'utf8',
)
const modules = readFileSync(
  new URL('./CapabilityModulesPanel.tsx', import.meta.url),
  'utf8',
)
const modulePages = readFileSync(
  new URL('./moduleSettingsPages.tsx', import.meta.url),
  'utf8',
)

describe('settings hint layer', () => {
  it('opens from a keyboard button and closes without a native tooltip', () => {
    assert.match(hint, /type="button"/)
    assert.match(hint, /const triggerLabel = t\('settings\.hint\.open'\)/)
    assert.match(hint, /aria-label=\{triggerLabel\}/)
    assert.match(hint, /settings-hint-button-icon/)
    assert.doesNotMatch(hint, /<Button/)
    assert.match(hint, /aria-haspopup="dialog"/)
    assert.match(hint, /aria-expanded=\{open\}/)
    assert.match(hint, /role="dialog"/)
    assert.match(hint, /aria-modal="true"/)
    assert.match(hint, /event\.key !== 'Escape'/)
    assert.match(hint, /settings\.hint\.close/)
    assert.match(hint, /settings-hint-close/)
    assert.doesNotMatch(hint, /\btitle=/)
    assert.doesNotMatch(hint, /<dialog/)
    assert.match(css, /\.settings-hint-button\s*\{[^}]*appearance:\s*none/)
    assert.match(css, /\.settings-hint-button\s*\{[^}]*min-width:\s*44px/)
    assert.match(css, /\.settings-hint-button\s*\{[^}]*min-height:\s*44px/)
    assert.match(css, /\.settings-hint-button\s*\{[^}]*border-radius:\s*var\(--glass-radius-pill\)/)
    assert.match(css, /\.settings-hint-button-icon\s*\{/)
  })

  it('puts SettingsGroup and Field hints in that layer and keeps errors on the page', () => {
    assert.match(group, /<SettingsHint label=\{title \|\| ''\}>\{hint\}<\/SettingsHint>/)
    assert.doesNotMatch(group, /settings-group-hint/)
    assert.match(field, /<SettingsHint label=\{label\}>\{hint\}<\/SettingsHint>/)
    assert.match(field, /className="field-error"/)
    assert.doesNotMatch(field, /className="field-hint"/)
  })

  it('keeps page inset on the page container', () => {
    assert.match(css, /\.page\.settings-page\.host-page > \.settings-groups,/)
    assert.match(css, /\.settings-subpage-body\s*\{[^}]*padding-inline:\s*var\(--space-4\)/)
    assert.doesNotMatch(css, /margin-inline:\s*calc\(-1 \*/)
  })

  it('keeps how-to intros visible on the page and leaves cost and empty copy inline', () => {
    assert.doesNotMatch(llm, /<SettingsHint/)
    assert.match(llm, /<p>\{t\(model\.summaryKey\)\}<\/p>/)
    assert.doesNotMatch(llm, /visionPackHint/)
    assert.match(llm, /<p>\{t\('settings\.ondevice\.toolOnlyHint'\)\}<\/p>/)
    assert.match(llm, /!online[\s\S]{0,80}settings\.ondevice\.needNetwork/)
    assert.doesNotMatch(llm, /hint=\{!online \? t\('settings\.ondevice\.needNetwork'\)/)
    assert.match(llm, /settings\.ondevice\.packPendingHost/)
    assert.match(llm, /settings\.ondevice\.androidOnly/)
    assert.match(llm, /settings\.ondevice\.unavailableDevice/)
    assert.doesNotMatch(llm, /field-hint">\{t\(model\.summaryKey\)\}/)
    assert.doesNotMatch(llm, /field-hint">\{t\('settings\.ondevice\.toolOnlyHint'\)\}/)
    assert.doesNotMatch(llm, /field-hint">\{t\('settings\.ondevice\.needNetwork'\)\}/)
    assert.match(ai, /footer=\{t\('settings\.ai\.hub\.byokLockedHint'\)\}/)
    assert.doesNotMatch(ai, /hint=\{t\('settings\.ai\.hub\.byokLockedHint'\)\}/)
    assert.doesNotMatch(ai, /settings-page-intro/)
    assert.match(
      ai,
      /provider\.kind === 'pocket_official'[\s\S]{0,120}settings\.ai\.official\.mobileModels/,
    )
    assert.doesNotMatch(
      ai,
      /settings-section-preview[\s\S]{0,160}settings\.ai\.official\.mobileModels/,
    )
    assert.doesNotMatch(ai, /field-hint/)
    assert.match(
      ai,
      /<SettingsMissingNotice message=\{t\('settings\.ai\.provider\.needOnline'\)\}/,
    )
  })

  it('keeps long-form copy in SettingsHint rows and leaves status on the page', () => {
    assert.doesNotMatch(privacyHub, /settings\.online\.privacy\.hint/)
    assert.doesNotMatch(privacyHub, /settings-page-intro|settings-intro-with-hint|<SettingsHint|field-hint/)
    assert.match(privacyHub, /<Notice>\{t\('settings\.cloud\.localBuild'\)\}<\/Notice>/)
    assert.match(
      privacyHub,
      /<Notice>\{t\('settings\.online\.experience\.offline'\)\}<\/Notice>/,
    )
    assert.match(privacyHub, /hint=\{[\s\S]*settings\.online\.experience\.hint/)
    assert.match(privacyHub, /checked=\{experienceOn\}/)
    assert.match(privacyHub, /promptAccountLogin\(t\('settings\.cloud\.diag\.needLogin'\)\)/)
    assert.match(privacyHub, /hint=\{t\('settings\.online\.autoUpload\.hint'\)\}/)
    assert.match(privacyHub, /<SessionDetailsConsentRow/)
    assert.doesNotMatch(privacyHub, /settings\.online\.sessionDetails\.hint/)

    assert.doesNotMatch(
      experience,
      /<SettingsHint|settings-page-intro|settings-section-preview|field-hint/,
    )
    assert.match(experience, /hint=\{[\s\S]*settings\.online\.experience\.hint/)
    assert.match(experience, /checked=\{experienceOn\}/)
    assert.match(experience, /promptAccountLogin\(t\('settings\.cloud\.diag\.needLogin'\)\)/)
    assert.match(experience, /hint=\{t\('settings\.online\.autoUpload\.hint'\)\}/)
    assert.match(
      experience,
      /<Notice>\{t\('settings\.online\.experience\.offline'\)\}<\/Notice>/,
    )
    assert.match(experience, /<SessionDetailsConsentRow/)

    assert.doesNotMatch(preferCloud, /<SettingsHint/)
    assert.doesNotMatch(preferCloud, /showHint/)
    assert.doesNotMatch(preferCloud, /prefer-cloud-lead/)
    assert.doesNotMatch(preferCloud, /settings\.online\.preferCloud\.hint/)
    assert.doesNotMatch(preferCloud, /settings\.online\.preferCloud\.officialHint/)
    assert.doesNotMatch(preferCloud, /settings\.online\.preferCloud\.ownHint/)
    assert.match(preferCloud, /prefer-official-cloud-choice/)
    assert.match(preferCloud, /quotaPreview/)
    assert.match(preferCloud, /testId="prefer-cloud-official-primary"/)
    assert.match(preferCloud, /onOpenPoints/)
    assert.match(preferCloud, /testId="prefer-cloud-official-subscribe"/)
    assert.match(preferCloud, /testId="prefer-cloud-own-byok"/)
    assert.match(preferCloud, /testId="prefer-cloud-own-ondevice"/)
    assert.doesNotMatch(preferCloud, /prefer-cloud-own-mine/)
    assert.doesNotMatch(preferCloud, /settings-intro-with-hint/)
    assert.doesNotMatch(css, /\.prefer-cloud-lead\b/)

    assert.doesNotMatch(uploads, /settings-page-intro|settings-intro-with-hint|<SettingsHint/)
    assert.match(uploads, /<p>\{t\('settings\.online\.uploads\.hint'\)\}<\/p>/)
    assert.match(uploads, /<p>\{t\('settings\.online\.uploads\.footerNote'\)\}<\/p>/)
    assert.match(uploads, /<Notice>\{t\('settings\.online\.uploads\.empty'\)\}<\/Notice>/)
    assert.match(uploads, /field-hint">[\s\n]*\{t\('settings\.online\.uploads\.correlationId'\)\}/)
    assert.doesNotMatch(uploads, /field-hint[\s\S]{0,120}settings\.online\.uploads\.hint/)

    assert.match(legal, /footer=\{t\('settings\.online\.legal\.hint'\)\}/)
    assert.doesNotMatch(legal, /<SettingsHint|settings-page-intro|field-hint/)
    assert.match(legal, /settings-section-preview">[\s\S]*settings\.online\.legal\.accepted/)
    assert.doesNotMatch(legal, /settings-section-preview">\{t\('settings\.online\.legal\.hint'\)\}/)

    assert.doesNotMatch(connection, /offlineHint|<SettingsHint|field-hint|settings-page-intro/)
    assert.match(connection, /settings\.online\.backend\.officialIn/)
    assert.match(connection, /hint: officialIn/)

    assert.match(
      ai,
      /footer=\{showRateFooter \? t\('settings\.ai\.rate\.peakHint'\) : undefined\}/,
    )
    assert.doesNotMatch(ai, /<SettingsHint/)
    assert.doesNotMatch(ai, /settings\.ai\.rate\.peakHint'\)\}<\/SettingsHint>/)
    assert.match(ai, /<SettingsMissingNotice message=\{t\('settings\.ai\.provider\.missing'\)\}/)
    assert.doesNotMatch(memory, /settings\.ondeviceMemory\.androidOnly/)
    assert.match(memory, /footer=\{t\('settings\.ondeviceMemory\.statusHint'\)\}/)
    assert.match(storage, /className="settings-error"/)
    assert.doesNotMatch(storage, /field-hint/)
    assert.match(speech, /className="settings-error"/)
    assert.doesNotMatch(speech, /field-hint/)
    assert.match(modulePages, /<SettingsMissingNotice message=\{ctx\.t\('settings\.modules\.missing'\)\}/)
    assert.doesNotMatch(modules, /settings\.modules\.missing/)
    assert.match(modules, /className="settings-error"/)
    assert.doesNotMatch(modules, /field-hint/)
    assert.match(gateway, /footer=\{t\('settings\.gateway\.mcp\.hint'\)\}/)
    assert.doesNotMatch(gateway, /field-hint">\{t\('settings\.gateway\.mcp\.hint'\)\}/)
    assert.doesNotMatch(gateway, /hint=\{t\('settings\.gateway\.mcp\.hint'\)\}/)
  })

  it('does not leave a lone SettingsHint in settings-intro-with-hint', () => {
    const offenders: string[] = []
    for (const file of listTsxFiles(componentsRoot)) {
      const source = readFileSync(file, 'utf8')
      if (hasLoneSettingsHintIntro(source)) {
        offenders.push(file.slice(componentsRoot.length + 1))
      }
    }
    assert.deepEqual(
      offenders,
      [],
      `lone SettingsHint intro rows: ${offenders.join(', ')}`,
    )
  })
})

describe('SettingsHint host kinds', () => {
  const sheetCss = readFileSync(
    new URL('../styles/settings-hint.css', import.meta.url),
    'utf8',
  )
  it('chooses presentation from the host kind, not the viewport', () => {
    assert.match(hint, /resolveHostUiKind\(\) === 'mobile'/)
    assert.doesNotMatch(hint, /innerWidth|matchMedia/)
  })
  it('mobile uses a text trigger and a bottom sheet without a centered close button', () => {
    const mobileBranch = hint.slice(
      hint.indexOf('open && mobile'),
      hint.indexOf('open && !mobile'),
    )
    assert.match(mobileBranch, /settings-hint-sheet/)
    assert.match(mobileBranch, /layer="hint-sheet"/)
    assert.doesNotMatch(mobileBranch, /<Button/)
    assert.doesNotMatch(hint, /<svg viewBox/)
  })
  it('sheet keeps the safe area, a height cap and an internal scroll', () => {
    assert.match(sheetCss, /safe-area-inset-bottom/)
    assert.match(sheetCss, /max-height:\s*min\(72vh/)
    assert.match(sheetCss, /@supports \(height: 100dvh\)[\s\S]*72dvh/)
    assert.match(sheetCss, /\.settings-hint-sheet-body[\s\S]*overflow: auto/)
    assert.match(css, /\.settings-hint-button\s*\{[^}]*min-height:\s*44px/)
  })
  it('mobile sheet docks to the screen edge instead of centering a flat bottom', () => {
    const layer = sheetCss.match(
      /\.modal-backdrop\[data-layer='hint-sheet'\]\s*\{([^}]+)\}/,
    )
    assert.ok(layer)
    assert.match(layer[1], /align-content:\s*end/)
    assert.match(layer[1], /padding:\s*0/)
    assert.match(
      sheetCss,
      /\.settings-hint-sheet\s*\{[^}]*border-radius:\s*var\(--glass-radius-sheet\)\s+var\(--glass-radius-sheet\)\s+0\s+0/s,
    )
  })
  it('every end-aligned modal layer also pins the grid track', () => {
    const srcRoot = join(componentsRoot, '..')
    const offenders: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (name === 'node_modules' || name === 'dist') continue
        const path = join(dir, name)
        const st = statSync(path)
        if (st.isDirectory()) {
          walk(path)
          continue
        }
        if (!name.endsWith('.css')) continue
        const css = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
        const re = /\.modal-backdrop\[data-layer='([^']+)'\]\s*\{([^}]+)\}/g
        let match: RegExpExecArray | null
        while ((match = re.exec(css))) {
          const body = match[2]
          const itemsEnd = /align-items:\s*(end|flex-end)/.test(body)
          const contentEnd = /align-content:\s*(end|flex-end)/.test(body)
          if (itemsEnd && !contentEnd) {
            offenders.push(`${path.slice(srcRoot.length + 1)} [${match[1]}]`)
          }
        }
      }
    }
    walk(srcRoot)
    assert.deepEqual(offenders, [])
  })
  it('desktop keeps the dialog with its own close button', () => {
    const desktopBranch = hint.slice(hint.indexOf('open && !mobile'))
    assert.match(desktopBranch, /settings-hint-layer/)
    assert.match(desktopBranch, /settings-hint-close/)
    assert.match(desktopBranch, /settings-hint-layer/)
  })

  it('uses a single SettingsHint module for every trigger import site', () => {
    const offenders: string[] = []
    for (const file of listTsxFiles(componentsRoot)) {
      const source = readFileSync(file, 'utf8')
      if (source.includes('settings-hint-button') && !source.includes('SettingsHint')) {
        offenders.push(file.slice(componentsRoot.length + 1))
      }
    }
    assert.deepEqual(offenders, [])
  })
})
