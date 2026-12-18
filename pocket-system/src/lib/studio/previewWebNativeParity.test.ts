import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  PREVIEW_WEB_NATIVE_CONTRACTS,
  PREVIEW_WEB_NATIVE_PARITY_TOKEN,
} from './previewWebNativeParity.ts'

const root = join(import.meta.dirname, '../../..')

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8')
}

describe('preview web ↔ native parity', () => {
  it('points editors at the contract list from the PreviewFloatWindow fork', () => {
    const float = read('src/components/PreviewFloatWindow.tsx')
    assert.match(
      float,
      new RegExp(PREVIEW_WEB_NATIVE_PARITY_TOKEN),
      `PreviewFloatWindow must mention ${PREVIEW_WEB_NATIVE_PARITY_TOKEN} next to nativeIsolatePreview`,
    )
    assert.match(float, /nativeIsolatePreview \?/)
  })

  for (const contract of PREVIEW_WEB_NATIVE_CONTRACTS) {
    it(`${contract.id}: web and native markers both present`, () => {
      for (const side of ['web', 'native'] as const) {
        for (const marker of contract[side]) {
          const src = read(marker.file)
          assert.match(
            src,
            marker.re,
            `[${contract.id}/${side}] ${marker.file}: ${marker.need}\n(user sees: ${contract.userVisible})`,
          )
        }
      }
    })
  }

  it('safe-insets: PREVIEW_SAFE_* equals BEZEL_SAFE_*', () => {
    const dev = read('src/lib/previewDevice.ts')
    const kt = read(
      'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioLivePreviewFrame.kt',
    )
    const top = dev.match(/PREVIEW_SAFE_TOP = (\d+)/)?.[1]
    const bottom = dev.match(/PREVIEW_SAFE_BOTTOM = (\d+)/)?.[1]
    assert.ok(top && bottom, 'previewDevice safe constants')
    assert.match(kt, new RegExp(`BEZEL_SAFE_TOP_PX = ${top}\\b`))
    assert.match(kt, new RegExp(`BEZEL_SAFE_BOTTOM_PX = ${bottom}\\b`))
  })

  it('probe-channel: only the Studio preview carries probe scripts', () => {
    const owners: string[] = []
    const walk = (dir: string) => {
      for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
        const rel = `${dir}/${entry.name}`
        if (entry.isDirectory()) walk(rel)
        else if (/\.(tsx?|kt)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
          const text = read(rel)
          if (/probeScripts|appendScripts|injectIfHtml\(/.test(text)) owners.push(rel)
        }
      }
    }
    walk('src')
    walk('apps/mobile-shell/android/app/src/main')
    const allowed = [
      'src/components/PreviewFrame.tsx',
      'src/components/RunnerFrame.tsx',
      'src/lib/runtime/buildDocument.ts',
      // Agent test runner: its own hidden document, not the preview or an export.
      'src/lib/agent/appTestRunner.ts',
      'src/lib/studio/previewWebNativeParity.ts',
      'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioLivePreview.kt',
      'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioPreviewProbes.kt',
    ]
    const stray = owners.filter((file) => !allowed.includes(file))
    assert.deepEqual(stray, [], 'run view and exports must never carry probe scripts')
  })
})
