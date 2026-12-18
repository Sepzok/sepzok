import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

describe('selectSepzokAppForRun contract', () => {
  it('source keeps folder mine scope and does not ensure sepzok:app on select', () => {
    const bind = readFileSync(
      join(root, 'src/client/sepzokScopeBind.ts'),
      'utf8',
    )
    assert.match(bind, /export async function selectSepzokAppForRun/)
    assert.match(
      bind,
      /scope:\s*'sepzok:mine'[\s\S]*?applySv\('sepzok:mine'/,
    )
    // Explicit disk-kit author path still exists.
    assert.match(bind, /export async function bindSepzokApp/)
    assert.match(bind, /sepzok:app:\$\{active\.appId\}/)
  })

  it('SepzokScopeView uses selectSepzokAppForRun; seat segment not row enter-create', () => {
    const view = readFileSync(
      join(root, 'src/client/SepzokScopeView.tsx'),
      'utf8',
    )
    assert.match(view, /selectSepzokAppForRun/)
    assert.match(view, /enterCreateStudio/)
    assert.match(view, /sepzok-scope-seat-mode/)
    assert.match(view, /getCreateStudioGuest/)
    assert.match(view, /subscribeCreateStudioGuest/)
    assert.match(view, /useSyncExternalStore/)
    assert.doesNotMatch(view, /sepzok-scope-enter-create/)
    assert.doesNotMatch(view, /bindSepzokApp\(/)
    // No second local chat|create mode store.
    assert.doesNotMatch(view, /useState\s*<\s*['"](?:chat|create)/)
    assert.doesNotMatch(view, /setSeatMode|seatMode\s*=/)
  })

  it('create-mode row click retargets guest instead of leaveCreateStudio first', () => {
    const view = readFileSync(
      join(root, 'src/client/SepzokScopeView.tsx'),
      'utf8',
    )
    assert.match(
      view,
      /isCreateStudioActiveNow\(\)[\s\S]*?enterCreateStudio\(id\)[\s\S]*?leaveCreateStudio\(\)/,
    )
  })

  it('enterCreateStudio sets main guest without sepzok:app bind', () => {
    const enter = readFileSync(
      join(root, 'src/client/enterCreateStudio.ts'),
      'utf8',
    )
    assert.match(enter, /setMainGuest/)
    assert.match(enter, /getMainGuest/)
    assert.match(enter, /subscribeMainGuest/)
    assert.match(enter, /buildStudioUrl/)
    assert.doesNotMatch(enter, /bindSepzokApp/)
    assert.doesNotMatch(enter, /setDevelopScope|ensureScopeConversation/)
  })

  it('SpaceHomeShell studio path does not switchView to studio page', () => {
    const shell = readFileSync(
      join(root, 'src/client/SpaceHomeShell.tsx'),
      'utf8',
    )
    assert.match(shell, /requestCreateSeatFromMenu/)
    assert.doesNotMatch(shell, /switchView\?\.\(SEPZOK_VIEW\.studio\)/)
    assert.doesNotMatch(shell, /switchView\(SEPZOK_VIEW\.studio\)/)
  })
})
