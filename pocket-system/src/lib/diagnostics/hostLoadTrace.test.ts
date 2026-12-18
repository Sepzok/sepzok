import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  HOST_LOAD_GAP_MS,
  HOST_LOAD_WATCH_LATE_MS,
  HOST_LOAD_WATCH_TICK_MS,
  armHostLoadWatch,
  getHostLoadTrace,
  isHostLoadWatchActive,
  measureHostLoad,
  measureHostLoadAsync,
  noteHostLoad,
  noteWatchedLaneLoad,
  resetHostLoadTraceForTests,
  shouldNoteLoadGap,
  watchTickLateMs,
} from './hostLoadTrace.ts'

const here = dirname(fileURLToPath(import.meta.url))

beforeEach(() => {
  resetHostLoadTraceForTests()
})

afterEach(() => {
  resetHostLoadTraceForTests()
})

describe('hostLoadTrace', () => {
  it('keeps an ordered pipeline with durations', () => {
    noteHostLoad('js_start')
    const value = measureHostLoad('create_root', () => 9, { apps: 3 })
    assert.equal(value, 9)
    const rows = getHostLoadTrace()
    assert.deepEqual(
      rows.map((row) => row.name),
      ['js_start', 'create_root'],
    )
    assert.equal(typeof rows[0]?.t, 'number')
    assert.equal(typeof rows[1]?.dur, 'number')
    assert.equal(rows[1]?.data?.apps, 3)
  })

  it('measureHostLoadAsync records failures', async () => {
    await assert.rejects(
      () =>
        measureHostLoadAsync('list_apps', async () => {
          throw new Error('db')
        }),
    )
    const row = getHostLoadTrace().at(-1)
    assert.equal(row?.name, 'list_apps')
    assert.equal(row?.data?.err, 1)
    assert.ok((row?.dur ?? 0) >= 0)
  })

  it('wires the boot and settings load steps', () => {
    const read = (rel: string) => readFileSync(join(here, rel), 'utf8')
    const appBoot =
      read('../../App.tsx') + read('../../app/useAppHostBootIdle.ts')
    assert.match(read('../../main.tsx'), /noteHostLoad\('js_start'/)
    assert.match(read('../../main.tsx'), /measureHostLoadAsync\('bridge_wait'/)
    assert.match(read('../../main.tsx'), /measureHostLoad\('create_root'/)
    assert.match(appBoot, /measureHostLoadAsync\('list_apps'/)
    assert.match(appBoot, /measureHostLoadAsync\('hydrate_skins'/)
    assert.match(appBoot, /noteHostLoad\('chrome_ready'/)
    assert.match(appBoot, /armHostLoadWatch\(\)/)
    assert.match(appBoot, /measureHostLoadAsync\('restore_reminders'/)
    assert.match(appBoot, /measureHostLoad\('ingest_crash'/)
    assert.match(read('../../views/SettingsView.tsx'), /noteHostLoad\('settings_open'/)
    assert.match(read('../../views/SettingsView.tsx'), /noteHostLoad\('settings_mount'/)
    assert.match(
      read('../../components/OfficialAppsPanel.tsx'),
      /noteHostLoad\('official_templates'/,
    )
    assert.match(read('../../lib/capability/kernel.ts'), /ensureHostPluginFetch/)
    assert.match(read('../../lib/hostUiLane.ts'), /noteHostLoad\('first_paint_release'/)
    assert.match(read('../../lib/capability/kernel.ts'), /measureHostLoadAsync\('plugin_fetch'/)
  })

  it('records unnamed gaps only inside the watch window', () => {
    assert.equal(
      shouldNoteLoadGap({
        prevName: 'chrome_ready',
        prevT: 700,
        nextName: 'list_apps',
        nextT: 700 + HOST_LOAD_GAP_MS,
        watchUntil: 26_000,
      }),
      true,
    )
    assert.equal(
      shouldNoteLoadGap({
        prevName: 'chrome_ready',
        prevT: 700,
        nextName: 'watch_late',
        nextT: 5700,
        watchUntil: 26_000,
      }),
      false,
    )
    assert.equal(
      shouldNoteLoadGap({
        prevName: 'page',
        prevT: 700,
        nextName: 'list_apps',
        nextT: 40_000,
        watchUntil: 26_000,
      }),
      false,
    )
  })

  it('flags a late watch tick', () => {
    assert.equal(watchTickLateMs(HOST_LOAD_WATCH_TICK_MS + 10), null)
    assert.equal(
      watchTickLateMs(HOST_LOAD_WATCH_TICK_MS + HOST_LOAD_WATCH_LATE_MS),
      HOST_LOAD_WATCH_LATE_MS,
    )
  })

  it('notes the first idle slice in the watch window, then only slow repeats', () => {
    armHostLoadWatch(5_000)
    assert.equal(isHostLoadWatchActive(), true)
    noteWatchedLaneLoad('plugin_fetch', 3)
    noteWatchedLaneLoad('plugin_fetch', 4)
    noteWatchedLaneLoad('plugin_fetch', 80)
    const names = getHostLoadTrace().map((row) => row.name)
    assert.deepEqual(
      names.filter((name) => name === 'plugin_fetch'),
      ['plugin_fetch', 'plugin_fetch'],
    )
    assert.equal(getHostLoadTrace().at(-1)?.dur, 80)
  })
})
