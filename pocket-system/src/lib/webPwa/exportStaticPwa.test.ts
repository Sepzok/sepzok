import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { unzipSync } from 'fflate'
import type { PocketApp } from '../../types.ts'
import { assembleStaticPwaTree } from './assembleStaticTree.ts'
import {
  assertStaticPwaZipShape,
  exportStaticPwa,
} from './exportStaticPwa.ts'
import {
  WEB_PWA_MANIFEST,
  WEB_PWA_RUNTIME_SCRIPT,
} from './constants.ts'

const here = dirname(fileURLToPath(import.meta.url))

function app(
  partial: Partial<PocketApp> & Pick<PocketApp, 'id' | 'name'>,
): PocketApp {
  return {
    description: '',
    files: {
      'index.html':
        '<!doctype html><html><head><title>Demo</title></head><body><h1>Hi</h1></body></html>',
      'app.js': 'localStorage.setItem("demo-note", "1")',
    },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

describe('exportStaticPwa', () => {
  it('assembles index, manifest, runtime, and icons', () => {
    const tree = assembleStaticPwaTree({ app: app({ id: 'd', name: '演示' }) })
    assert.ok(tree['index.html'])
    assert.ok(tree[WEB_PWA_MANIFEST])
    assert.ok(tree[WEB_PWA_RUNTIME_SCRIPT])
    assert.ok(tree['icons/icon-192.png'])
    const html = new TextDecoder().decode(tree['index.html'])
    assert.match(html, /manifest\.webmanifest/)
    assert.match(html, /sepzok-web-pwa\.js/)
    const runtime = new TextDecoder().decode(tree[WEB_PWA_RUNTIME_SCRIPT])
    assert.match(runtime, /lastBackupAt/)
    assert.match(runtime, /Export backup/)
    assert.match(runtime, /导出备份/)
    assert.match(runtime, /navigator\.language/)
    assert.doesNotMatch(runtime, /tiiny|cloudflare|netlify/i)
  })

  it('zips a web-pwa-ok app', async () => {
    const packed = await exportStaticPwa(app({ id: 'z', name: 'Zip Demo' }))
    assertStaticPwaZipShape(packed.paths)
    assert.match(packed.fileName, /\.zip$/)
    const files = unzipSync(packed.bytes)
    assert.ok(files['index.html'])
    assert.ok(files[WEB_PWA_MANIFEST])
  })

  it('rejects non web-pwa-ok apps', async () => {
    await assert.rejects(
      () =>
        exportStaticPwa(
          app({
            id: 'speech',
            name: '语音',
            requestedCapabilities: [
              {
                connectionId: 'sepzok-speech',
                capabilities: ['speech_recognize'],
              },
            ],
          }),
        ),
      /web|tier|speech|导出|失败|不可|能力/i,
    )
  })

  it('contains no third-party deploy client in the module', () => {
    const names = readdirSync(here).filter((n) => n.endsWith('.ts'))
    for (const name of names) {
      if (name.endsWith('.test.ts')) continue
      const body = readFileSync(join(here, name), 'utf8')
      assert.doesNotMatch(body, /\bTiiny\b/i)
      assert.doesNotMatch(body, /cloudflare.*pages|netlify.*deploy/i)
    }
  })
})
