import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))

const repoRoot = join(here, '../../..')

function read(rel: string): string {
  return readFileSync(join(repoRoot, rel), 'utf8')
}

describe('PeerSpaceSurfaceView remote (source contract)', () => {
  it('routes remote kind through generic PeerRemoteSurfaceView', () => {
    const surface = read('plugins/node-mine/web/components/PeerSpaceSurfaceView.tsx')
    assert.match(surface, /PeerRemoteSurfaceView/)
    assert.match(surface, /kind === 'remote'/)
    assert.match(surface, /peerSurfaceDesktopOnly/)
    // No per-module button branches on the host surface.
    assert.doesNotMatch(surface, /flowdoc\.bridge/)
    assert.doesNotMatch(surface, /从头跑/)
    assert.doesNotMatch(surface, /viewMode === ['"]flowdoc/)
    assert.match(surface, /referrerPolicy=\{PEER_FRAME_REFERRER_POLICY\}/)
    assert.match(surface, /peerFrameLoadedHostPage/)
    assert.match(surface, /sandbox=\{PEER_FRAME_SANDBOX\}/)
  })

  it('generic remote UI is descriptor-driven (no flowdoc-only chrome)', () => {
    const remote = read('plugins/node-mine/web/components/PeerRemoteSurfaceView.tsx')
    assert.match(remote, /callModuleCapability/)
    assert.match(remote, /descriptor/)
    assert.match(remote, /peer-remote-cmd-\$\{method\}/)
    assert.match(remote, /commands\.map/)
    assert.match(remote, /askMethod/)
    assert.match(remote, /peer-remote-ask-send/)
    assert.match(remote, /peer-remote-pending-accept/)
    assert.doesNotMatch(remote, /flowdoc\.bridge/)
    assert.doesNotMatch(remote, /从头跑/)
    assert.doesNotMatch(remote, /if \(.*flowdoc/)
    assert.doesNotMatch(remote, /sepzok\.workspace/)
  })
})
