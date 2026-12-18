import { readStudioAgentRunSource } from '../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadSkipOpenTrialConfirm } from './officialTemplates/trial.ts'
import {
  listRememberedChoices,
  loadRememberedChoice,
  REMEMBER_CHOICE_DEFAULT,
  saveRememberedChoice,
} from './rememberedChoices.ts'

const here = dirname(fileURLToPath(import.meta.url))

const memory = new Map<string, string>()

before(() => {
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
})

afterEach(() => memory.clear())

describe('remembered choices', () => {
  it('lists every skip/remember toggle and can turn each back on', () => {
    const ids = listRememberedChoices().map((row) => row.id)
    assert.deepEqual(ids, ['trial-ask'])
    assert.equal(loadRememberedChoice('trial-ask'), true)

    saveRememberedChoice('trial-ask', false)
    assert.equal(loadSkipOpenTrialConfirm(), true)
    saveRememberedChoice('trial-ask', true)
    assert.equal(loadSkipOpenTrialConfirm(), false)
  })

  it('defaults first-ask remember checkboxes to on', () => {
    assert.equal(REMEMBER_CHOICE_DEFAULT, true)
    const trial = readFileSync(
      join(here, '../components/TrialConfirmHost.tsx'),
      'utf8',
    )
    const createPrefs = readStudioAgentRunSource()
    assert.match(trial, /setSkipRemind\(REMEMBER_CHOICE_DEFAULT\)/)
    assert.match(createPrefs, /setCreatePrefsRemember\(REMEMBER_CHOICE_DEFAULT\)/)
    assert.doesNotMatch(trial, /setSkipRemind\(false\)/)
  })

  it('first-ask remember prompts are not full-page modals', () => {
    const trial = readFileSync(
      join(here, '../components/TrialConfirmHost.tsx'),
      'utf8',
    )
    assert.match(trial, /RememberAskCard/)
    assert.match(trial, /kind === 'reset'/)
    const css = readFileSync(
      join(here, '../styles/remember-ask-card.css'),
      'utf8',
    )
    assert.doesNotMatch(css, /modal-backdrop|color-scrim/)
  })
})
