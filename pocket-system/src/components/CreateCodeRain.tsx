import { useEffect, useRef } from 'react'
import { isHostUiHot } from '../lib/hostUiLane.ts'
import {
  ghostRainResetQuota,
  ghostRainShouldExhaust,
} from '../lib/studio/codeRainSource'

export type CodeRainVariant = 'cover' | 'ghost'

interface Props {
  source: string
  label?: string
  variant?: CodeRainVariant
  onExhausted?: () => void
  active?: boolean
  /** Ghost overlay: keep falling until the parent unmounts (whole modify turn). */
  persist?: boolean
}

const FONT_PX = 12
const COL_PX = 16
const TRAIL_ALPHA = 0.08
const RESET_CHANCE = 0.975
const GHOST_COL_STEP = 2
const GHOST_TRAIL = 6
const GHOST_HEAD_ALPHA = 0.58
const GHOST_INK_ALPHA = 0.4
const GHOST_WAKE_ALPHA = 0.22
const GHOST_HALO_ALPHA = 0.34
const GHOST_HALO_INK = 'rgb(0 8 6)'

function paintGhostHalo(
  ctx: CanvasRenderingContext2D,
  x: number,
  yPx: number,
  fade: number,
) {
  ctx.fillStyle = GHOST_HALO_INK
  ctx.globalAlpha = GHOST_HALO_ALPHA * fade
  ctx.fillRect(x - 1, yPx - 1, COL_PX + 1, FONT_PX + 2)
}

function readGlyphs(source: string): string[] {
  return Array.from(source).filter((ch) => ch.trim().length > 0)
}

function paintStatic(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  glyphs: string[],
  ink: string,
  ghost: boolean,
) {
  const cols = Math.max(1, Math.floor(width / COL_PX))
  const rows = Math.max(1, Math.floor(height / FONT_PX))
  let i = 0
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const step = ghost ? 5 : 3
      if ((x + y) % step !== 0) continue
      const px = x * COL_PX
      const py = (y + 1) * FONT_PX
      if (ghost) paintGhostHalo(ctx, px, py, 1)
      ctx.fillStyle = ink
      ctx.globalAlpha = ghost ? GHOST_INK_ALPHA : 0.55
      ctx.fillText(glyphs[i % glyphs.length]!, px, py)
      i++
    }
  }
  ctx.globalAlpha = 1
}

function paintGhostDrop(
  ctx: CanvasRenderingContext2D,
  glyphs: string[],
  col: number,
  y: number,
  offset: number,
  ink: string,
  head: string,
) {
  const x = col * COL_PX
  for (let t = 0; t < GHOST_TRAIL; t++) {
    const gy = y - t
    if (gy < -1) break
    const glyph = glyphs[(offset + Math.floor(gy) + glyphs.length) % glyphs.length]!
    const yPx = gy * FONT_PX
    const fade = 1 - t / GHOST_TRAIL
    paintGhostHalo(ctx, x, yPx, 0.55 + 0.45 * fade)
    if (t === 0) {
      ctx.fillStyle = col % 7 === 0 ? head : ink
      ctx.globalAlpha = col % 7 === 0 ? GHOST_HEAD_ALPHA : GHOST_INK_ALPHA
    } else {
      ctx.fillStyle = ink
      ctx.globalAlpha = GHOST_WAKE_ALPHA + (GHOST_INK_ALPHA - GHOST_WAKE_ALPHA) * fade
    }
    ctx.fillText(glyph, x, yPx)
  }
  ctx.globalAlpha = 1
}

/** TV-style falling glyphs. Cover hides the empty starter; ghost sits on a live preview. */
export function CreateCodeRain({
  source,
  label,
  variant = 'cover',
  onExhausted,
  active = true,
  persist = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sourceRef = useRef(source)
  sourceRef.current = source
  const onExhaustedRef = useRef(onExhausted)
  onExhaustedRef.current = onExhausted
  const persistRef = useRef(persist)
  persistRef.current = persist
  const ghost = variant === 'ghost'

  useEffect(() => {
    if (!active) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    const root = canvas.parentElement
    const styles = root ? getComputedStyle(root) : null
    const paper = styles?.getPropertyValue('--code-rain-paper').trim() || '#030806'
    const ink = styles?.getPropertyValue('--code-rain-ink').trim() || '#7cff9a'
    const head = styles?.getPropertyValue('--code-rain-head').trim() || '#e8ffe8'
    const fontStack =
      styles?.getPropertyValue('--code-rain-font').trim() ||
      'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

    let raf = 0
    let disposed = false
    let exhausted = false
    let ghostResets = 0
    const ghostStartedAt = performance.now()
    let glyphCacheSource = ''
    let glyphCache: string[] = []
    const drops: number[] = []
    const offsets: number[] = []
    const speeds: number[] = []

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

    const clearPaper = (w: number, h: number) => {
      if (ghost) {
        ctx.clearRect(0, 0, w, h)
        return
      }
      ctx.fillStyle = paper
      ctx.fillRect(0, 0, w, h)
    }

    const resize = () => {
      const w = Math.max(1, canvas.clientWidth)
      const h = Math.max(1, canvas.clientHeight)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const nextW = Math.round(w * dpr)
      const nextH = Math.round(h * dpr)
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW
        canvas.height = nextH
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.font = `${FONT_PX}px ${fontStack}`
        ctx.textBaseline = 'top'
        clearPaper(w, h)
      } else {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.font = `${FONT_PX}px ${fontStack}`
        ctx.textBaseline = 'top'
      }
      const cols = Math.max(1, Math.floor(w / COL_PX))
      drops.length = cols
      offsets.length = cols
      speeds.length = cols
      for (let i = 0; i < cols; i++) {
        if (drops[i] == null) drops[i] = Math.random() * (h / FONT_PX)
        if (offsets[i] == null) offsets[i] = i * 17
        if (speeds[i] == null) speeds[i] = 0.65 + (i % 5) * 0.12
      }
    }

    const paintedCols = () => {
      let n = 0
      for (let i = 0; i < drops.length; i++) {
        if (i % GHOST_COL_STEP === 0) n++
      }
      return n
    }

    const exhaust = () => {
      if (exhausted || disposed) return
      exhausted = true
      cancelAnimationFrame(raf)
      ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight)
      onExhaustedRef.current?.()
    }

    const drawFrame = (animate: boolean) => {
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (glyphCacheSource !== sourceRef.current) {
        glyphCacheSource = sourceRef.current
        glyphCache = readGlyphs(sourceRef.current)
      }
      const glyphs = glyphCache
      if (!glyphs.length) return
      if (!animate) {
        clearPaper(w, h)
        paintStatic(ctx, w, h, glyphs, ink, ghost)
        return
      }
      if (ghost) {
        ctx.clearRect(0, 0, w, h)
      } else {
        ctx.fillStyle = paper
        ctx.globalAlpha = TRAIL_ALPHA
        ctx.fillRect(0, 0, w, h)
        ctx.globalAlpha = 1
      }
      for (let i = 0; i < drops.length; i++) {
        if (ghost && i % GHOST_COL_STEP !== 0) {
          continue
        }
        const y = drops[i] ?? 0
        if (ghost) {
          paintGhostDrop(ctx, glyphs, i, y, offsets[i] ?? 0, ink, head)
        } else {
          const glyph = glyphs[(offsets[i]! + Math.floor(y)) % glyphs.length]!
          ctx.fillStyle = i % 7 === 0 ? head : ink
          ctx.fillText(glyph, i * COL_PX, y * FONT_PX)
        }
        const next = y + (speeds[i] ?? 1)
        const offScreen = next * FONT_PX > h
        if (ghost) {
          if (offScreen) {
            drops[i] = 0
            offsets[i] = (offsets[i] ?? 0) + 31
            ghostResets += 1
          } else {
            drops[i] = next
          }
        } else if (offScreen && Math.random() > RESET_CHANCE) {
          drops[i] = 0
          offsets[i] = (offsets[i] ?? 0) + 31
        } else {
          drops[i] = next
        }
      }
      if (
        ghost &&
        !persistRef.current &&
        ghostRainShouldExhaust({
          resets: ghostResets,
          quota: ghostRainResetQuota(paintedCols()),
          elapsedMs: performance.now() - ghostStartedAt,
        })
      ) {
        exhaust()
      }
    }

    const loop = () => {
      if (disposed || exhausted) return
      if (isHostUiHot()) {
        raf = requestAnimationFrame(loop)
        return
      }
      drawFrame(true)
      if (disposed || exhausted) return
      raf = requestAnimationFrame(loop)
    }

    const start = () => {
      cancelAnimationFrame(raf)
      if (exhausted) return
      resize()
      clearPaper(canvas.clientWidth, canvas.clientHeight)
      if (ghost && reduced.matches) {
        exhaust()
        return
      }
      if (reduced.matches) {
        drawFrame(false)
        return
      }
      raf = requestAnimationFrame(loop)
    }

    const onReduce = () => start()
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        cancelAnimationFrame(raf)
        return
      }
      start()
    }
    reduced.addEventListener('change', onReduce)
    document.addEventListener('visibilitychange', onVisibility)
    const ro = new ResizeObserver(() => {
      resize()
      if (reduced.matches) drawFrame(false)
    })
    ro.observe(canvas)
    start()

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      reduced.removeEventListener('change', onReduce)
      document.removeEventListener('visibilitychange', onVisibility)
      ro.disconnect()
    }
  }, [ghost, active])

  if (ghost) {
    return (
      <div className="studio-code-rain studio-code-rain--ghost" aria-hidden>
        <canvas ref={canvasRef} className="studio-code-rain-canvas" />
      </div>
    )
  }

  return (
    <div className="studio-code-rain" role="img" aria-label={label}>
      <canvas ref={canvasRef} className="studio-code-rain-canvas" aria-hidden />
    </div>
  )
}
