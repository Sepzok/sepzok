import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import { officialCopyNeedsUpdate } from './copy.ts'
import {
  canCheckOfficialCopyUpdate,
  checkOfficialCopyUpdate,
  officialCopyInstalledVersion,
  officialCopyNeedsRemoteUpdate,
} from './checkCopyUpdate.ts'
import { resetOfficialCatalogVersionsForTest } from './knownCatalog.ts'
import type { OfficialTemplateMeta } from './types.ts'

function app(partial: Partial<PocketApp> & Pick<PocketApp, 'origin'>): PocketApp {
  return {
    id: 'app-1',
    name: '口信',
    files: {},
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...partial,
    description: partial.description ?? '',
  }
}

const weixinMeta = {
  id: 'weixin-chat',
  name: '口信',
  description: '',
  kind: 'app',
  version: '1.3.0',
  source: 'cloud',
  tier: 'standard',
  domain: 'life',
  status: 'ready',
} as OfficialTemplateMeta

describe('checkOfficialCopyUpdate', () => {
  beforeEach(() => {
    resetOfficialCatalogVersionsForTest()
  })

  it('only official copies can check', () => {
    assert.equal(
      canCheckOfficialCopyUpdate(
        app({
          origin: { type: 'official-copy', templateId: 'weixin-chat', templateVersion: '1.2.0', copiedAt: 1 },
        }),
      ),
      true,
    )
    assert.equal(canCheckOfficialCopyUpdate(app({ origin: undefined })), false)
    assert.equal(
      canCheckOfficialCopyUpdate(
        app({
          archivedAt: 2,
          origin: { type: 'official-copy', templateId: 'weixin-chat', templateVersion: '1.2.0', copiedAt: 1 },
        }),
      ),
      false,
    )
  })

  it('compares installed version to a remote catalog version', () => {
    const copy = app({
      origin: {
        type: 'official-copy',
        templateId: 'weixin-chat',
        templateVersion: '1.2.0',
        copiedAt: 1,
      },
    })
    assert.equal(officialCopyInstalledVersion(copy), '1.2.0')
    assert.equal(officialCopyNeedsRemoteUpdate(copy, '1.3.0'), true)
    assert.equal(officialCopyNeedsRemoteUpdate(copy, '1.2.0'), false)
  })

  it('treats legacy presets as needing an update', () => {
    const legacy = app({ origin: { type: 'legacy-preset', templateId: 'weixin-chat' } })
    assert.equal(officialCopyNeedsRemoteUpdate(legacy, '1.3.0'), true)
  })

  it('does not ask to sign in for a cloud-source copy', async () => {
    const copy = app({
      origin: {
        type: 'official-copy',
        templateId: 'weixin-chat',
        templateVersion: '1.2.0',
        copiedAt: 1,
      },
    })
    const result = await checkOfficialCopyUpdate(copy, {
      getOfficialTemplate: (id) => (id === 'weixin-chat' ? weixinMeta : undefined),
    })
    assert.equal(result.status, 'available')
    assert.equal(result.remoteVersion, '1.3.0')
  })

  it('reports available when the bundled catalog version is newer', async () => {
    const copy = app({
      origin: {
        type: 'official-copy',
        templateId: 'weixin-chat',
        templateVersion: '1.2.0',
        copiedAt: 1,
      },
    })
    const result = await checkOfficialCopyUpdate(copy, {
      getOfficialTemplate: (id) => (id === 'weixin-chat' ? weixinMeta : undefined),
    })
    assert.deepEqual(result, { status: 'available', remoteVersion: '1.3.0' })
    assert.equal(officialCopyNeedsUpdate(copy), true)
  })

  it('reports current when the bundled catalog matches', async () => {
    const copy = app({
      origin: {
        type: 'official-copy',
        templateId: 'weixin-chat',
        templateVersion: '1.3.0',
        copiedAt: 1,
      },
    })
    const result = await checkOfficialCopyUpdate(copy, {
      getOfficialTemplate: (id) => (id === 'weixin-chat' ? weixinMeta : undefined),
    })
    assert.equal(result.status, 'current')
    assert.equal(result.remoteVersion, '1.3.0')
  })
})
