import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  PREVIEW_ORIGIN_SELECTOR,
  boxFromRect,
  previewOriginFromSelector,
  previewOriginKeyframes,
  readRememberedPreviewOrigin,
  registerPreviewOriginCollapse,
  rememberPreviewOriginFrom,
  requestPreviewOriginCollapse,
  resetPreviewOriginForTests,
  resolvePreviewOriginBox,
  animatePreviewOrigin,
  cancelPreviewOriginMotion,
} from './previewOrigin.ts'

function rememberCornerOrigin(): void {
  rememberPreviewOriginFrom({
    getBoundingClientRect: () => ({
      left: 300,
      top: 12,
      width: 48,
      height: 32,
      right: 348,
      bottom: 44,
      x: 300,
      y: 12,
      toJSON() {
        return {}
      },
    }),
  } as unknown as Element)
}

function motionTarget(play?: (phases: string[]) => void) {
  const phases: string[] = []
  const el = {
    getBoundingClientRect: () => ({
      left: 24,
      top: 80,
      width: 240,
      height: 480,
    }),
    animate: () => {
      phases.push('play')
      play?.(phases)
      return {
        finished: Promise.resolve(),
        cancel() {},
      }
    },
  } as unknown as HTMLElement
  return { el, phases }
}

const here = dirname(fileURLToPath(import.meta.url))

afterEach(() => {
  resetPreviewOriginForTests()
})

describe('previewOrigin', () => {
  it('remembers a box and builds in/out keyframes toward that corner', () => {
    const origin = boxFromRect({ left: 300, top: 12, width: 48, height: 32 })
    const target = boxFromRect({ left: 24, top: 80, width: 240, height: 480 })
    const inn = previewOriginKeyframes(origin, target, 'in')
    const out = previewOriginKeyframes(origin, target, 'out')
    assert.equal(inn.length, 2)
    assert.equal(out.length, 2)
    assert.equal(inn[0]?.transform, out[1]?.transform)
    assert.equal(inn[1]?.transform, 'none')
    assert.match(String(inn[0]?.transform), /translate\(/)
    assert.match(String(inn[0]?.transform), /scale\(/)
  })

  it('skips a zero-size origin node and uses the remembered box', () => {
    rememberPreviewOriginFrom({
      getBoundingClientRect: () => ({
        left: 8,
        top: 12,
        width: 40,
        height: 24,
        right: 48,
        bottom: 36,
        x: 8,
        y: 12,
        toJSON() {
          return {}
        },
      }),
    } as unknown as Element)
    const hidden = {
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 0,
        height: 0,
        right: 0,
        bottom: 0,
        x: 0,
        y: 0,
        toJSON() {
          return {}
        },
      }),
    }
    const root = {
      querySelectorAll: () => ({
        length: 1,
        item: (i: number) => (i === 0 ? hidden : null),
      }),
    } as unknown as ParentNode
    assert.equal(previewOriginFromSelector(root), null)
    assert.deepEqual(resolvePreviewOriginBox(root), {
      left: 8,
      top: 12,
      width: 40,
      height: 24,
    })
  })

  it('hides the live surface before expand motion and shows only after play', async () => {
    rememberCornerOrigin()
    const { el, phases } = motionTarget()
    await animatePreviewOrigin(el, 'in', (phase) => {
      phases.push(phase)
    })
    assert.deepEqual(phases, ['hide', 'play', 'show'])
  })

  it('hides the live surface before collapse motion and does not show again', async () => {
    rememberCornerOrigin()
    const { el, phases } = motionTarget()
    await animatePreviewOrigin(el, 'out', (phase) => {
      phases.push(phase)
    })
    assert.deepEqual(phases, ['hide', 'play'])
    assert.ok(!phases.includes('show'))
  })

  it('cancels a finished collapse fill before measuring the next expand', async () => {
    rememberCornerOrigin()
    const leftover: Array<{ alive: boolean; cancel: () => void }> = []
    const inspect = { left: 24, top: 80, width: 240, height: 480 }
    const tiny = { left: 300, top: 12, width: 48, height: 32 }
    const sizesAtPlay: number[] = []
    const el = {
      getBoundingClientRect: () =>
        leftover.some((row) => row.alive) ? tiny : inspect,
      getAnimations: () => leftover.filter((row) => row.alive),
      animate() {
        sizesAtPlay.push(el.getBoundingClientRect().width)
        const row = {
          alive: true,
          cancel() {
            row.alive = false
          },
        }
        leftover.push(row)
        return {
          finished: Promise.resolve(),
          cancel: () => row.cancel(),
        }
      },
    } as unknown as HTMLElement
    await animatePreviewOrigin(el, 'out')
    assert.equal(leftover.filter((row) => row.alive).length, 1)
    await animatePreviewOrigin(el, 'in')
    assert.deepEqual(sizesAtPlay, [240, 240])
    assert.equal(leftover.filter((row) => row.alive).length, 1)
  })

  it('does not show after a cancelled expand', async () => {
    rememberCornerOrigin()
    const phases: string[] = []
    let rejectFinished: ((err: Error) => void) | null = null
    const el = {
      getBoundingClientRect: () => ({
        left: 24,
        top: 80,
        width: 240,
        height: 480,
      }),
      animate: () => ({
        finished: new Promise<void>((_resolve, reject) => {
          rejectFinished = reject
        }),
        cancel() {
          rejectFinished?.(new Error('cancel'))
        },
      }),
    } as unknown as HTMLElement
    const done = animatePreviewOrigin(el, 'in', (phase) => {
      phases.push(phase)
    })
    cancelPreviewOriginMotion()
    await done
    assert.deepEqual(phases, ['hide'])
    assert.ok(!phases.includes('show'))
  })

  it('collapse request reaches the registered handler', () => {
    let n = 0
    const stop = registerPreviewOriginCollapse(() => {
      n += 1
    })
    assert.equal(requestPreviewOriginCollapse(), true)
    assert.equal(n, 1)
    stop()
    assert.equal(requestPreviewOriginCollapse(), false)
    assert.equal(n, 1)
  })

  it('falls back to the remembered box when no origin node exists', () => {
    rememberPreviewOriginFrom({
      getBoundingClientRect: () => ({
        left: 10,
        top: 20,
        width: 40,
        height: 24,
        right: 50,
        bottom: 44,
        x: 10,
        y: 20,
        toJSON() {
          return {}
        },
      }),
    } as unknown as Element)
    assert.deepEqual(readRememberedPreviewOrigin(), {
      left: 10,
      top: 20,
      width: 40,
      height: 24,
    })
    assert.deepEqual(resolvePreviewOriginBox(null), {
      left: 10,
      top: 20,
      width: 40,
      height: 24,
    })
  })
})

describe('previewOrigin wiring', () => {
  it('keeps overlay origin motion off the create work stage', () => {
    const float = readFileSync(
      join(here, '../../components/PreviewFloatWindow.tsx'),
      'utf8',
    )
    const frame = readFileSync(
      join(here, '../../components/PreviewFrame.tsx'),
      'utf8',
    )
    assert.match(float, /data-preview-origin/)
    assert.match(float, /animatePreviewOrigin/)
    assert.match(float, /onOriginMotionTick/)
    assert.match(float, /originMotionTickRef/)
    assert.match(float, /PREVIEW_ORIGIN_SELECTOR/)
    assert.match(float, /registerPreviewOriginCollapse/)
    assert.match(float, /createSheet && !createIm/)
    assert.match(
      float,
      /if \(createIm\) \{[\s\S]*?cancelPreviewOriginMotion\(floatElRef\.current\)[\s\S]*?thawLiveScene\(\)[\s\S]*?originMotionTickRef\.current\?\.\('show'\)[\s\S]*?return/,
    )
    assert.match(
      float,
      /if \(createSheet && !createIm\) \{[\s\S]*?cancelPreviewOriginMotion\(floatElRef\.current\)[\s\S]*?thawLiveScene\(\)[\s\S]*?return/,
    )
    assert.doesNotMatch(
      float,
      /if \(createSheet && !createIm\) \{[^}]*originMotionTickRef/,
    )
    assert.match(float, /chromeHost && !overlayPreview && !createIm/)
    assert.match(float, /freezeLiveScene/)
    assert.match(float, /is-origin-motion/)
    assert.match(float, /cancelPreviewOriginMotion/)
    assert.match(float, /attention === 'collapsed'/)
    assert.match(float, /cancelPreviewOriginMotion\(floatElRef\.current\)/)
    const originSrc = readFileSync(join(here, 'previewOrigin.ts'), 'utf8')
    assert.match(originSrc, /getAnimations/)
    assert.match(originSrc, /cancelPreviewOriginMotion\(el\)/)
    assert.doesNotMatch(
      originSrc,
      /if \(activeOriginMotion !== anim\) return\s*\n\s*activeOriginMotion = null\s*\n\s*finishIn\(\)/,
    )
    assert.match(float, /phase === 'hide'/)
    assert.match(float, /phase === 'show'/)
    assert.match(float, /thawLiveScene/)
    assert.match(float, /thawLiveScene\(\)\s*\n\s*originMotionTickRef\.current\?\.\('show'\)/)
    assert.doesNotMatch(float, /originMotionTickRef\.current\?\.\(\)/)
    assert.match(frame, /createSheet=\{createSheet\}/)
    assert.match(frame, /onOriginMotionTick/)
    assert.match(frame, /sendNativeSlotRef/)
    assert.match(frame, /phase === 'hide'/)
    assert.match(frame, /originMotionFrozenRef/)
    assert.match(frame, /if \(originMotionFrozenRef\.current \|\| isCreatePagerMoving\(\)\)/)
    assert.match(frame, /studioAgentPreviewHide\(\)/)
    assert.match(frame, /sendNativeSlotRef\.current\(\)/)
    assert.doesNotMatch(frame, /onOriginMotionTick=\{\(\) => sendNativeSlotRef/)
    assert.doesNotMatch(float, /hidden=\{showCollapsed\}/)
    const origin = readFileSync(join(here, 'previewOrigin.ts'), 'utf8')
    assert.doesNotMatch(origin, /requestAnimationFrame/)
    const css = readFileSync(join(here, '../../styles/preview-device.css'), 'utf8')
    assert.match(
      css,
      /\.preview-float\.is-origin-motion:not\(\.is-create-stage\) \.preview-float-screen \{[\s\S]*visibility:\s*hidden/,
    )
    assert.doesNotMatch(
      readStudioViewSource(),
      /requestPreviewOriginCollapse/,
    )
  })

  it('locks the origin selector', () => {
    assert.equal(PREVIEW_ORIGIN_SELECTOR, '[data-preview-origin]')
  })
})
