export type SampledReference = {
  local: string
  shadow: string
  light: string
  lightAngle: number
}

export function scaleRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number; rgba: Uint8ClampedArray } {
  const edge = Math.max(width, height)
  if (edge <= maxEdge) return { width, height, rgba: new Uint8ClampedArray(src) }
  const scale = maxEdge / edge
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  const rgba = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const sx = Math.min(width - 1, Math.floor((x + 0.5) * (width / w)))
      const sy = Math.min(height - 1, Math.floor((y + 0.5) * (height / h)))
      const si = (sy * width + sx) * 4
      const di = (y * w + x) * 4
      rgba[di] = src[si]!
      rgba[di + 1] = src[si + 1]!
      rgba[di + 2] = src[si + 2]!
      rgba[di + 3] = src[si + 3]!
    }
  }
  return { width: w, height: h, rgba }
}

export function sampleReference(rgba: Uint8ClampedArray, width: number, height: number): SampledReference {
  const scaled = scaleRgba(rgba, width, height, 64)
  const pixels: Array<{ r: number; g: number; b: number; luma: number; x: number; y: number }> = []
  for (let y = 0; y < scaled.height; y += 1) {
    for (let x = 0; x < scaled.width; x += 1) {
      const i = (y * scaled.width + x) * 4
      if (scaled.rgba[i + 3]! < 24) continue
      const r = scaled.rgba[i]!
      const g = scaled.rgba[i + 1]!
      const b = scaled.rgba[i + 2]!
      pixels.push({ r, g, b, luma: (r * 3 + g * 6 + b) / 10, x, y })
    }
  }
  if (pixels.length < 24) throw new Error('参考图太小')
  pixels.sort((a, b) => a.luma - b.luma)
  const third = Math.max(1, Math.floor(pixels.length / 3))
  const dark = pixels.slice(0, third)
  const mid = pixels.slice(third, third * 2)
  const lit = pixels.slice(third * 2)
  const shadowC = meanColor(dark)
  const localC = meanColor(mid)
  const lightC = meanColor(lit)
  const darkPt = meanPoint(dark)
  const lightPt = meanPoint(lit)
  const lightAngle = (Math.atan2(lightPt.y - darkPt.y, lightPt.x - darkPt.x) * 180) / Math.PI
  return {
    local: hexOf(localC),
    shadow: hexOf(shadowC),
    light: hexOf(lightC),
    lightAngle,
  }
}

function meanColor(rows: Array<{ r: number; g: number; b: number }>) {
  let r = 0
  let g = 0
  let b = 0
  for (const row of rows) {
    r += row.r
    g += row.g
    b += row.b
  }
  const n = rows.length || 1
  return { r: r / n, g: g / n, b: b / n }
}

function meanPoint(rows: Array<{ x: number; y: number }>) {
  let x = 0
  let y = 0
  for (const row of rows) {
    x += row.x
    y += row.y
  }
  const n = rows.length || 1
  return { x: x / n, y: y / n }
}

function hexOf(c: { r: number; g: number; b: number }): string {
  return `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`
}

function hex2(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
}
