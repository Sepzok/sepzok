import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  notifyStudioDevPrefs,
  subscribeStudioDevPrefs,
} from './devPrefs.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('studio dev prefs', () => {
  it('notifies subscribers', () => {
    let n = 0
    const unsub = subscribeStudioDevPrefs(() => {
      n += 1
    })
    notifyStudioDevPrefs()
    assert.equal(n, 1)
    unsub()
    notifyStudioDevPrefs()
    assert.equal(n, 1)
  })

  it('developer panel and saves wire create experiments', () => {
    const panel = readFileSync(
      join(here, '../../components/DeveloperSettingsPanel.tsx'),
      'utf8',
    )
    const thinking = readFileSync(join(here, '../agent/effortTier.ts'), 'utf8')
    const live = readFileSync(join(here, '../agent/liveOutput.ts'), 'utf8')
    const heavy = readFileSync(join(here, './heavyProjects.ts'), 'utf8')
    const absorb = readFileSync(
      join(here, '../agent/kernel/absorbFlags.ts'),
      'utf8',
    )
    const view = readStudioViewSource()
    const docs = readFileSync(join(here, '../../../docs/studio-harness.md'), 'utf8')
    const helpZh = readFileSync(
      join(here, '../i18n/locales/zh-CN/help.ts'),
      'utf8',
    )
    assert.match(panel, /settings\.devCreate\.title/)
    assert.match(panel, /ABSORB_DEV_KEYS/)
    assert.match(panel, /saveThinkingEnabled/)
    assert.match(panel, /saveLiveOutput/)
    assert.match(panel, /saveAllowHeavyProjects/)
    assert.match(panel, /studio\.heavy\.confirmTitle/)
    assert.match(thinking, /notifyStudioDevPrefs/)
    assert.match(live, /notifyStudioDevPrefs/)
    assert.match(heavy, /notifyStudioDevPrefs/)
    assert.match(absorb, /notifyStudioDevPrefs/)
    assert.match(view, /subscribeStudioDevPrefs/)
    assert.doesNotMatch(view, /onThinkingChange/)
    assert.match(docs, /创作实验开关/)
    assert.match(docs, /sepzok\.dev\.toolParallel/)
    assert.match(helpZh, /创作实验/)
  })
})
