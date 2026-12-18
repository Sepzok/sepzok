import { readStudioViewSource } from '../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  applyPreferredOrientation,
  clearPreferredOrientation,
  commitHostOrientation,
  effectiveRunOrientation,
  effectiveStudioHostOrientation,
  hasNativeOrientationBridge,
  normalizePreferredOrientation,
  resolveRunOrientationCleanup,
  resolveRunOrientationCommand,
  resolveStudioOrientationCommand,
  restoreShellPortrait,
} from './preferredOrientation.ts'

describe('normalizePreferredOrientation', () => {
  it('accepts any | landscape | portrait', () => {
    assert.equal(normalizePreferredOrientation('any'), 'any')
    assert.equal(normalizePreferredOrientation('landscape'), 'landscape')
    assert.equal(normalizePreferredOrientation('portrait'), 'portrait')
  })

  it('rejects unknown values', () => {
    assert.equal(normalizePreferredOrientation('sensor'), undefined)
    assert.equal(normalizePreferredOrientation(''), undefined)
    assert.equal(normalizePreferredOrientation(null), undefined)
  })
})

describe('effectiveRunOrientation', () => {
  it('locks landscape only in standalone', () => {
    assert.equal(
      effectiveRunOrientation('landscape', 'standalone'),
      'landscape',
    )
    assert.equal(
      effectiveRunOrientation('landscape', 'workbench'),
      'portrait',
    )
  })

  it('passes through portrait and any', () => {
    assert.equal(effectiveRunOrientation('portrait', 'workbench'), 'portrait')
    assert.equal(effectiveRunOrientation('portrait', 'standalone'), 'portrait')
    assert.equal(effectiveRunOrientation('any', 'standalone'), 'any')
    assert.equal(effectiveRunOrientation(undefined, 'workbench'), 'any')
  })
})

describe('effectiveStudioHostOrientation', () => {
  it('keeps Studio chrome portrait for landscape apps', () => {
    assert.equal(effectiveStudioHostOrientation('landscape'), 'portrait')
    assert.equal(effectiveStudioHostOrientation('portrait'), 'portrait')
    assert.equal(effectiveStudioHostOrientation('any'), 'portrait')
    assert.equal(effectiveStudioHostOrientation(undefined), 'portrait')
  })
})

describe('applyPreferredOrientation (web CSS path)', () => {
  const prevLocation = (globalThis as { location?: Location }).location

  afterEach(() => {
    try {
      clearPreferredOrientation()
    } catch {
      // document may already be torn down
    }
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    delete (globalThis as { window?: unknown }).window
    delete (globalThis as { document?: unknown }).document
    delete (globalThis as { screen?: unknown }).screen
  })

  function installDomMock(initialClasses: string[] = []) {
    const classes = new Set<string>(initialClasses)
    const documentElement = {
      classList: {
        add: (c: string) => {
          classes.add(c)
        },
        remove: (...cs: string[]) => {
          for (const c of cs) classes.delete(c)
        },
        contains: (c: string) => classes.has(c),
      },
    }
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
    ;(globalThis as { document: unknown }).document = { documentElement }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: '',
      SepzokAndroid: undefined,
      navigator: { userAgent: 'Mozilla/5.0' },
    }
    return classes
  }

  it('does not CSS-rotate the page for web landscape (runner frame instead)', () => {
    const classes = installDomMock()
    assert.equal(hasNativeOrientationBridge(), false)
    const path = applyPreferredOrientation('landscape')
    assert.equal(path, 'frame')
    assert.ok(!classes.has('pocket-force-landscape'))

    clearPreferredOrientation()
    assert.ok(!classes.has('pocket-force-landscape'))
  })

  it('clears CSS for any', () => {
    const classes = installDomMock(['pocket-force-landscape'])
    const path = applyPreferredOrientation('any')
    assert.equal(path, 'none')
    assert.ok(!classes.has('pocket-force-landscape'))
  })

  it('restoreShellPortrait applies portrait CSS when no native bridge', () => {
    const classes = installDomMock(['pocket-force-landscape'])
    const path = restoreShellPortrait()
    assert.equal(path, 'css')
    assert.ok(!classes.has('pocket-force-landscape'))
    assert.ok(classes.has('pocket-force-portrait'))
  })

  it('does not CSS-rotate portrait on web unless landscape was locked', () => {
    const classes = installDomMock()
    const path = restoreShellPortrait()
    assert.equal(path, 'none')
    assert.ok(!classes.has('pocket-force-portrait'))
    assert.ok(!classes.has('pocket-force-landscape'))
  })

  it('apply portrait on web keeps an existing portrait lock', () => {
    const classes = installDomMock(['pocket-force-portrait'])
    const path = applyPreferredOrientation('portrait')
    assert.equal(path, 'css')
    assert.ok(classes.has('pocket-force-portrait'))
  })

  it('apply portrait on web does not invent a portrait rotate', () => {
    const classes = installDomMock()
    const path = applyPreferredOrientation('portrait')
    assert.equal(path, 'none')
    assert.ok(!classes.has('pocket-force-portrait'))
  })

  it('workbench landscape restore does not invent a portrait rotate', () => {
    const classes = installDomMock()
    const command = resolveRunOrientationCommand('landscape', 'workbench')
    assert.equal(command, 'restore-portrait')
    const path = commitHostOrientation(command)
    assert.equal(path, 'none')
    assert.ok(!classes.has('pocket-force-portrait'))
  })

  it('leaving landscape mode does not invent a CSS rotate', () => {
    const classes = installDomMock([])
    applyPreferredOrientation('landscape')
    assert.ok(!classes.has('pocket-force-landscape'))
    restoreShellPortrait()
    assert.ok(!classes.has('pocket-force-landscape'))
    assert.ok(!classes.has('pocket-force-portrait'))
  })

  it('does not CSS-rotate on Android shell hostname (no blank fullscreen)', () => {
    const classes = installDomMock(['pocket-force-landscape'])
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const path = applyPreferredOrientation('landscape', { preferCss: true })
    assert.equal(path, 'none')
    assert.ok(!classes.has('pocket-force-landscape'))
    assert.ok(!classes.has('pocket-force-portrait'))
  })

  it('invokes orientationRpc on the bridge object (not extracted fn)', () => {
    installDomMock()
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const calls: string[] = []
    const bridge = {
      pluginCall(
        this: unknown,
        _token: string,
        pluginId: string,
        method: string,
        bodyJson: string,
      ) {
        // Mirror Chromium: extracted fn loses injected receiver.
        if (this !== bridge) {
          throw new Error(
            "Java bridge method can't be invoked on a non-injected object",
          )
        }
        if (pluginId !== 'orientation-bridge') throw new Error(pluginId)
        calls.push(`${method}:${bodyJson}`)
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { orientation: 'landscape' },
        })
      },
    }
    const win = globalThis as {
      window: {
        __sepzokHostBridgeToken: string
        SepzokAndroid: typeof bridge
        navigator: { userAgent: string }
      }
    }
    win.window = {
      __sepzokHostBridgeToken: 'host-token',
      SepzokAndroid: bridge,
      navigator: { userAgent: 'Mozilla/5.0' },
    }
    const path = applyPreferredOrientation('landscape')
    assert.equal(path, 'native')
    assert.equal(calls.length, 1)
    assert.match(calls[0]!, /^set:/)
  })
})

describe('host orientation policy', () => {
  it('locks landscape only for standalone run', () => {
    assert.equal(
      resolveRunOrientationCommand('landscape', 'standalone'),
      'apply-landscape',
    )
    assert.equal(
      resolveRunOrientationCommand('landscape', 'workbench'),
      'restore-portrait',
    )
    assert.equal(resolveRunOrientationCommand('any', 'workbench'), 'clear')
    assert.equal(
      resolveRunOrientationCommand('portrait', 'standalone'),
      'restore-portrait',
    )
  })

  it('restores portrait when leaving landscape run; otherwise clears', () => {
    assert.equal(resolveRunOrientationCleanup('landscape'), 'restore-portrait')
    assert.equal(resolveRunOrientationCleanup('portrait'), 'clear')
    assert.equal(resolveRunOrientationCleanup('any'), 'clear')
  })

  it('Studio enter always restores portrait', () => {
    assert.equal(resolveStudioOrientationCommand(), 'restore-portrait')
  })

  it('routes run / studio / open-studio through commitHostOrientation', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const roots = [
      join(here, '../views/RunView.tsx'),
      join(here, '../views/StudioView.tsx'),
      join(here, '../app/useStudioLauncher.ts'),
    ]
    for (const file of roots) {
      const src = file.endsWith('StudioView.tsx')
        ? readStudioViewSource()
        : readFileSync(file, 'utf8')
      assert.match(src, /commitHostOrientationSafe/)
      assert.doesNotMatch(src, /applyPreferredOrientation\(/)
      assert.doesNotMatch(src, /restoreShellPortrait\(/)
    }
  })
})
