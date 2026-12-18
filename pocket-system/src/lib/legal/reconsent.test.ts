import { readSettingsCss } from '../../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CloudNotConfiguredError } from '../cloud/commercial-core.ts'
import { saveCloudUiPrefs, setCloudSessionToken } from '../cloud/prefs.ts'
import {
  setLegalAccepted,
  setServiceProfile,
} from '../cloud/serviceProfile.ts'
import {
  bindLegalConsentHost,
  ensureOfficialLegalAccepted,
  requestLegalConsent,
} from './reconsent.ts'

const memory = new Map<string, string>()
const here = dirname(fileURLToPath(import.meta.url))

function installLocalStorageMock() {
  memory.clear()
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

function signedInOfficialStaleLegal() {
  installLocalStorageMock()
  setServiceProfile('official')
  saveCloudUiPrefs({
    enabled: true,
    privacyAccepted: false,
    userMode: 'standard',
  })
  setCloudSessionToken('sess-1')
}

afterEach(() => {
  bindLegalConsentHost(null)
  memory.clear()
})

describe('requestLegalConsent', () => {
  it('returns true when already accepted', async () => {
    installLocalStorageMock()
    setLegalAccepted(true)
    assert.equal(await requestLegalConsent(), true)
  })

  it('returns false when no host is mounted', async () => {
    installLocalStorageMock()
    assert.equal(await requestLegalConsent(), false)
  })

  it('resolves with the host choice', async () => {
    installLocalStorageMock()
    bindLegalConsentHost((resolve) => resolve(true))
    assert.equal(await requestLegalConsent(), true)
  })
})

describe('ensureOfficialLegalAccepted', () => {
  it('returns after the user agrees in the modal', async () => {
    signedInOfficialStaleLegal()
    bindLegalConsentHost((resolve) => resolve(true))
    await assert.doesNotReject(() => ensureOfficialLegalAccepted('llm_proxy'))
  })

  it('throws when the user declines', async () => {
    signedInOfficialStaleLegal()
    bindLegalConsentHost((resolve) => resolve(false))
    await assert.rejects(
      () => ensureOfficialLegalAccepted('llm_proxy'),
      (err: unknown) =>
        err instanceof CloudNotConfiguredError &&
        err.code === 'legal_reconsent_required',
    )
  })

  it('skips selfhost account calls', async () => {
    installLocalStorageMock()
    setServiceProfile('selfhost', { selfhostApiBase: 'https://api.example.com' })
    saveCloudUiPrefs({
      enabled: true,
      privacyAccepted: false,
      userMode: 'standard',
    })
    await ensureOfficialLegalAccepted('account')
  })

  it('skips create-replay lab so scripted create is not covered by the modal', async () => {
    signedInOfficialStaleLegal()
    const prev = globalThis.location
    Object.defineProperty(globalThis, 'location', {
      value: { search: '?pocket-create-replay=expense-v1', hostname: 'localhost' },
      configurable: true,
    })
    try {
      bindLegalConsentHost(() => {
        throw new Error('create replay must not open legal')
      })
      await ensureOfficialLegalAccepted('llm_proxy')
    } finally {
      Object.defineProperty(globalThis, 'location', {
        value: prev,
        configurable: true,
      })
    }
  })
})

describe('legal reconsent surfaces', () => {
  it('one dialog answers launch and feature requests', () => {
    const app = readFileSync(join(here, '../../App.tsx'), 'utf8')
    assert.equal(app.split('<LegalConsentPrompt />').length, 2)
    assert.doesNotMatch(app, /LegalReconsentHost|FirstLaunchPrivacyGate/)
    const src = readFileSync(join(here, '../../components/LegalConsentPrompt.tsx'), 'utf8')
    assert.match(src, /bindLegalConsentHost\(/)
    assert.match(src, /readLaunchLegalPrompt\(\)/)
    assert.match(src, /readFeatureLegalPrompt\(\)/)
    // Overlapping feature requests share one answer; none is left pending.
    assert.match(src, /waiting: \[\.\.\.\(prev\?\.waiting \?\? \[\]\), resolve\]/)
    assert.match(src, /for \(const resolve of prompt\.waiting\) resolve\(agreed\)/)
    assert.match(src, /<LegalDocViewer docId=\{docId\}/)
    const viewer = readFileSync(join(here, '../../components/LegalDocViewer.tsx'), 'utf8')
    assert.match(viewer, /bodyClassName="has-legal-frame"/)
    assert.match(viewer, /className="legal-doc-frame legal-reconsent-frame"/)
    const settings = readSettingsCss()
    assert.match(
      settings,
      /\.modal-body\.has-legal-frame \{[^}]*display:\s*flex[^}]*flex-direction:\s*column[^}]*min-height:\s*12rem/,
    )
  })

  it('account page confirms in place and does not send users to legal settings', () => {
    const src = [
      readFileSync(join(here, '../../components/online-settings/OnlineAccountPage.tsx'), 'utf8'),
      readFileSync(join(here, '../../components/online-settings/AccountSignedInPanel.tsx'), 'utf8'),
      readFileSync(join(here, '../../components/online-settings/AccountAuthFooter.tsx'), 'utf8'),
    ].join('\n')
    assert.match(src, /settings\.online\.legal\.reconsentConfirm/)
    assert.doesNotMatch(src, /onNavigate\('online-legal'\)/)
  })

  it('official user actions ask in-place before requireCloud', () => {
    const files = [
      '../cloud/providers/api-client.ts',
      '../cloud/llm.ts',
      '../cloud/speech.ts',
      '../cloud/backups.ts',
      '../cloud/catalogs.ts',
      '../assetKits/sync.ts',
      '../agent/constraints/sync.ts',
    ]
    for (const rel of files) {
      const src = readFileSync(join(here, rel), 'utf8')
      assert.match(
        src,
        /ensureOfficialLegalAccepted/,
        `${rel} must show the legal modal before the official gate`,
      )
    }
  })
})
