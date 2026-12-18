import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  advanceCreateGuidePhase,
  getCreateGuidePhase,
  guideTargetForPhase,
  isCreateGuideDone,
  isShellSpotlightPhase,
  markCreateGuideDone,
  nextCreateGuidePhase,
  resetCreateGuide,
  shouldAutoStartCreateGuide,
  startCreateGuide,
  setCreateGuidePhase,
} from './state.ts'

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

describe('createGuide state', () => {
  it('start / get / advance / done', () => {
    installLocalStorageMock()
    assert.equal(isCreateGuideDone(), false)
    assert.equal(getCreateGuidePhase(), null)

    assert.equal(startCreateGuide(), 'expectations')
    assert.equal(getCreateGuidePhase(), 'expectations')
    assert.equal(isCreateGuideDone(), false)

    setCreateGuidePhase('spotlightPlus')
    assert.equal(getCreateGuidePhase(), 'spotlightPlus')

    advanceCreateGuidePhase('spotlightPlus', 'pickExample')
    assert.equal(getCreateGuidePhase(), 'pickExample')

    // Does not go backwards
    assert.equal(
      advanceCreateGuidePhase('pickExample', 'spotlightPlus'),
      'pickExample',
    )

    markCreateGuideDone()
    assert.equal(isCreateGuideDone(), true)
    assert.equal(getCreateGuidePhase(), null)
  })

  it('reset clears done and returns to expectations', () => {
    installLocalStorageMock()
    markCreateGuideDone()
    resetCreateGuide()
    assert.equal(isCreateGuideDone(), false)
    assert.equal(getCreateGuidePhase(), 'expectations')
  })

  it('startCreateGuide and restartCreateGuide have no production callers', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const launcher = readFileSync(join(here, '../../app/useStudioLauncher.ts'), 'utf8')
    const settings = readFileSync(join(here, '../../views/SettingsView.tsx'), 'utf8')
    const app = readAppSource()
    assert.doesNotMatch(launcher, /restartCreateGuide/)
    assert.doesNotMatch(launcher, /startCreateGuide\(/)
    assert.doesNotMatch(settings, /settings\.nav\.createGuide/)
    assert.doesNotMatch(app, /startCreateGuide\(/)
    assert.doesNotMatch(app, /restartCreateGuide/)
  })

  it('shouldAutoStartCreateGuide stays off so empty home can lead', () => {
    installLocalStorageMock()
    assert.equal(
      shouldAutoStartCreateGuide({
        onboardingDone: true,
        shellHomeView: true,
      }),
      false,
    )
  })

  it('nextCreateGuidePhase ends after first success instead of touring tabs', () => {
    assert.equal(nextCreateGuidePhase('suggestModify'), 'done')
    assert.equal(nextCreateGuidePhase('tourHomePanel'), 'tourWorkbenchPanel')
    assert.equal(nextCreateGuidePhase('tourWorkbenchPanel'), 'tourLibrary')
    assert.equal(nextCreateGuidePhase('tourLibrary'), 'done')
  })

  it('guideTargetForPhase and isShellSpotlightPhase', () => {
    assert.equal(guideTargetForPhase('spotlightPlus'), 'quick-create')
    assert.equal(guideTargetForPhase('tourHomePanel'), 'home-tab')
    assert.equal(guideTargetForPhase('tourWorkbenchPanel'), 'discover-tab')
    assert.equal(guideTargetForPhase('tourLibrary'), 'library-tab')
    assert.equal(guideTargetForPhase('pickExample'), null)
    assert.equal(isShellSpotlightPhase('tourHomePanel'), true)
    assert.equal(isShellSpotlightPhase('awaitBuild'), false)
  })

  it('tour panels follow suggestModify and keep Skip path after awaitBuild', () => {
    // Generate done (or failed) → suggestModify → Skip/tour must remain reachable.
    assert.equal(nextCreateGuidePhase('awaitBuild'), 'suggestModify')
    assert.equal(nextCreateGuidePhase('suggestModify'), 'done')
    assert.equal(isShellSpotlightPhase('suggestModify'), false)
    assert.equal(isShellSpotlightPhase('tourHomePanel'), true)
  })

  it('chip install path may jump pickExample → suggestModify', () => {
    installLocalStorageMock()
    startCreateGuide()
    setCreateGuidePhase('pickExample')
    assert.equal(
      advanceCreateGuidePhase('pickExample', 'suggestModify'),
      'suggestModify',
    )
    assert.equal(getCreateGuidePhase(), 'suggestModify')
  })
})
