import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { before, describe, it } from 'node:test'
import { AIGC_TEST_PROVIDER_CODE, setAigcProviderCodeForTests } from '../aigcLabel.ts'

before(() => setAigcProviderCodeForTests(AIGC_TEST_PROVIDER_CODE))
import { fileURLToPath } from 'node:url'
import {
  LINKED_PACK_EXPORT_SOURCES,
  SEPZOK_APP_ANNEX_PRODUCT_KEYS,
} from './sepzokAppAnnex.ts'
import { pocketAppToOpenAppPack } from './toOpenApp.ts'
import type { PocketApp } from '../../types.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..')

describe('sepzokAppAnnex contract', () => {
  it('lists iconCatalog and linked export sources', () => {
    assert.ok(SEPZOK_APP_ANNEX_PRODUCT_KEYS.includes('iconCatalog'))
    assert.equal(LINKED_PACK_EXPORT_SOURCES.length, 3)
  })

  it('toOpenApp writes every product key when the app has values', () => {
    const app: PocketApp = {
      id: 'a1',
      name: '验收',
      description: '说明',
      files: { 'index.html': '<!doctype html><title>a</title>' },
      entry: 'index.html',
      messages: [{ id: 'm1', role: 'user', content: 'hi', createdAt: 1 }],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
      presetId: 'preset.demo',
      ports: [{ id: 'out', direction: 'output', payloadType: 'text' }],
      recordContractVersion: 1, recordDeclaration: 'explicit',
      requestedCapabilities: [{ capabilities: ['text.complete'], connectionId: 'sepzok-llm' }],
      acceptKeyboard: true,
      homeWidget: { entry: 'widget.html', size: 's' },
      preferredOrientation: 'landscape',
      themeColor: '#abcdef',
      colorScheme: 'dark',
      icon: { kind: 'catalog', id: 'note', color: '#111', background: '#eee' },
      category: '工具',
      createPrompt: '做一个记花销',
      appSpec: { purpose: '记花销', name: '记一笔' },
    }
    // widget file so normalize paths are irrelevant for annex shape
    app.files['widget.html'] = '<!doctype html><title>w</title>'
    const pack = pocketAppToOpenAppPack(app)
    const bag = pack.annex['sepzok.app']
    for (const key of SEPZOK_APP_ANNEX_PRODUCT_KEYS) {
      assert.notEqual(bag[key], undefined, `missing annex key ${key}`)
    }
    assert.equal((bag.iconCatalog as { id?: string }).id, 'note')
  })

  it('linked export sources mention iconCatalog and sepzok.app', () => {
    for (const rel of LINKED_PACK_EXPORT_SOURCES) {
      const src = readFileSync(join(root, rel), 'utf8')
      assert.match(src, /iconCatalog/, rel)
      assert.match(src, /sepzok\.app/, rel)
    }
  })
})
