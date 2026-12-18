import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const src = join(here, '../..')

describe('launcher reveal wiring', () => {
  it('reveals the host launcher after pin or pack, not only the system shortcut', () => {
    const studio = readStudioViewSource()
    const library = readFileSync(join(src, 'views/LibraryView.tsx'), 'utf8')
    const pack = readFileSync(
      join(src, 'components/PackLightAppApkModal.tsx'),
      'utf8',
    )
    const launcher = readFileSync(join(src, 'app/useStudioLauncher.ts'), 'utf8')
    assert.match(studio, /withRevealedOnLauncher/)
    assert.match(studio, /await persistLauncherReveal\(\)/)
    assert.match(studio, /onAppsRefresh\?\.\(\{\s*urgent:\s*true\s*\}\)/)
    assert.match(studio, /isStudioAgentNativeAvailable\(\)/)
    assert.match(studio, /isEmptyStarterApp\(revealed\.files\)/)
    assert.match(studio, /putAppPreserveDiskFiles\(revealed\)/)
    const ask = readFileSync(
      join(src, 'views/studio/view/useStudioAskHandlers.ts'),
      'utf8',
    )
    assert.match(
      ask,
      /shouldHideFromLauncher\(current\)[\s\S]{0,80}persistLauncherReveal/,
    )
    assert.match(pack, /revealAppOnLauncher\(appId\)/)
    assert.match(
      pack,
      /if \(revealed\) onDeliveredRef\.current\?\.\(revealed\)\s*if \(cancelled\) return/,
    )
    assert.match(library, /await revealAppOnLauncher\(listed\.id\)/)
    assert.match(library, /void pinAppToHome\(app\)/)
    assert.match(library, /onInstalled=\{\(\) => void onRefresh\(\)\}/)
    assert.match(
      launcher,
      /if \(next\.createPending !== true\) \{\s*setPendingCreateId/,
    )
  })
})
