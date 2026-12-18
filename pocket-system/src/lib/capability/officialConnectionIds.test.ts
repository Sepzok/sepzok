import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  OFFICIAL_CONNECTION_RENAME,
  officialConnectionIdsEqual,
  rewriteOfficialConnectionId,
  rewriteOfficialProvider,
} from './officialConnectionIds.ts'

describe('rewriteOfficialConnectionId', () => {
  it('maps pocket-* / zaoget-* / leftover sepzap-* official ids one-way to sepzod-*', () => {
    assert.equal(rewriteOfficialConnectionId('pocket-speech'), 'sepzok-speech')
    assert.equal(rewriteOfficialConnectionId('zaoget-speech'), 'sepzok-speech')
    assert.equal(rewriteOfficialConnectionId('sepzap-speech'), 'sepzok-speech')
    assert.equal(rewriteOfficialConnectionId('suyzoy-speech'), 'sepzok-speech')
    assert.equal(rewriteOfficialConnectionId('pocket-llm'), 'sepzok-llm')
    assert.equal(rewriteOfficialConnectionId('zaoget-llm'), 'sepzok-llm')
    assert.equal(rewriteOfficialConnectionId('sepzap-llm'), 'sepzok-llm')
    assert.equal(rewriteOfficialConnectionId('sepzok-llm'), 'sepzok-llm')
    assert.equal(rewriteOfficialConnectionId('pocket-slm'), 'sepzok-reply')
    assert.equal(rewriteOfficialConnectionId('sepzap-voxel'), 'sepzok-voxel')
    assert.equal(rewriteOfficialConnectionId('pocket-voxel'), 'sepzok-voxel')
    assert.equal(rewriteOfficialConnectionId('sepzok-voxel'), 'sepzok-voxel')
    assert.equal(rewriteOfficialConnectionId('custom-api-1'), 'custom-api-1')
  })

  it('keeps both generations of mapping keys', () => {
    assert.equal(OFFICIAL_CONNECTION_RENAME['pocket-llm'], 'sepzok-llm')
    assert.equal(OFFICIAL_CONNECTION_RENAME['zaoget-llm'], 'sepzok-llm')
    assert.equal(OFFICIAL_CONNECTION_RENAME['sepzap-llm'], 'sepzok-llm')
  })

  it('treats pocket-*, zaoget-*, and sepzap-* as the same official connection', () => {
    assert.equal(
      officialConnectionIdsEqual('pocket-speech', 'sepzok-speech'),
      true,
    )
    assert.equal(
      officialConnectionIdsEqual('zaoget-speech', 'sepzok-speech'),
      true,
    )
    assert.equal(
      officialConnectionIdsEqual('pocket-llm', 'zaoget-slm'),
      false,
    )
  })

  it('does not alias window.zaoget onto window.sepzok', async () => {
    const { readFileSync } = await import('node:fs')
    const src = [
      '../runtime.ts',
      '../runtime/buildDocument.ts',
      '../runtime/formatErrors.ts',
      '../runtime/injectBridge.ts',
      '../runtime/messages.ts',
      '../runtime/sandboxBridges.ts',
    ].map((path) => readFileSync(new URL(path, import.meta.url), 'utf8')).join('\n')
    assert.doesNotMatch(src, /window\.zaoget\s*=\s*window\.sepzok/)
    assert.doesNotMatch(src, /window\.sepzap\s*=\s*window\.sepzok/)
    assert.doesNotMatch(src, /window\.suyzoy\s*=\s*window\.sepzok/)
    assert.doesNotMatch(src, /window\.sepzod\s*=\s*window\.sepzok/)
    assert.match(src, /window\.sepzok\s*=\s*window\.sepzok\s*\|\|\s*\{\}/)
  })
})
