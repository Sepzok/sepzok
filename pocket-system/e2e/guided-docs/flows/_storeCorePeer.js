// @ts-check
/**
 * Real Open App peer for web e2e: native SepzokStoreHeadless (StoreCore),
 * same owner stack as DSH desktop / Vite install-base — never macos-shell.
 */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const REPO_ROOT = path.join(__dirname, '../../..')
const BRIDGE = path.join(
  REPO_ROOT,
  'scripts/lib/emu-oap-discover-bridge.mjs',
)

/**
 * @param {{ ownerToken?: string, preferLan?: boolean }} [opts]
 * @returns {Promise<{
 *   origin: string,
 *   ownerToken: string,
 *   control: string,
 *   anonymousId: string,
 *   shortCode: string,
 *   dataDir: string,
 *   dispose: () => void,
 *   macControl: (pathname: string, body?: object) => Promise<object>,
 * }>}
 */
async function startStoreCorePeer(opts = {}) {
  const { startMacosStoreHeadless, macControl } = await import(
    pathToFileURL(BRIDGE).href
  )
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sepzok-e2e-peer-'))
  const ownerToken =
    String(opts.ownerToken || '').trim() ||
    `e2e_peer_${Date.now().toString(36)}`
  const peer = await startMacosStoreHeadless({
    ownerToken,
    dataDir,
    preferLan: opts.preferLan !== false,
  })
  return {
    origin: String(peer.origin || '').replace(/\/+$/, ''),
    ownerToken: peer.ownerToken,
    control: peer.control,
    anonymousId: peer.anonymousId || '',
    shortCode: peer.shortCode || '',
    dataDir,
    dispose: () => {
      try {
        peer.dispose()
      } catch {
        /* */
      }
      try {
        fs.rmSync(dataDir, { recursive: true, force: true })
      } catch {
        /* */
      }
    },
    macControl: (pathname, body) => macControl(peer.control, pathname, body),
  }
}

module.exports = { startStoreCorePeer, REPO_ROOT }
