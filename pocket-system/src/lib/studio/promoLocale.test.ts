import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  installProductRemixReplayForApp,
  loadPromoReplayFixture,
  uninstallCreateReplay,
} from './createReplay.ts'
import { undeclaredHostCapabilityUse } from '../hostCapabilityDeclaration.ts'
import type { CapabilityRequest } from '../../types.ts'
import { completionToOpenAi } from './createReplayLoopDoc.ts'
import type { CreateReplayFixture } from './createReplay.ts'

afterEach(() => {
  uninstallCreateReplay()
  setLocaleForTests('zh-CN')
})

function metaCalls(fixture: CreateReplayFixture): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = []
  for (const phase of ['layout', 'layoutIterate', 'fill', 'fillIterate'] as const) {
    for (const c of fixture[phase]?.completions || []) {
      for (const t of c.tools || []) {
        if (t.name !== 'set_meta') continue
        let args: unknown = t.arguments
        if (typeof args === 'string') {
          try {
            args = JSON.parse(args)
          } catch {
            continue
          }
        }
        if (args && typeof args === 'object') out.push(args as Record<string, unknown>)
      }
    }
  }
  return out
}

function metaActions(fixture: CreateReplayFixture): unknown[] {
  // Last set_meta that names quickActions wins (earlier rounds may rename the one action).
  let last: unknown[] = []
  for (const a of metaCalls(fixture)) {
    if (Array.isArray(a.quickActions)) last = a.quickActions
  }
  return last
}

function metaDescriptions(fixture: CreateReplayFixture): unknown[] {
  let last: unknown[] = []
  for (const a of metaCalls(fixture)) {
    if (Array.isArray(a.requestedCapabilities)) last = a.requestedCapabilities
  }
  return last.map((row) => (row as { description?: unknown }).description)
}

function lastMetaCaps(fixture: CreateReplayFixture): unknown {
  let caps: unknown = undefined
  for (const phase of [
    'layout',
    'layoutIterate',
    'fill',
    'fillIterate',
  ] as const) {
    for (const c of fixture[phase]?.completions || []) {
      for (const t of c.tools || []) {
        if (t.name !== 'set_meta') continue
        let args = t.arguments as unknown
        if (typeof args === 'string') {
          try {
            args = JSON.parse(args)
          } catch {
            continue
          }
        }
        if (args && typeof args === 'object' && 'requestedCapabilities' in args) {
          caps = (args as { requestedCapabilities?: unknown }).requestedCapabilities
        }
      }
    }
  }
  return caps
}

/** Runtime reads declarations only: speech behind a switch is declared, and optional. */
function assertSpeechDeclaredOptional(caps: unknown): void {
  assert.ok(Array.isArray(caps), 'rest timer must declare its speech use explicitly')
  const rows = caps.filter(
    (row) => (row as { connectionId?: string }).connectionId === 'sepzok-speech',
  ) as Array<{ capabilities?: string[]; optional?: boolean }>
  assert.equal(rows.length, 1)
  assert.deepEqual(rows[0]?.capabilities, ['speech_synthesis'])
  assert.equal(rows[0]?.optional, true)
  assert.equal(
    (caps as Array<{ optional?: boolean }>).some((row) => row.optional !== true),
    false,
    'the open-time grant sheet must have nothing to list',
  )
}

function finalFiles(fixture: CreateReplayFixture): Record<string, string> {
  const files: Record<string, string> = {}
  for (const phase of ['layout', 'layoutIterate', 'fill', 'fillIterate'] as const) {
    for (const c of fixture[phase]?.completions || []) {
      const payload = completionToOpenAi(c, 1)
      for (const tc of payload.choices[0]?.message.tool_calls || []) {
        let args: {
          path?: string
          contents?: string
          append?: boolean
          old_string?: string
          new_string?: string
        }
        try {
          args = JSON.parse(tc.function.arguments || '{}')
        } catch {
          continue
        }
        if (tc.function.name === 'write_file' && args.path) {
          const body = typeof args.contents === 'string' ? args.contents : ''
          files[args.path] = args.append === true ? (files[args.path] || '') + body : body
        } else if (
          tc.function.name === 'edit_file' &&
          args.path &&
          typeof args.old_string === 'string' &&
          typeof args.new_string === 'string' &&
          (files[args.path] || '').includes(args.old_string)
        ) {
          files[args.path] = (files[args.path] || '').replace(
            args.old_string,
            args.new_string,
          )
        } else if (tc.function.name === 'delete_file' && args.path) {
          delete files[args.path]
        }
      }
    }
  }
  return files
}

describe('promo fixtures declare every host capability their code calls', () => {
  for (const locale of ['zh-CN', 'en'] as const) {
    for (const id of [
      'promo-s1-rest',
      'promo-s2-whack',
      'promo-s3-ledger',
      'promo-s4-list',
    ]) {
      it(`${id} (${locale})`, async () => {
        setLocaleForTests(locale)
        const fx = await loadPromoReplayFixture(id)
        const caps = lastMetaCaps(fx)
        const missing = undeclaredHostCapabilityUse(
          finalFiles(fx),
          Array.isArray(caps) ? (caps as CapabilityRequest[]) : [],
        )
        assert.deepEqual(missing, [])
      })
    }
  }
})

describe('promo independent locale recordings', () => {
  it('zh rest timer: voice switch defaults off, speech declared optional, real fillIterate edit', async () => {
    setLocaleForTests('zh-CN')
    const fx = await loadPromoReplayFixture('promo-s1-rest')
    const shipped = finalFiles(fx)
    const html = shipped['index.html'] || ''
    assert.match(html, /组间/)
    const checkbox = /<input[^>]*type=["']checkbox["'][^>]*>/i.exec(html)?.[0] || ''
    assert.ok(checkbox, 'zh rest timer must render a voice toggle checkbox')
    assert.doesNotMatch(checkbox, /\schecked\b/i, 'voice toggle must default off')
    const caps = lastMetaCaps(fx)
    assertSpeechDeclaredOptional(caps)
    assert.ok(fx.fillIterate.completions.length > 1, 'follow-up edit must be a real recording')
    assert.match(fx.promo?.edits?.[0] || '', /报数|开关|默认/)
  })

  it('EN timer ships complete native writes before the first preview', async () => {
    setLocaleForTests('en')
    const fx = await loadPromoReplayFixture('promo-s1-rest')
    const files: Record<string, string> = {}
    for (const [i, step] of fx.layout.completions.entries()) {
      for (const { function: call } of completionToOpenAi(step, i + 1).choices[0].message.tool_calls) {
        if (call.name === 'check_preview' || call.name === 'finish') {
          assert.ok(files['index.html'])
          assert.match(files['styles.css'], /\.stage/)
          assert.match(files['main.js'], /mainBtn/)
          assert.doesNotThrow(() => new Function(files['main.js']))
          return
        }
        if (call.name !== 'write_file') continue
        // Android may save a truncated prefix and refuse later replacement.
        const { path, contents, append } = JSON.parse(call.arguments)
        assert.ok(path && contents)
        if (append) assert.ok(files[path])
        files[path] = append ? files[path] + contents : contents
        if (path === 'index.html') {
          assert.match(contents, /id="mainBtn">Start/)
          assert.match(contents, /id="resetBtn">Reset/)
          assert.match(contents, /main\.js[\s\S]*<\/html>/)
        }
      }
    }
    assert.fail('missing preview or finish')
  })

  it('EN rest timer: English UI, voice toggle defaults off, speech declared optional', async () => {
    setLocaleForTests('en')
    const fx = await loadPromoReplayFixture('promo-s1-rest')
    const shipped = finalFiles(fx)
    const html = shipped['index.html'] || ''
    assert.match(html, /lang="en"/)
    assert.doesNotMatch(html, /[\u4e00-\u9fff]/, 'EN rest timer HTML must have no Chinese copy')
    const checkbox = /<input[^>]*type=["']checkbox["'][^>]*>/i.exec(html)?.[0] || ''
    assert.ok(checkbox, 'EN rest timer must render a voice toggle checkbox')
    assert.doesNotMatch(checkbox, /\schecked\b/i, 'voice toggle must default off')
    const caps = lastMetaCaps(fx)
    assertSpeechDeclaredOptional(caps)
    assert.equal(fx.brief.prompt.includes('Rest ninety'), true)
    assert.ok(fx.fillIterate.completions.length > 1, 'EN follow-up edit must be a real recording')
    assert.match(fx.promo?.edits?.[0] || '', /toggle|default|off/i)
  })

  it('other 做同款 templates do not prepare speech in either locale', async () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      setLocaleForTests(locale)
      for (const id of ['promo-s2-whack', 'promo-s3-ledger', 'promo-s4-list']) {
        const fx = await loadPromoReplayFixture(id)
        const allJs = Object.entries(finalFiles(fx))
          .filter(([k]) => k.endsWith('.js'))
          .map(([, v]) => v)
          .join('\n')
        assert.ok(allJs.length > 0, `${id} (${locale})`)
        assert.doesNotMatch(allJs, /sepzok\.speech\.prepare|prepareVoice\(/)
      }
    }
  })

  it('EN ledger and list have independent English recordings with no Chinese UI copy', async () => {
    setLocaleForTests('en')
    const ledger = await loadPromoReplayFixture('promo-s3-ledger')
    const ledgerFiles = finalFiles(ledger)
    assert.doesNotMatch(ledgerFiles['index.html'] || '', /[\u4e00-\u9fff]/)
    const quick = metaActions(ledger)
    assert.equal(quick.length, 1)
    assert.doesNotMatch(JSON.stringify(quick), /[\u4e00-\u9fff]/)

    const list = await loadPromoReplayFixture('promo-s4-list')
    const listFiles = finalFiles(list)
    assert.doesNotMatch(listFiles['index.html'] || '', /[\u4e00-\u9fff]/)
    for (const [file, body] of Object.entries(listFiles)) {
      if (!file.endsWith('.js') || file.startsWith('tests/')) continue
      const shown = body
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .split('\n')
        .filter((line) => !/^\s*\/\//.test(line))
        .join('\n')
      assert.doesNotMatch(shown, /[\u4e00-\u9fff]/, `${file} still has Chinese UI copy`)
    }
    const desc = JSON.stringify(metaDescriptions(list))
    assert.doesNotMatch(desc, /[\u4e00-\u9fff]/)
  })

  it('installProductRemixReplayForApp follows UI locale with independent fixtures', async () => {
    setLocaleForTests('zh-CN')
    const zh = await loadPromoReplayFixture('promo-s1-rest')
    setLocaleForTests('en')
    const enLoaded = await loadPromoReplayFixture('promo-s1-rest')
    const en = installProductRemixReplayForApp(enLoaded, 'locale-app', 'promo-s1-rest')
    assert.notEqual(zh.brief.prompt, en.brief.prompt)
    assert.match(finalFiles(en)['index.html'] || '', /Rest/i)
    assert.doesNotMatch(finalFiles(en)['index.html'] || '', /[\u4e00-\u9fff]/)
  })
})
