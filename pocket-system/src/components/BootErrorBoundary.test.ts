import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))

function read(name: string): string {
  return readFileSync(join(here, name), 'utf8')
}

describe('host retry after render/boot failure', () => {
  it('BootErrorBoundary remounts children instead of asking to force-quit', () => {
    const src = read('BootErrorBoundary.tsx')
    assert.match(src, /getDerivedStateFromError/)
    assert.match(src, /HostRetryScreen/)
    assert.match(src, /resetKey/)
    assert.match(src, /failed: false/)
    assert.doesNotMatch(src, /完全退出/)
    assert.doesNotMatch(src, /应用未就绪/)
  })

  it('pre-React boot failure mounts the same retry chrome', () => {
    const main = readFileSync(join(here, '../main.tsx'), 'utf8')
    const retry = read('HostRetryScreen.tsx')
    assert.match(main, /mountHostRetry/)
    assert.match(main, /bootHost/)
    assert.match(main, /BootErrorBoundary fill/)
    assert.doesNotMatch(main, /完全退出/)
    assert.doesNotMatch(main, /应用未就绪/)
    assert.match(retry, /chrome\.boot\.pageFailed/)
    assert.match(retry, /chrome\.boot\.retry/)
    assert.match(retry, /btn btn-primary/)
    assert.match(retry, /textContent = t\('chrome\.boot\.pageFailed'\)/)
    assert.doesNotMatch(retry, /innerHTML/)
    assert.doesNotMatch(retry, /完全退出/)
  })

  it('nearby pane keeps a local retry boundary so dock/back stay', () => {
    const discover = read('../views/DiscoverView.tsx')
    assert.match(
      discover,
      /<BootErrorBoundary>\s*<NearbyTransferPanel/,
    )
  })

  it('voice chat page keeps a local retry boundary so dock/back stay', () => {
    // The chat renders inside the host chat sheet; a render failure stays in
    // its own boundary so the sheet head and the scene underneath survive.
    const sheet = read('HostChatContextSheet.tsx')
    assert.match(
      sheet,
      /<BootErrorBoundary>\s*\{svChatScope \? \(\s*<VoiceChatPage[\s\S]*?<HostRootVoiceChatPage/,
    )
  })

  it('fill error abandons lastSession and the back gate is installed outside React', () => {
    const boot = read('BootErrorBoundary.tsx')
    const main = readFileSync(join(here, '../main.tsx'), 'utf8')
    const nav = readFileSync(join(here, '../app/useAppNavigation.ts'), 'utf8')
    assert.match(boot, /if \(this\.props\.fill === true\) abandonFailedLastSession\(\)/)
    assert.match(main, /installHostBackGate\(\)/)
    assert.match(main, /abandonFailedLastSession\(\)/)
    assert.match(nav, /registerHostBackInner/)
    assert.match(nav, /unregisterInner\(\)/)
    assert.doesNotMatch(nav, /delete w\.__sepzokHandleBack/)
    assert.match(
      nav,
      /v === 'invite-handoff'[\s\S]{0,180}leaveHostLauncherToHome\(goHomeFromBack\)/,
    )
    assert.doesNotMatch(nav, /via: 'pocketHandleBack'/)
  })
})
