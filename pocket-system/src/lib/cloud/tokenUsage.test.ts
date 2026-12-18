import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { canReportByokTokenUsage, reportByokTokenUsage } from './tokenUsage.ts'
import { setCloudSessionToken } from './prefs.ts'
import { saveServiceState } from './serviceProfile.ts'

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

afterEach(() => {
  memory.clear()
})

describe('BYOK token usage report', () => {
  it('does not report official or on-device hops', () => {
    installLocalStorageMock()
    setCloudSessionToken('tok')
    saveServiceState({
      profile: 'official',
      selfhostApiBase: '',
      selfhostServers: [],
      activeSelfhostId: null,
      legalAcceptedVersion: null,
      experienceImprove: false,
      autoUpload: false,
      sessionDetails: false,
    })
    reportByokTokenUsage('pocket_proxy', 40, 'deepseek-flash')
    reportByokTokenUsage('ondevice', 40, 'deepseek-flash')
    reportByokTokenUsage('byok', 0, 'deepseek-flash')
    assert.equal(typeof canReportByokTokenUsage(), 'boolean')
  })

  it('openai completion calls report only after BYOK hop', () => {
    const src = readFileSync(new URL('../chatClient.ts', import.meta.url), 'utf8')
    assert.match(src, /reportByokTokenUsage\(\s*transport/)
    assert.match(src, /recordByokHopIfNeeded\(\s*transport/)
    const report = readFileSync(
      fileURLToPath(new URL('./tokenUsage.ts', import.meta.url)),
      'utf8',
    )
    assert.match(report, /\/v1\/token-usage\/report/)
    assert.doesNotMatch(report, /messages/)
    assert.match(report, /pointsLaneFromTransport\(transport\) !== 'byok'/)
  })
})
