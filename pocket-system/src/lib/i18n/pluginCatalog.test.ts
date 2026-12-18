import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { CATALOGS } from './catalog.ts'
import {
  messagesWithPlugins,
  pluginMessage,
  registerPluginMessages,
  resetPluginMessagesForTests,
} from './pluginCatalog.ts'
import { setLocaleForTests, t, tZh } from './runtime.ts'

afterEach(() => {
  resetPluginMessagesForTests()
  setLocaleForTests('zh-CN')
})

const hostKey = Object.keys(CATALOGS['zh-CN'])[0]!

describe('plugin messages', () => {
  it('resolve through t and tZh after the plugin registers them', () => {
    const key = 'pluginCatalogTest.title'
    setLocaleForTests('en')
    assert.equal(t(key), key)
    registerPluginMessages({ 'zh-CN': { [key]: '标题 {name}' }, en: { [key]: 'Title {name}' } })
    assert.equal(t(key, { name: 'A' }), 'Title A')
    assert.equal(tZh(key, { name: 'A' }), '标题 A')
    assert.equal(pluginMessage('en', key), 'Title {name}')
    assert.equal(messagesWithPlugins('zh-CN')[key], '标题 {name}')
  })

  it('register the same bundle twice without change', () => {
    const bundle = { 'zh-CN': { 'pluginCatalogTest.twice': '一' }, en: { 'pluginCatalogTest.twice': 'One' } }
    registerPluginMessages(bundle)
    registerPluginMessages(bundle)
    assert.equal(pluginMessage('zh-CN', 'pluginCatalogTest.twice'), '一')
  })

  it('refuse a key the host catalog already has', () => {
    assert.throws(
      () => registerPluginMessages({ 'zh-CN': { [hostKey]: 'x' } }),
      /already in the host catalog/,
    )
  })

  it('refuse two different texts for one key', () => {
    registerPluginMessages({ 'zh-CN': { 'pluginCatalogTest.clash': '甲' } })
    assert.throws(
      () => registerPluginMessages({ 'zh-CN': { 'pluginCatalogTest.clash': '乙' } }),
      /two different texts/,
    )
  })

  it('leave the host catalog untouched', () => {
    registerPluginMessages({ en: { 'pluginCatalogTest.only': 'Only' } })
    assert.equal('pluginCatalogTest.only' in CATALOGS.en, false)
  })
})
