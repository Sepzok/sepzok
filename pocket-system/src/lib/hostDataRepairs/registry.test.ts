import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { getApp, putApp, resetRestorePointPeelForTests } from '../db.ts'
import {
  bootMemoryTreeForTests,
  installDurableTestVfs,
  resetDurableRuntime,
} from '../durableStore/runtime.ts'
import { HOST_BOOT_LEVEL3_TASKS } from '../hostDockFirst.ts'
import {
  HOST_DATA_REPAIRS_APPLIED_KEY,
  isRepairApplied,
  listPendingRepairs,
  markRepairApplied,
} from './registry.ts'
import {
  LIGHT_APP_HOST_GLOBAL_REPAIR_ID,
  lightAppHostGlobalRepair,
} from './lightAppHostGlobalRepair.ts'
import {
  ensureHostDataRepairQueue,
  getHostDataRepairUiState,
  resetHostDataRepairControllerForTests,
  setHostDataRepairOnRepaired,
  subscribeHostDataRepairUi,
} from './controller.ts'

const memory = new Map<string, string>()
const original = globalThis.localStorage

beforeEach(() => {
  memory.clear()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return memory.has(key) ? memory.get(key)! : null
      },
      setItem(key: string, value: string) {
        memory.set(key, String(value))
      },
      removeItem(key: string) {
        memory.delete(key)
      },
    },
  })
})

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: original,
  })
  resetHostDataRepairControllerForTests()
  resetRestorePointPeelForTests()
  installDurableTestVfs(null)
  resetDurableRuntime()
})

describe('host data repair registry', () => {
  it('pending list skips applied ids', () => {
    assert.equal(
      listPendingRepairs().some((r) => r.id === LIGHT_APP_HOST_GLOBAL_REPAIR_ID),
      true,
    )
    markRepairApplied(LIGHT_APP_HOST_GLOBAL_REPAIR_ID)
    assert.equal(isRepairApplied(LIGHT_APP_HOST_GLOBAL_REPAIR_ID), true)
    assert.equal(
      listPendingRepairs().some((r) => r.id === LIGHT_APP_HOST_GLOBAL_REPAIR_ID),
      false,
    )
    assert.match(
      memory.get(HOST_DATA_REPAIRS_APPLIED_KEY) ?? '',
      /light-app-host-global-sepzok/,
    )
  })

  it('rewrites apps that still call old host globals and reports progress', async () => {
    await bootMemoryTreeForTests()
    await putApp({
      id: 'app-old',
      name: '旧桥应用',
      description: '',
      files: {
        'main.js': "window.zaoget.capability.invoke('zaoget-llm','x')",
      },
      entry: 'main.js',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    })
    await putApp({
      id: 'app-ok',
      name: '已新',
      description: '',
      files: { 'main.js': 'window.sepzok.ai.chat({})' },
      entry: 'main.js',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    })

    const targets = await lightAppHostGlobalRepair.collectTargets()
    assert.deepEqual(
      targets.map((t) => t.id),
      ['app-old'],
    )

    const progress: { current: number; total: number; appName: string }[] = []
    await lightAppHostGlobalRepair.apply(targets, (p) => progress.push(p))
    assert.equal(progress.length, 1)
    assert.equal(progress[0]?.current, 1)
    assert.equal(progress[0]?.total, 1)
    assert.equal(progress[0]?.appName, '旧桥应用')

    const rewritten = await getApp('app-old')
    assert.match(rewritten!.files['main.js']!, /window\.sepzok\.capability/)
    assert.doesNotMatch(rewritten!.files['main.js']!, /window\.zaoget/)
    assert.match(rewritten!.files['main.js']!, /'zaoget-llm'/)

    const again = await lightAppHostGlobalRepair.collectTargets()
    assert.deepEqual(again, [])
  })

  it('does not mark applied when apply throws', async () => {
    await bootMemoryTreeForTests()
    await putApp({
      id: 'app-fail',
      name: '失败样例',
      description: '',
      files: { 'main.js': 'window.pocket.x()' },
      entry: 'main.js',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    })
    const targets = await lightAppHostGlobalRepair.collectTargets()
    assert.equal(targets.length, 1)
    await assert.rejects(async () => {
      await lightAppHostGlobalRepair.apply(targets, () => {
        throw new Error('write failed')
      })
    }, /write failed/)
    assert.equal(isRepairApplied(LIGHT_APP_HOST_GLOBAL_REPAIR_ID), false)
  })

  it('zero-change collect is empty so callers can mark silently', async () => {
    await bootMemoryTreeForTests()
    await putApp({
      id: 'app-clean',
      name: '干净',
      description: '',
      files: { 'main.js': 'window.sepzok.x()' },
      entry: 'main.js',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    })
    assert.deepEqual(await lightAppHostGlobalRepair.collectTargets(), [])
  })

  it('does not add a level-3 boot task; App mounts the gate', () => {
    assert.doesNotMatch(HOST_BOOT_LEVEL3_TASKS.join(','), /host_data_repair|repair_host/)
    const app = readAppSource()
    const gateAt = app.indexOf('<HostDataRepairGate')
    assert.ok(gateAt > 0, 'App must mount HostDataRepairGate')
    assert.doesNotMatch(app.slice(Math.max(0, gateAt - 240), gateAt), /whenBootIdle/)
    const zh = readFileSync(
      new URL('../i18n/locales/zh-CN/chrome.ts', import.meta.url),
      'utf8',
    )
    const repairBlock = zh.slice(zh.indexOf('chrome.hostDataRepair.title'))
    assert.match(repairBlock, /更新数据/)
    assert.match(repairBlock, /正在整理已有应用/)
    assert.doesNotMatch(repairBlock, /桥|改名|zaoget|sepzap|pocket/)
  })

  it('shared queue shows UI for work and marks applied once', async () => {
    await bootMemoryTreeForTests()
    await putApp({
      id: 'app-queue',
      name: '队列样例',
      description: '',
      files: { 'main.js': 'window.zaoget.x()' },
      entry: 'main.js',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    })
    const ticks: Array<ReturnType<typeof getHostDataRepairUiState>> = []
    const stop = subscribeHostDataRepairUi(() => {
      ticks.push(getHostDataRepairUiState())
    })
    let repaired = 0
    setHostDataRepairOnRepaired(() => {
      repaired += 1
    })
    await ensureHostDataRepairQueue()
    stop()
    assert.equal(isRepairApplied(LIGHT_APP_HOST_GLOBAL_REPAIR_ID), true)
    assert.equal(repaired, 1)
    assert.equal(getHostDataRepairUiState(), null)
    assert.ok(ticks.some((row) => row && row.progress.total === 1 && !row.error))
    const opened = await getApp('app-queue')
    assert.match(opened!.files['main.js']!, /window\.sepzok\.x/)
    await ensureHostDataRepairQueue()
    assert.equal(repaired, 1)
  })
})
