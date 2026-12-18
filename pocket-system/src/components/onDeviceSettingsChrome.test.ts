import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../..')

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8')
}

const pages = [
  'src/components/OnDeviceLlmPanel.tsx',
  'src/components/OnDeviceMemoryPanel.tsx',
  'src/components/OnDeviceOcrPanel.tsx',
  'src/components/OnDeviceImagePanel.tsx',
  'src/components/OnDeviceDetectPanel.tsx',
  'src/components/OnDeviceVisionTestSection.tsx',
  'src/components/OnDeviceRuntimeRow.tsx',
  'src/components/OnDeviceRuntimeLogPanel.tsx',
  'src/components/EnginePackSettings.tsx',
  'plugins/ondevice-engine-laya/web/settingsPanel.ts',
]

/** Opening tag only, so a toggle hint= inside the group does not count. */
function groupOpenings(source: string): string[] {
  const opens: string[] = []
  const re = /<SettingsGroup\b/g
  let match: RegExpExecArray | null
  while ((match = re.exec(source))) {
    let depth = 0
    let quote: string | null = null
    for (let i = match.index + '<SettingsGroup'.length; i < source.length; i++) {
      const ch = source[i]
      if (quote) {
        if (ch === '\\') {
          i += 1
          continue
        }
        if (ch === quote) quote = null
        continue
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch
        continue
      }
      if (ch === '{') depth += 1
      else if (ch === '}') depth -= 1
      else if (ch === '>' && depth === 0) {
        opens.push(source.slice(match.index, i + 1))
        break
      }
    }
  }
  return opens
}

function introBlocks(source: string): string[] {
  const blocks: string[] = []
  const re = /<div className="settings-page-intro">([\s\S]*?)<\/div>/g
  let match: RegExpExecArray | null
  while ((match = re.exec(source))) blocks.push(match[1])
  return blocks
}

const introBanned = [
  'summaryKey',
  'visionPackHint',
  'toolOnlyHint',
  'visionTestHint',
  'statusHint',
  'otherHint',
  'installedOtherHint',
  'migrationBannerHint',
  'needNetwork',
  'enginePending',
  'autoHint',
  'hubPreview',
]

describe('on-device settings chrome', () => {
  it('keeps explanations off lone hint rows and title-synonym intros', () => {
    for (const rel of pages) {
      const source = read(rel)
      assert.doesNotMatch(source, /<SettingsHint/, `${rel} has a SettingsHint row`)
      assert.doesNotMatch(source, /className="settings-hint"/, rel)
      assert.doesNotMatch(source, /className: 'settings-hint'/, rel)
      assert.doesNotMatch(source, /className: "settings-hint"/, rel)
      for (const open of groupOpenings(source)) {
        assert.doesNotMatch(open, /\bhint\s*=/, `${rel} SettingsGroup hint=: ${open}`)
      }
      for (const block of introBlocks(source)) {
        for (const key of introBanned) {
          assert.doesNotMatch(block, new RegExp(key), `${rel} intro contains ${key}`)
        }
      }
    }
  })

  it('does not use field-hint; a page intro is only an error or unavailable state', () => {
    for (const rel of pages) {
      assert.doesNotMatch(read(rel), /field-hint/, rel)
    }
    const llm = read('src/components/OnDeviceLlmPanel.tsx')
    const intros = introBlocks(llm)
    assert.ok(intros.length >= 2)
    const joined = intros.join('\n')
    assert.match(joined, /settings-error/)
    assert.match(joined, /settings\.ondevice\.packPendingHost/)
    assert.match(joined, /settings\.ondevice\.androidOnly/)
    assert.match(joined, /settings\.ondevice\.unavailableDevice/)
    for (const key of introBanned) {
      assert.doesNotMatch(joined, new RegExp(key), key)
    }
  })

  it('keeps consequence copy on the page at a lower tier', () => {
    const llm = read('src/components/OnDeviceLlmPanel.tsx')
    const memory = read('src/components/OnDeviceMemoryPanel.tsx')
    const vision = read('src/components/OnDeviceVisionTestSection.tsx')
    const detect = read('src/components/OnDeviceDetectPanel.tsx')
    const image = read('src/components/OnDeviceImagePanel.tsx')
    const ocr = read('src/components/OnDeviceOcrPanel.tsx')
    const decision = read('plugins/ondevice-engine-laya/web/settingsPanel.ts')

    assert.match(llm, /<p>\{t\(model\.summaryKey\)\}<\/p>/)
    assert.match(llm, /<p>\{t\('settings\.ondevice\.toolOnlyHint'\)\}<\/p>/)
    assert.match(llm, /settings\.ondevice\.needNetwork/)
    assert.match(llm, /settings\.ondevice\.packPendingHost/)
    assert.match(llm, /settings\.ondevice\.androidOnly/)
    assert.match(llm, /settings\.ondevice\.unavailableDevice/)
    assert.match(llm, /settings\.ondevice\.enginePending/)
    assert.match(llm, /footer=\{t\('settings\.ondevice\.migrationBannerHint'\)\}/)
    assert.match(llm, /footer=\{t\('settings\.ondevice\.installedOtherHint'\)\}/)
    assert.doesNotMatch(llm, /settings\.ondevice\.otherHint/)
    assert.doesNotMatch(llm, /visionPackHint/)

    assert.match(memory, /footer=\{t\('settings\.ondeviceMemory\.statusHint'\)\}/)
    assert.match(memory, /hint=\{t\('settings\.ondeviceMemory\.lazyLoadLlmHint'\)\}/)
    assert.match(memory, /hint=\{t\('settings\.ondeviceMemory\.autoBackgroundHint'\)\}/)
    assert.match(memory, /hint=\{t\('settings\.ondeviceMemory\.autoLowMemoryHint'\)\}/)
    assert.doesNotMatch(memory, /settings\.ondeviceMemory\.autoHint/)
    assert.doesNotMatch(memory, /settings-page-intro/)

    assert.match(vision, /footer=\{t\('settings\.ondevice\.visionTestHint'\)\}/)
    assert.doesNotMatch(vision, /settings\.ondevice\.androidOnly/)

    assert.match(detect, /<p>\{t\('settings\.ondeviceDetect\.hint'\)\}<\/p>/)
    assert.match(detect, /<p>\{t\('settings\.ondeviceDetect\.engineHint'\)\}<\/p>/)

    assert.match(image, /settings-section-preview">\{t\('settings\.ondeviceImage\.needInstalled'\)\}/)
    assert.doesNotMatch(image, /settings-page-intro/)
    assert.match(ocr, /settings-section-preview">\{t\('settings\.ondeviceOcr\.needInstalled'\)\}/)
    assert.doesNotMatch(ocr, /settings-page-intro/)
    assert.match(ocr, /settings\.ondeviceOcr\.model/)

    assert.match(decision, /props\.hint/)
    assert.match(decision, /props\.engineHint/)
    assert.doesNotMatch(decision, /settings-hint/)
    assert.match(decision, /props\.removeTitle\(pack\.title\)/)
    assert.match(read('src/components/OnDeviceDetectPanel.tsx'), /settings\.ondeviceDetect\.removePack/)

    const memoryAt = llm.indexOf('<OnDeviceMemoryPanel />')
    const removeAt = llm.indexOf("settings.ondevice.engineRemove")
    assert.ok(memoryAt > 0 && removeAt > memoryAt)
  })
})
