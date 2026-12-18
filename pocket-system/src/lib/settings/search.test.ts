import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeSettingsQuery, settingsMatches } from './search.ts'
import { searchableSettingsRoutes, settingsRegistryChildren } from '../settingsRegistry.ts'
import { PLUGIN_NAV_GATED_PAGE_IDS } from './pluginNavVisibility.ts'

describe('settings search', () => {
  it('matches mixed width, punctuation and multiple words in either order', () => {
    for (const query of [' API-key ', 'ＫＥＹ　ａｐｉ', 'api_key']) {
      assert.ok(settingsMatches(['API key'], normalizeSettingsQuery(query)))
    }
    assert.ok(!settingsMatches(['API key'], 'api secrets'))
  })

  it('finds sign-up and recovery from the words shown on the form', () => {
    const terms = searchableSettingsRoutes().find((r) => r.id === 'online-account')?.searchTerms
    assert.ok(terms)
    for (const query of [
      '注册账号', '创建账号', '忘记密码', '注册', 'sign up', 'signup',
      'Create account', 'forgot password', 'reset password',
    ]) {
      assert.ok(settingsMatches(terms, normalizeSettingsQuery(query)), query)
    }
  })

  it('recognizes common tasks without duplicating plugin navigation', () => {
    for (const [query, target] of [
      ['夜间模式', 'appearance'], ['桌面背景', 'wallpaper'], ['找回密码', 'online-account'],
      ['default model', 'ai'], ['清理缓存', 'storage'], ['free up space', 'storage'],
    ] as const) {
      const results = searchableSettingsRoutes().filter((row) =>
        settingsMatches(row.searchTerms ?? [], normalizeSettingsQuery(query)))
      assert.ok(results.some((row) => row.id === target), query)
    }
    assert.ok(PLUGIN_NAV_GATED_PAGE_IDS.has('storage'))
    assert.ok(!settingsRegistryChildren('data-privacy').some((r) => r.id === 'storage' && r.titleKey))
  })
})
