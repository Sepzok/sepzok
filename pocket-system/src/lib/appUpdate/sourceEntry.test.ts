import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const panel = readFileSync(
  new URL('../../components/AppUpdatePanel.tsx', import.meta.url),
  'utf8',
)
const autoCheckHook = readFileSync(
  new URL('./useAppUpdateAutoCheck.ts', import.meta.url),
  'utf8',
)
const settingsView = readFileSync(
  new URL('../../views/SettingsView.tsx', import.meta.url),
  'utf8',
)

describe('update source entry (normal users vs developer options)', () => {
  it('the editable manifest input is rendered only after the editability guard', () => {
    const guard = panel.indexOf('if (!updateSourceUserEditable()) return null')
    const input = panel.indexOf('<TextInput')
    assert.ok(guard > 0, 'guard missing')
    assert.ok(input > guard, 'TextInput must come after the guard')
  })

  it('the hub source entry row is gated by the same editability check', () => {
    const gate = panel.indexOf('{updateSourceUserEditable() ? (')
    const entry = panel.indexOf("onNavigate?.('source')")
    assert.ok(gate > 0 && entry > gate, 'source nav row must sit inside the gate')
  })

  it('the hub does not show an editable input and only shows a read-only host line', () => {
    const hub = panel.slice(panel.indexOf("if (section === 'hub')"), panel.indexOf("if (section === 'auto')"))
    assert.doesNotMatch(hub, /TextInput/)
    assert.match(hub, /settings\.update\.source\.host/)
  })

  it('every save path goes through persistSource, which confirms non-official hosts', () => {
    assert.match(panel, /async function persistSource\(\)/)
    assert.match(panel, /requestHostConfirm\(\{/)
    assert.match(panel, /settings\.update\.source\.confirm\.title/)
    assert.doesNotMatch(panel, /saveAppUpdateManifestUrl\(manifestDraft\)[\s\S]{0,40}setManifestDraft\(url\)/)
    const direct = panel.match(/saveAppUpdateManifestUrl\(manifestDraft\)/g) ?? []
    assert.equal(direct.length, 1, 'only persistSource may call saveAppUpdateManifestUrl')
  })

  it('the settings router hides the source page from normal users on official channels', () => {
    assert.match(settingsView, /if \(id === 'application-update-source'\) return updateSourceUserEditable\(\)/)
    assert.match(settingsView, /page === 'application-update-source' && !updateSourceUserEditable\(\)/)
  })

  it('seeding receives the developer-mode switch as an explicit argument', () => {
    assert.match(panel, /seedAppUpdateManifestUrlOnce\(\s*v\.defaultManifestUrl,\s*developerModeOn\(\),?\s*\)/)
    assert.match(autoCheckHook, /seedAppUpdateManifestUrlOnce\(\s*local\.defaultManifestUrl,\s*developerModeOn\(\),?\s*\)/)
  })

  it('the gate reads the real developer-mode switch, not the advanced-group visibility', () => {
    const gate = readFileSync(new URL('../settings/developerGate.ts', import.meta.url), 'utf8')
    const body = gate.slice(gate.indexOf('export function updateSourceUserEditable'))
    assert.match(body, /developerModeOn\(\)/)
    assert.doesNotMatch(body, /developerOptionsUnlocked/)
  })

  it('the version line toggles developer mode by taps and the panel re-renders on change', () => {
    const version = readFileSync(
      new URL('../../views/settings/pages/AppVersionSettingsPage.tsx', import.meta.url),
      'utf8',
    )
    assert.match(version, /nextDevModeTap\(/)
    assert.match(version, /setDeveloperMode\(true\)/)
    assert.match(panel, /subscribeDeveloperMode\(bumpDevMode\)/)
  })

  it('the developer options page carries the switch with its hint in the hint layer', () => {
    const dev = readFileSync(
      new URL('../../components/DeveloperSettingsPanel.tsx', import.meta.url),
      'utf8',
    )
    assert.match(dev, /hint=\{t\('settings\.devMode\.hint'\)\}/)
    assert.match(dev, /settings\.devMode\.toggle/)
    assert.doesNotMatch(dev, /<SettingsGroup hint=\{t\('settings\.devMode\.hint'\)\}>/)
    assert.match(dev, /onChange=\{\(on\) => setDeveloperMode\(on\)\}/)
  })
})
