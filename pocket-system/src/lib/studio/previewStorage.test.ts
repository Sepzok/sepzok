import {
  readAppSource,
  readRunnerFrameSource,
} from '../../../scripts/lib/read-app-source.mjs'
import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  PREVIEW_STORAGE_SUFFIX,
  isPreviewStorageAppId,
  previewStorageAppId,
} from './previewStorage.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('previewStorageAppId', () => {
  it('adds a stable suffix and is idempotent', () => {
    assert.equal(previewStorageAppId('app-1'), `app-1${PREVIEW_STORAGE_SUFFIX}`)
    assert.equal(
      previewStorageAppId(`app-1${PREVIEW_STORAGE_SUFFIX}`),
      `app-1${PREVIEW_STORAGE_SUFFIX}`,
    )
    assert.equal(previewStorageAppId(''), '')
    assert.equal(isPreviewStorageAppId('app-1'), false)
    assert.equal(isPreviewStorageAppId(`app-1${PREVIEW_STORAGE_SUFFIX}`), true)
    assert.equal(isPreviewStorageAppId(PREVIEW_STORAGE_SUFFIX), false)
  })

  it('does not collide with official id lookup keys', () => {
    const official = readFileSync(join(here, '../officialAppIds.ts'), 'utf8')
    assert.doesNotMatch(official, /::preview/)
    assert.doesNotMatch(previewStorageAppId('sepzok-ledger'), /^sepzok-ledger$/)
  })
})

describe('destroyPreviewStorage wiring', () => {
  it('clears only the preview id and never the real app id', () => {
    const src = readFileSync(join(here, 'previewStorage.ts'), 'utf8')
    assert.match(src, /clearAppStorage\(previewId\)/)
    assert.match(src, /cancelAllRemindersForApp\(previewId\)/)
    assert.match(src, /cancelAllAlertsForApp\(previewId\)/)
    assert.match(src, /releaseLightAppKeepAlive\(previewId\)/)
    assert.doesNotMatch(src, /clearAppStorage\(appId\)/)
    assert.doesNotMatch(src, /cancelAllRemindersForApp\(appId\)/)
    assert.doesNotMatch(src, /cancelAllAlertsForApp\(appId\)/)
  })

  it('leave and Studio app switch call destroy, not PreviewFrame unmount', () => {
    const leave = readFileSync(join(here, 'leave.ts'), 'utf8')
    const view = readStudioViewSource()
    const frame = readFileSync(join(here, '../../components/PreviewFrame.tsx'), 'utf8')
    const runner = readRunnerFrameSource()
    const app = readAppSource()
    assert.match(leave, /destroyPreviewStorage\(opts\.appId\)/)
    assert.match(view, /destroyPreviewStorage\(prevId\)/)
    assert.doesNotMatch(frame, /destroyPreviewStorage/)
    assert.match(runner, /storageAppId/)
    assert.match(runner, /persistAppId/)
    assert.match(runner, /handlePreviewListPreviewBridgeRequest/)
    assert.match(frame, /previewStorageAppId\(appId\)/)
    assert.match(frame, /lightAppBridgeSource/)
    assert.match(view, /lightAppBridgeSource=\{/)
    // ac45825d3 removed the trial-to-real reminder, so enteringRealRun no longer exists.
    assert.doesNotMatch(app, /enteringRealRun/)
    assert.doesNotMatch(app, /leavingPreviewToUse/)
  })
})
