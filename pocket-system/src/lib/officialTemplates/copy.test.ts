import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import { getOfficialTemplate } from './catalog.ts'
import './demoPresets.ts'
import {
  rememberOfficialCatalogVersion,
  resetOfficialCatalogVersionsForTest,
} from './knownCatalog.ts'
import {
  applyOfficialTemplatePayload,
  findStaleOfficialCopy,
  listStaleOfficialCopies,
  officialCopyCatalogVersionKey,
  officialCopyDisplayName,
  officialCopyNeedsUpdate,
  officialCopyTargetVersion,
  officialCopyTemplateId,
  staleOfficialCopyFingerprint,
  syncOfficialCopyFromTemplate,
} from './copy.ts'

function copyApp(version: string): PocketApp {
  return {
    id: 'app-keep',
    name: '我的钢琴',
    description: 'user desc',
    files: { 'index.html': 'old' },
    entry: 'index.html',
    messages: [{ id: 'm1', role: 'user', content: 'hi', createdAt: 1 }],
    createdAt: 10,
    updatedAt: 20,
    category: '娱乐',
    origin: {
      type: 'official-copy',
      templateId: 'demo-remind',
      templateVersion: version,
      copiedAt: 10,
    },
  }
}

describe('official library copy name', () => {
  it('keeps the official name with no 的副本 suffix', () => {
    assert.equal(officialCopyDisplayName('包子钢琴'), '包子钢琴')
    assert.equal(officialCopyDisplayName('电脑会话', ''), '电脑会话')
  })

  it('still allows an explicit suffix', () => {
    assert.equal(officialCopyDisplayName('阅读书房', '的副本'), '阅读书房的副本')
  })
})

describe('official copy follow-update', () => {
  beforeEach(() => {
    resetOfficialCatalogVersionsForTest()
  })

  it('detects version drift and versionless legacy presets', () => {
    const meta = getOfficialTemplate('demo-remind')
    assert.ok(meta)
    assert.equal(officialCopyTemplateId(copyApp(meta.version)), 'demo-remind')
    assert.equal(officialCopyNeedsUpdate(copyApp(meta.version)), false)
    assert.equal(officialCopyNeedsUpdate(copyApp('0.0.1')), true)
    assert.equal(
      officialCopyNeedsUpdate({
        ...copyApp('x'),
        origin: { type: 'legacy-preset', templateId: 'demo-remind' },
      }),
      true,
    )
    assert.equal(
      officialCopyNeedsUpdate({
        ...copyApp(meta.version),
        origin: undefined,
      }),
      false,
    )
    assert.equal(
      officialCopyNeedsUpdate({ ...copyApp('0.0.1'), archivedAt: 99 }),
      false,
    )
  })

  it('does not badge a cloud copy against the bundled stub; follow clears a remembered live version', () => {
    const weixin = getOfficialTemplate('weixin-chat')
    assert.ok(weixin)
    assert.equal(weixin.source, 'cloud')
    const copy: PocketApp = {
      ...copyApp('1.2.0'),
      origin: {
        type: 'official-copy',
        templateId: 'weixin-chat',
        templateVersion: '1.2.0',
        copiedAt: 10,
      },
    }
    assert.equal(officialCopyTargetVersion(copy), '')
    assert.equal(officialCopyNeedsUpdate(copy), false)
    rememberOfficialCatalogVersion('weixin-chat', '1.4.0')
    assert.equal(officialCopyNeedsUpdate(copy), true)
    rememberOfficialCatalogVersion('weixin-chat', '1.2.0')
    assert.equal(officialCopyNeedsUpdate(copy), false)
  })

  it('replaces files but keeps identity, name, chat, and copiedAt', () => {
    const meta = getOfficialTemplate('demo-remind')
    assert.ok(meta)
    const app = copyApp('0.0.1')
    const next = applyOfficialTemplatePayload(
      app,
      {
        meta,
        name: '提醒演示',
        description: 'official',
        files: { 'index.html': 'new' },
        entry: 'main.html',
        packageVersion: meta.version,
      },
      99,
    )
    assert.equal(next.id, app.id)
    assert.equal(next.name, '我的钢琴')
    assert.equal(next.description, 'user desc')
    assert.equal(next.category, '娱乐')
    assert.deepEqual(next.messages, app.messages)
    assert.equal(next.createdAt, 10)
    assert.equal(next.updatedAt, 99)
    assert.equal(next.entry, 'main.html')
    assert.equal(next.files['index.html'], 'new')
    assert.equal(next.origin?.type, 'official-copy')
    if (next.origin?.type === 'official-copy') {
      assert.equal(next.origin.templateId, 'demo-remind')
      assert.equal(next.origin.templateVersion, meta.version)
      assert.equal(next.origin.copiedAt, 10)
    }
  })

  it('fingerprints stale catalog versions without depending on list order', () => {
    const meta = getOfficialTemplate('demo-remind')
    assert.ok(meta)
    const staleA = copyApp('0.0.1')
    const staleB = {
      ...copyApp('0.0.1'),
      id: 'app-other',
      origin: {
        type: 'official-copy' as const,
        templateId: 'demo-remind',
        templateVersion: '0.0.2',
        copiedAt: 11,
      },
    }
    const current = copyApp(meta.version)
    assert.deepEqual(
      listStaleOfficialCopies([current, staleA]).map((a) => a.id),
      ['app-keep'],
    )
    assert.equal(
      officialCopyCatalogVersionKey(staleA),
      `demo-remind@${meta.version}`,
    )
    assert.equal(
      staleOfficialCopyFingerprint([staleB, current, staleA]),
      `demo-remind@${meta.version}`,
    )
    assert.equal(staleOfficialCopyFingerprint([current]), '')
  })

  it('picks the oldest stale copy for a catalog id', () => {
    const older = {
      ...copyApp('0.0.1'),
      id: 'app-old',
      origin: {
        type: 'official-copy' as const,
        templateId: 'demo-remind',
        templateVersion: '0.0.1',
        copiedAt: 5,
      },
    }
    const newer = {
      ...copyApp('0.0.1'),
      id: 'app-new',
      origin: {
        type: 'official-copy' as const,
        templateId: 'demo-remind',
        templateVersion: '0.0.1',
        copiedAt: 8,
      },
    }
    const found = findStaleOfficialCopy([newer, older], 'demo-remind')
    assert.equal(found?.id, 'app-old')
    const current = getOfficialTemplate('demo-remind')
    assert.ok(current)
    assert.equal(
      findStaleOfficialCopy([copyApp(current.version)], 'demo-remind'),
      null,
    )
    assert.equal(
      findStaleOfficialCopy(
        [{ ...older, archivedAt: 99 }],
        'demo-remind',
      ),
      null,
    )
  })

  it('reloads the stored app before overwriting files', async () => {
    const stale = copyApp('0.0.1')
    const stored = {
      ...stale,
      name: '库里的新名字',
      messages: [{ id: 'm2', role: 'user' as const, content: 'new', createdAt: 2 }],
    }
    let put: PocketApp | null = null
    const next = await syncOfficialCopyFromTemplate(stale, {
      get: async () => stored,
      snapshotStorage: async () => ({ keep: '1' }),
      put: async (app) => {
        put = app
      },
    })
    assert.equal(next.name, '库里的新名字')
    assert.equal(next.messages[0]?.content, 'new')
    assert.notEqual(next.files['index.html'], 'old')
    assert.equal(put?.name, '库里的新名字')
    assert.equal(next.restorePoint?.files['index.html'], 'old')
    assert.deepEqual(next.restorePoint?.appStorage, { keep: '1' })
    if (stale.origin?.type === 'official-copy') {
      assert.equal(
        next.restorePoint?.origin?.type === 'official-copy' &&
          next.restorePoint.origin.templateVersion,
        stale.origin.templateVersion,
      )
    }
  })

  it('refuses to write when the stored app is gone or archived', async () => {
    await assert.rejects(
      () =>
        syncOfficialCopyFromTemplate(copyApp('0.0.1'), {
          get: async () => undefined,
          snapshotStorage: async () => ({}),
          put: async () => {
            throw new Error('should not put')
          },
        }),
      /official_copy_missing/,
    )
    await assert.rejects(
      () =>
        syncOfficialCopyFromTemplate(copyApp('0.0.1'), {
          get: async () => ({ ...copyApp('0.0.1'), archivedAt: 99 }),
          snapshotStorage: async () => ({}),
          put: async () => {
            throw new Error('should not put')
          },
        }),
      /official_copy_archived/,
    )
  })
})
