import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerHelpDocsOpenApi } from './bridge.ts'
import {
  bindHelpSettingsOpener,
  backHelpDocs,
  closeHelpDocs,
  getHelpDocsState,
  openHelpDocs,
  openHelpLinkedSettings,
  resetHelpDocsHostForTests,
} from './open.ts'
import { isHelpDocsPluginActive } from './active.ts'
import * as pluginOpen from '../../../plugins/help-docs/web/lib/open.ts'

const here = dirname(fileURLToPath(import.meta.url))

const helpDocsBundled = isHelpDocsPluginActive()
const overlayIt = helpDocsBundled ? it : it.skip

afterEach(() => {
  resetHelpDocsHostForTests()
})

function withHelpDocsBridge<T>(run: () => T): T {
  registerHelpDocsOpenApi(pluginOpen)
  return run()
}

describe('help overlay open', () => {
  it('does nothing when help-docs is absent from the channel', () => {
    if (isHelpDocsPluginActive()) return
    openHelpDocs()
    assert.equal(getHelpDocsState().open, false)
  })

  overlayIt('opens, peels and closes the help overlay', () => {
    withHelpDocsBridge(() => {
    openHelpDocs()
    assert.equal(getHelpDocsState().open, true)
    assert.equal(getHelpDocsState().view.page, 'help')
    openHelpDocs({ page: 'help-section', sectionId: 'home' })
    assert.equal(getHelpDocsState().view.page, 'help-section')
    assert.equal(backHelpDocs(), true)
    assert.equal(getHelpDocsState().view.page, 'help')
    assert.equal(backHelpDocs(), false)
    closeHelpDocs()
    assert.equal(getHelpDocsState().open, false)
    })
  })

  it('does not open help from lastSession or settings page restore', () => {
    const settings = ['../../views/SettingsView.tsx', '../../views/settings/kernelPages.tsx']
      .map((rel) => readFileSync(join(here, rel), 'utf8'))
      .join('\n')
    const lastSession = readFileSync(join(here, '../lastSession.ts'), 'utf8')
    assert.match(settings, /listSettingsHubRows\(runtimeInput, 'help-feedback'\)/)
    assert.doesNotMatch(settings, /onClick=\{\(\) => openHelpDocs\(\)\}/)
    assert.match(settings, /bindHelpSettingsOpener/)
    assert.doesNotMatch(settings, /HelpDocsSettingsPage/)
    assert.doesNotMatch(lastSession, /openHelpDocs/)
    assert.doesNotMatch(settings, /if \(page === 'help/)
    assert.doesNotMatch(settings, /effectivePage === 'help'/)
  })

  overlayIt('opens the linked settings page in-settings via the bound opener', () => {
    withHelpDocsBridge(() => {
    const seen: string[] = []
    bindHelpSettingsOpener((page) => {
      seen.push(`in:${page}`)
    })
    openHelpLinkedSettings('speech', {
      settingsOpen: true,
      openAway: (page) => {
        seen.push(`away:${page}`)
      },
    })
    assert.deepEqual(seen, ['in:speech'])
    })
  })

  overlayIt('opens the linked settings page away from settings via navigate', () => {
    withHelpDocsBridge(() => {
    const seen: string[] = []
    bindHelpSettingsOpener((page) => {
      seen.push(`in:${page}`)
    })
    openHelpLinkedSettings('speech', {
      settingsOpen: false,
      openAway: (page) => {
        seen.push(`away:${page}`)
      },
    })
    assert.deepEqual(seen, ['away:speech'])
    })
  })

  overlayIt('throws when settings is open but no opener is bound', () => {
    withHelpDocsBridge(() => {
    assert.throws(
      () =>
        openHelpLinkedSettings('speech', {
          settingsOpen: true,
          openAway: () => {},
        }),
      /settings opener missing/,
    )
    })
  })
})
