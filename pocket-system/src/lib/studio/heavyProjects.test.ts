import { readStudioAgentRunSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  ALLOW_HEAVY_PROJECTS_STORAGE_KEY,
  filesNeedHeavyProjects,
  lastUserTextFromHistory,
  loadAllowHeavyProjects,
  resolveAllowHeavyProjects,
  saveAllowHeavyProjects,
  textNeedsHeavyProjects,
} from './heavyProjects.ts'

const store = new Map<string, string>()

const localStorageMock = {
  getItem(key: string) {
    return store.has(key) ? store.get(key)! : null
  },
  setItem(key: string, value: string) {
    store.set(key, String(value))
  },
  removeItem(key: string) {
    store.delete(key)
  },
}

describe('heavyProjects', () => {
  afterEach(() => {
    store.clear()
  })

  it('defaults to false', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    assert.equal(loadAllowHeavyProjects(), false)
  })

  it('saves on as 1 and loads true', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    assert.equal(saveAllowHeavyProjects(true), true)
    assert.equal(store.get(ALLOW_HEAVY_PROJECTS_STORAGE_KEY), '1')
    assert.equal(loadAllowHeavyProjects(), true)
  })

  it('clears key when off', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    assert.equal(saveAllowHeavyProjects(true), true)
    assert.equal(saveAllowHeavyProjects(false), true)
    assert.equal(store.has(ALLOW_HEAVY_PROJECTS_STORAGE_KEY), false)
    assert.equal(loadAllowHeavyProjects(), false)
  })

  it('returns false when storage throws', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem() {
          throw new Error('denied')
        },
        setItem() {
          throw new Error('denied')
        },
        removeItem() {
          throw new Error('denied')
        },
      },
      configurable: true,
    })
    assert.equal(saveAllowHeavyProjects(true), false)
  })
})

describe('resolveAllowHeavyProjects', () => {
  it('opted-in wins without scanning text', () => {
    assert.equal(
      resolveAllowHeavyProjects({ optedIn: true, userPrompt: '记账' }),
      true,
    )
  })

  it('keeps light apps off when the prompt is not 3D', () => {
    assert.equal(
      resolveAllowHeavyProjects({ optedIn: false, userPrompt: '做个记账本' }),
      false,
    )
    assert.equal(textNeedsHeavyProjects('2D 消除'), false)
    assert.equal(textNeedsHeavyProjects('立体声'), false)
    assert.equal(textNeedsHeavyProjects('不要重度 3D 或完整游戏引擎'), false)
    assert.equal(
      textNeedsHeavyProjects('do not build your own backend, heavy 3D, or a full game engine'),
      false,
    )
  })

  it('unlocks from this-turn 3D need without flipping opt-in', () => {
    assert.equal(
      resolveAllowHeavyProjects({
        optedIn: false,
        userPrompt: '提供一道初中立体几何题并做3d演示让用户明白原理',
      }),
      true,
    )
    assert.equal(
      resolveAllowHeavyProjects({
        optedIn: false,
        userPrompt: '用threejs不用本机3d',
      }),
      true,
    )
  })

  it('reads only the latest user message, not assistant history', () => {
    assert.equal(
      resolveAllowHeavyProjects({
        optedIn: false,
        userPrompt: '继续记账',
        history: [
          { role: 'assistant', content: 'new THREE.WebGLRenderer()' },
          { role: 'system', content: '立体游戏' },
          { role: 'user', content: '记一笔午饭' },
        ],
      }),
      false,
    )
    assert.equal(
      resolveAllowHeavyProjects({
        optedIn: false,
        userPrompt: '',
        history: [
          { role: 'assistant', content: '好的' },
          { role: 'user', content: '做个立体几何 3d演示' },
        ],
      }),
      true,
    )
    assert.equal(
      lastUserTextFromHistory([
        { role: 'user', content: '旧的三维' },
        { role: 'assistant', content: 'THREE.' },
        { role: 'user', content: '改成记账' },
      ]),
      '改成记账',
    )
  })

  it('unlocks from workspace Three / WebGL without opt-in', () => {
    assert.equal(
      resolveAllowHeavyProjects({
        optedIn: false,
        userPrompt: '改一下按钮颜色',
        files: { 'lib/three.min.js': '/* umd */' },
      }),
      true,
    )
    assert.equal(
      filesNeedHeavyProjects({
        'main.js': 'const r = new THREE.WebGLRenderer()',
      }),
      true,
    )
    assert.equal(
      filesNeedHeavyProjects({ 'main.js': 'const title = "记账"' }),
      false,
    )
  })
})

describe('heavyProjects queues webgl core pack', () => {
  it('saveAllowHeavyProjects(true) calls the on-device queue helper', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync(new URL('./heavyProjects.ts', import.meta.url), 'utf8')
    assert.match(src, /queueWebglCoreOnDeviceDownload/)
    assert.match(src, /primeHeavyProjectAssetsIfNeeded/)
  })

  it('app runner and native harness resolve this-turn need', async () => {
    const { readFileSync } = await import('node:fs')
    const app = readFileSync(new URL('../agent/runners/app.ts', import.meta.url), 'utf8')
    const harness = readFileSync(
      new URL('../../../plugins/studio-harness/web/studioHarnessImpl.ts', import.meta.url),
      'utf8',
    )
    const run = readStudioAgentRunSource()
    assert.match(app, /resolveAllowHeavyProjects/)
    assert.match(app, /primeHeavyProjectAssetsIfNeeded/)
    assert.match(harness, /resolveAllowHeavyProjects/)
    assert.match(run, /resolveHostAllowHeavy/)
    assert.match(run, /allowHeavy: resolveHostAllowHeavy\(h, rawDraft\)/)
  })
})
