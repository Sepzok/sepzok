import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  parseSidecarEnum,
  parseSidecarField,
  sidecarClassifyEnum,
} from './sidecarClassify.ts'

describe('parseSidecarField', () => {
  it('reads a named JSON field or a bare token', () => {
    assert.equal(parseSidecarField('{"id":"lucky"}', 'id'), 'lucky')
    assert.equal(parseSidecarField('iterate'), 'iterate')
  })
})

describe('parseSidecarEnum', () => {
  const allowed = ['accept', 'fillish', 'iterate'] as const

  it('reads intent from JSON and bare tokens', () => {
    assert.equal(parseSidecarEnum('{"intent":"accept"}', allowed), 'accept')
    assert.equal(
      parseSidecarEnum('```json\n{"intent":"iterate"}\n```', allowed),
      'iterate',
    )
    assert.equal(parseSidecarEnum('fillish', allowed), 'fillish')
    assert.equal(parseSidecarEnum('"iterate"', allowed), 'iterate')
  })

  it('rejects unknown labels', () => {
    assert.equal(parseSidecarEnum('{"intent":"maybe"}', allowed), null)
    assert.equal(parseSidecarEnum('', allowed), null)
    assert.equal(parseSidecarEnum('not-json', allowed), null)
  })
})

describe('sidecarClassifyEnum', () => {
  const allowed = ['accept', 'fillish', 'iterate'] as const

  it('default complete goes through sidecarComplete', () => {
    const src = readFileSync(new URL('./sidecarClassify.ts', import.meta.url), 'utf8')
    assert.match(src, /export async function sidecarComplete/)
    assert.match(src, /defaultSidecarClassifyComplete/)
    assert.match(src, /sidecarComplete\(/)
  })

  it('keeps the system prefix stable and puts the request in user', async () => {
    const system = 'fixed-system'
    let seen: { role: string; content: string }[] = []
    const intent = await sidecarClassifyEnum({
      system,
      user: 'marker\n用户：按钮改成红色',
      allowed,
      fallback: 'iterate',
      complete: async ({ messages }) => {
        seen = messages
        return '{"intent":"iterate"}'
      },
    })
    assert.equal(intent, 'iterate')
    assert.equal(seen[0]?.role, 'system')
    assert.equal(seen[0]?.content, system)
    assert.equal(seen[1]?.role, 'user')
    assert.match(seen[1]?.content ?? '', /按钮改成红色/)
    assert.doesNotMatch(seen[0]?.content ?? '', /按钮改成红色/)
  })

  it('falls back when the model returns garbage or throws', async () => {
    assert.equal(
      await sidecarClassifyEnum({
        system: 's',
        user: 'u',
        allowed,
        fallback: 'fillish',
        complete: async () => '???',
      }),
      'fillish',
    )
    assert.equal(
      await sidecarClassifyEnum({
        system: 's',
        user: 'u',
        allowed,
        fallback: 'iterate',
        complete: async () => {
          throw new Error('offline')
        },
      }),
      'iterate',
    )
  })

  it('rethrows abort', async () => {
    const signal = AbortSignal.abort()
    await assert.rejects(
      () =>
        sidecarClassifyEnum({
          system: 's',
          user: 'u',
          allowed,
          fallback: 'iterate',
          signal,
          complete: async () => {
            throw new DOMException('Aborted', 'AbortError')
          },
        }),
      (err: unknown) => err instanceof DOMException && err.name === 'AbortError',
    )
  })
})
