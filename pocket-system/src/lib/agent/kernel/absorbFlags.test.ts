import { readStudioViewSource } from '../../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, describe, it } from 'node:test'
import {
  ABSORB_FLAG_KEYS,
  absorbFlagsAllOff,
  absorbPlusSwitchKeys,
  installAbsorbFlagsForTests,
  isAbsorbFlagOn,
  readAbsorbFlags,
  readAbsorbFlagsForPack,
  setAbsorbFlag,
} from './absorbFlags.ts'
import { OFFICIAL_HARNESS_IDS } from '../harnessPacks/types.ts'
import { toolsForPack, toolsForStudioMode } from '../tools/schemas.ts'

afterEach(() => {
  installAbsorbFlagsForTests(null)
  for (const key of Object.values(ABSORB_FLAG_KEYS)) {
    try {
      localStorage.removeItem(key)
    } catch {
      /* ignore */
    }
  }
})

describe('absorbFlags', () => {
  it('defaults every flag off', () => {
    assert.deepEqual(readAbsorbFlags(), absorbFlagsAllOff())
    assert.equal(isAbsorbFlagOn('parallel'), false)
    assert.equal(isAbsorbFlagOn('jobs'), false)
    assert.equal(isAbsorbFlagOn('barge'), false)
    assert.equal(isAbsorbFlagOn('explore'), false)
    assert.equal(ABSORB_FLAG_KEYS.parallel, 'sepzok.dev.toolParallel')
    assert.equal(ABSORB_FLAG_KEYS.jobs, 'sepzok.dev.bgJobs')
    assert.equal(ABSORB_FLAG_KEYS.barge, 'sepzok.dev.busyBarge')
    assert.equal(ABSORB_FLAG_KEYS.explore, 'sepzok.dev.exploreReadonly')
  })

  it('testhook opens a single flag without touching storage', () => {
    installAbsorbFlagsForTests({
      parallel: true,
      jobs: false,
      barge: false,
      explore: false,
    })
    assert.equal(isAbsorbFlagOn('parallel'), true)
    assert.equal(isAbsorbFlagOn('jobs'), false)
    installAbsorbFlagsForTests(null)
    assert.deepEqual(readAbsorbFlags(), absorbFlagsAllOff())
  })

  it('explore stays off the frozen tool list unless testhook opens it', () => {
    assert.ok(
      !toolsForStudioMode('app').some((tool) => tool.function.name === 'explore_readonly'),
    )
    assert.ok(
      !toolsForPack({
        tools: ['write_file', 'explore_readonly', 'finish'],
        workspace: 'light-app',
      }).some((tool) => tool.function.name === 'explore_readonly'),
    )
    installAbsorbFlagsForTests({
      parallel: false,
      jobs: false,
      barge: false,
      explore: true,
    })
    assert.ok(
      toolsForStudioMode('app').some((tool) => tool.function.name === 'explore_readonly'),
    )
    assert.ok(
      toolsForPack({
        tools: ['write_file', 'explore_readonly', 'finish'],
        workspace: 'light-app',
      }).some((tool) => tool.function.name === 'explore_readonly'),
    )
  })

  it('developer panel owns the four keys; plus menu does not', () => {
    const view = readStudioViewSource()
    const panel = readFileSync(
      new URL('../../../components/DeveloperSettingsPanel.tsx', import.meta.url),
      'utf8',
    )
    assert.doesNotMatch(view, /absorbPlusSwitchKeys\(/)
    assert.doesNotMatch(view, /setAbsorbFlag/)
    assert.match(panel, /setAbsorbFlag/)
    assert.match(panel, /settings\.absorb\.\$\{id\}\.toggle/)
    assert.match(panel, /ABSORB_DEV_KEYS/)
    assert.match(panel, /'parallel'/)
    assert.deepEqual(absorbPlusSwitchKeys(OFFICIAL_HARNESS_IDS.app), [
      'parallel',
      'jobs',
      'barge',
      'explore',
    ])
    assert.deepEqual(absorbPlusSwitchKeys(OFFICIAL_HARNESS_IDS.standalone), [])
    assert.deepEqual(absorbPlusSwitchKeys(OFFICIAL_HARNESS_IDS.suite), [])
  })

  it('honors absorb prefs only on official.app', () => {
    installAbsorbFlagsForTests({
      parallel: true,
      jobs: true,
      barge: true,
      explore: true,
    })
    assert.deepEqual(
      readAbsorbFlagsForPack(OFFICIAL_HARNESS_IDS.app),
      {
        parallel: true,
        jobs: true,
        barge: true,
        explore: true,
      },
    )
    assert.deepEqual(
      readAbsorbFlagsForPack('fixture.absorb'),
      absorbFlagsAllOff(),
    )
    assert.deepEqual(readAbsorbFlagsForPack(undefined), absorbFlagsAllOff())
    assert.deepEqual(
      readAbsorbFlagsForPack('community.sample'),
      absorbFlagsAllOff(),
    )
    assert.deepEqual(
      readAbsorbFlagsForPack(OFFICIAL_HARNESS_IDS.standalone),
      absorbFlagsAllOff(),
    )
    assert.deepEqual(
      readAbsorbFlagsForPack(OFFICIAL_HARNESS_IDS.suite),
      absorbFlagsAllOff(),
    )
  })

  it('setAbsorbFlag writes 1 and clear restores off', () => {
    try {
      localStorage.setItem('probe', '1')
      localStorage.removeItem('probe')
    } catch {
      return
    }
    setAbsorbFlag('jobs', true)
    assert.equal(localStorage.getItem(ABSORB_FLAG_KEYS.jobs), '1')
    assert.equal(isAbsorbFlagOn('jobs'), true)
    setAbsorbFlag('jobs', false)
    assert.equal(localStorage.getItem(ABSORB_FLAG_KEYS.jobs), null)
    assert.equal(isAbsorbFlagOn('jobs'), false)
  })
})
