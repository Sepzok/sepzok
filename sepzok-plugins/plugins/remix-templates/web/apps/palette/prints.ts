export const prints = String.raw`
// Coastal print. Keep the composition intact when the user changes the caption or inks.
function coast({
  ctx,
  text: cliff,
  main: sea,
  alt: hills,
  warm: sky,
  pop: sun,
  paper,
  title,
  desc,
  rect,
  dot,
  line,
  path,
  type,
  serif,
}) {
  const light = tint(paper, '#fff6db', 0.7),
    dark = '#102638',
    letter = ink(sky)
  ctx.scale(2, 2)
  rect(0, 0, 360, 440, sky)
  type(desc, 22, 28, 11, letter, 650, 187, 'left', 'monospace')
  line(219, 28, 289, 28, letter)
  type('35° N', 305, 28, 11, letter, 550, 44)
  const chars = Array.from(title)
  if (chars.reduce((n, c) => n + (c.charCodeAt(0) > 127 ? 1 : 0.61), 0) > 12) {
    const cut = Math.ceil(chars.length / 2)
    type(chars.slice(0, cut).join(''), 19, 58, 26, letter, 700, 320, 'left', serif)
    type(chars.slice(cut).join(''), 19, 89, 26, letter, 700, 320, 'left', serif)
  } else type(title, 19, 77, 61, letter, 700, 320, 'left', serif)
  dot(244, 196, 73, sun)
  path('M304 155h56v4h-70zM201 174h-52l18 -3h56zM0 149h42l-11 -3H0ZM305 162h42l-7 2h-43Z', light + '88')
  path('M0 175L47 192L73 207L99 201L141 225L170 218L218 239L269 228L293 209L317 206L360 174V268H0', hills)
  path('M0 247L93 217L178 249L252 245L302 225L334 221L360 207V259H0', dark + '48')
  rect(0, 257, 360, 183, sea)
  line(0, 257, 360, 257, light, 2)
  for (let i = 0; i < 106; i++) {
    const y = 260 + ((i * 47) % 180),
      x = i % 3 ? (i * 137) % 360 : 233 + Math.sin(i) * (y - 210) * 0.38
    line(x, y, x + 4 + (i % 22), y, i % 3 ? light + '4a' : sun + 'e6', 1 + (i % 3))
  }
  path('M121 155q8 -1 12 5q2 -8 11 -10M149 138q5 0 8 4q3 -6 8 -6M109 133q6 1 9 5q2 -6 8 -7', null, dark, 2.3)
  path('M0 267Q101 251 164 306L199 329L109 352L45 414H0', light)
  path(
    'M0 215L41 230L63 224L110 241L125 281L158 294L172 316L191 324L138 332L115 353L57 369L23 394L0 387Z',
    cliff,
  )
  path('M0 226L74 244L81 292L103 315L27 342L0 364ZM110 245L118 298L158 316L125 280Z', dark + '73')
  ctx.save()
  ctx.translate(60, 155)
  path('M-9 80L-3 25H14L20 84Z', light, dark, 2)
  path('M-5 40L16 46L18 61L-7 55Z', sun)
  path('M-3 10H14V24H-3Z', light, dark, 2)
  path('M5 0V-8M-7 10L5 0L18 10ZM-7 24H18V28H-7Z', dark, dark, 2)
  path('M5 32v5M5 66v9M-10 23V18H21V23', null, dark, 2)
  path('M20 74H45V89H20Z', light, dark, 2)
  path('M16 74L26 64H40L49 74Z', sun, dark, 2)
  ctx.restore()
  ctx.save()
  ctx.translate(280, 311)
  path('M0 0H-29Q-7 -23 0 -58ZM5 -2V-43L21 -2Z', light, dark, 0.6)
  path('M-33 3H24L16 10H-25Z', dark)
  path('M-17 14H17M-10 18H6', null, light, 1)
  ctx.restore()
  path('M0 350L36 346L85 360L117 388L147 393L189 428L257 440H0', cliff)
  path('M0 365L51 374L81 405L158 440H0', dark + '66')
  path('M182 336l-37 3 -24 18 27 -15zM38 355l33 3 32 24 -35 -21zM0 262l30 6 -6 -5z', light + 'b3')
  path('M21 411q6 -7 12 0t12 0t12 0t12 0M21 417q6 -7 12 0t12 0t12 0t12 0', null, light, 2)
}

const lerp = (a, b, t) => a + (b - a) * t
const tau = Math.PI * 2,
  { sin, cos } = Math
function seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
function interpolatePoint(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
}
function cubic(a, b, c, d, t) {
  return interpolatePoint(
    interpolatePoint(interpolatePoint(a, b, t), interpolatePoint(b, c, t), t),
    interpolatePoint(interpolatePoint(b, c, t), interpolatePoint(c, d, t), t),
    t,
  )
}
function spline(data, t) {
  const s = Math.min(0.999999, Math.max(0, t)) * (data.length - 1),
    i = Math.floor(s),
    u = s - i
  const [a, b, c, d] = [
    data[Math.max(0, i - 1)],
    data[i],
    data[i + 1],
    data[Math.min(i + 2, data.length - 1)],
  ]
  return b.map(
    (v, j) =>
      v +
      (u / 2) * (c[j] - a[j] + u * (2 * a[j] - 5 * v + 4 * c[j] - d[j] + u * (3 * (v - c[j]) + d[j] - a[j]))),
  )
}
// A fixed seed keeps the ink, scales and surface grain in place when colors change.
function koiPrint(canvas, model, w = 900, h = 1200, quality = 1) {
  const ctx = canvas.getContext('2d', { alpha: false })
  canvas.width = Math.round(w * quality)
  canvas.height = Math.round(h * quality)
  ctx.scale(quality, quality)
  const mix = tint,
    luminance = lum
  const random = seeded(739),
    rand = (a, b) => lerp(a, b, random())
  const [water, leaf, red, gold, paper] = model.inks
  const night = '#091728',
    cotton = tint(model.base, '#fffaf0', 0.72),
    deep = mix(water, night, 0.57)
  const milk = mix(paper, cotton, 0.19),
    glow = mix(gold, paper, 0.43)
  const pearl = mix(milk, cotton, 0.49),
    shadow = mix(deep, night, 0.48)
  const wave = mix(leaf, paper, 0.31)
  const lightPool = luminance(water) > 0.36
  const edgeInk = lightPool ? deep : glow
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  function paint(c, o = 1) {
    ctx.fillStyle = c
    ctx.globalAlpha = o
    ctx.fill()
    ctx.globalAlpha = 1
  }
  function trace(c, b = 1, o = 1) {
    ctx.strokeStyle = c
    ctx.lineWidth = b
    ctx.globalAlpha = o
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  function path(ps) {
    ctx.beginPath()
    ctx.moveTo(...ps[0])
    for (let i = 1; i < ps.length; i++) ctx.lineTo(...ps[i])
  }
  function line(ps, c, b, o) {
    path(ps)
    trace(c, b, o)
  }
  function poly(ps, c, o = 1) {
    path(ps)
    ctx.closePath()
    paint(c, o)
  }
  function circle(x, y, r, c, o = 1) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, tau)
    paint(c, o)
  }
  function arc(x, y, r, a, b, c, width, opacity, ratio = 1) {
    ctx.beginPath()
    ctx.ellipse(x, y, r, r * ratio, 0, a, b)
    trace(c, width, opacity)
  }
  function gradient(x, y, X, Y, ...colors) {
    const g = ctx.createLinearGradient(x, y, X, Y)
    colors.forEach((z, i) => g.addColorStop(i / (colors.length - 1), z))
    return g
  }
  function star(x, y, r, c, o = 1) {
    ctx.beginPath()
    ctx.moveTo(x, y - r * 1.5)
    ctx.quadraticCurveTo(x + 1, y - 1, x + r, y)
    ctx.quadraticCurveTo(x + 1, y + 1, x, y + r * 1.5)
    ctx.quadraticCurveTo(x - 1, y + 1, x - r, y)
    ctx.quadraticCurveTo(x - 1, y - 1, x, y - r * 1.5)
    paint(c, o)
  }
  // The layout grows at the edges, keeping the moon round.
  const k = Math.min(1.065, h / 1170),
    oy = (h - 1200 * k) / 2
  ctx.fillStyle = gradient(
    0,
    0,
    w * 0.26,
    h,
    mix(water, night, 0.18),
    water,
    mix(water, leaf, 0.35),
    water,
    deep,
  )
  ctx.fillRect(0, 0, w, h)
  ctx.save()
  ctx.translate(450, oy)
  ctx.scale(k, k)
  ctx.translate(-450, 0)
  const moon = [543, 348, 254]
  // Curving, broken woodcut lines in the water.
  function current(x, y, r, n, rot, flatten) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    for (let i = 0; i < n; i++) {
      const rad = r + i * 7.5 + sin(i * 0.6) * 4
      arc(0, 0, rad, -Math.PI, Math.PI, wave, i % 8 === 0 ? 2 : 1.1, rand(0.09, 0.29), flatten)
    }
    ctx.restore()
  }
  current(852, 28, 201, 24, -0.2, 1)
  current(1, 710, 191, 19, 0.37, 1.2)
  current(812, 1142, 205, 21, 0.32, 1.18)
  current(137, 1349, 240, 34, -0.2, 1.1)
  current(-133, -172, 197, 31, -0.46, 0.75)
  const [mx, my, mr] = moon
  for (const r of [mr + 16, mr + 29, mr + 54])
    arc(mx, my, r, -2.76, -0.55, glow, 1.6, r === mr + 16 ? 0.66 : 0.34)
  circle(mx, my, mr, gradient(mx, my - mr, mx, my + mr, pearl, milk, mix(paper, gold, 0.67)))
  arc(mx, my, mr, 0, tau, milk, 2, 0.95)
  ctx.save()
  ctx.beginPath()
  ctx.arc(mx, my, mr, 0, tau)
  ctx.clip()
  for (let i = 0; i < 4100; i++) {
    const x = rand(mx - mr, mx + mr),
      y = rand(my - mr, my + mr)
    if (sin(y * 0.041 + x * 0.023) + cos(y * 0.029 - x * 0.043) + cos(y * 0.082) < 0.58) continue
    circle(x, y, rand(0.5, 3.6), gold, rand(0.05, 0.22))
  }
  ctx.restore()
  function streak(x, y, r, c, o) {
    ctx.beginPath()
    ctx.moveTo(x - r, y)
    ctx.bezierCurveTo(x - r * 0.24, y - 1, x - r * 0.24, y - 6, x, y - 5)
    ctx.bezierCurveTo(x + r * 0.12, y - 4, x + r * 0.4, y - 2, x + r, y)
    ctx.bezierCurveTo(x + r * 0.25, y + 1, x - r * 0.4, y + 6, x - r, y)
    paint(c, o)
  }
  for (const [x, y, b] of [
    [681, 210, 162],
    [756, 235, 192],
    [342, 282, 84],
    [806, 288, 112],
    [253, 293, 32],
    [565, 513, 220],
    [360, 554, 140],
    [408, 573, 118],
  ]) {
    streak(x, y, b, milk, 0.62)
    streak(x - 30, y + 11, b * 0.65, gold, 0.34)
  }
  for (let i = 0; i < 260; i++) {
    const x = rand(0, 900),
      y = rand(60, 1180)
    if (Math.hypot(x - mx, y - my) < mr || (x < 220 && y < 390)) continue
    const len = rand(3, 32) * (1 + 0.4 * sin(y * 0.03))
    line(
      [
        [x, y],
        [x + len, y - 0.6],
      ],
      i % 4 === 0 ? gold : wave,
      rand(0.7, 2.1),
      rand(0.1, 0.33),
    )
  }
  function rings(x, y, r) {
    for (const t of [0.42, 0.63, 1, 1.08, 1.45]) {
      arc(x, y, r * t, 0.2, 2.82, wave, 1.7, 0.52, 0.48)
      arc(x, y, r * t, 3.1, 5.92, wave, 1.3, 0.42, 0.48)
      arc(x, y, r * t, 1.6, 2.1, glow, 2.2, 0.57, 0.48)
    }
  }
  rings(370, 445, 105)
  rings(569, 782, 128)
  rings(795, 627, 58)
  rings(122, 997, 105)
  // Water lily pads. Each leaf has its own notch and fan of veins.
  function pad(x, y, r, a, d, flat = 0.78) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    ctx.scale(1, flat)
    let fill = mix(leaf, deep, d)
    const rim = (v) => {
      const u = r * (1 + sin(7 * v) * 0.018 + cos(13 * v) * 0.008 + 0.04 * cos(3 * v))
      return [u * cos(v), u * sin(v)]
    }
    const pts = [[r * 0.05, 0]]
    for (let i = 0; i <= 160; i++) pts.push(rim(0.16 + (i / 160) * (tau - 0.34)))
    ctx.save()
    ctx.translate(2, 12)
    poly(pts, shadow, 0.42)
    ctx.restore()
    poly(pts, gradient(-r, -r, r, r, mix(fill, gold, 0.19), fill, mix(fill, deep, 0.44)))
    trace(mix(fill, milk, 0.34), 1.8, 0.74)
    ctx.save()
    ctx.clip()
    for (let i = 0; i < 21; i++) {
      const v = 0.15 + i * 0.296,
        tip = rim(v),
        x0 = rand(-0.04, 0.12) * r
      ctx.beginPath()
      ctx.moveTo(r * 0.06, 0)
      ctx.quadraticCurveTo(tip[0] * 0.66 + x0, tip[1] * 0.55, tip[0], tip[1])
      trace(mix(milk, leaf, 0.55), i % 2 === 0 ? 1.8 : 0.95, 0.4)
      for (let j = 1; j < 5; j++) {
        let p = interpolatePoint([r * 0.06, 0], tip, j * 0.175),
          q = interpolatePoint([r * 0.06, 0], rim(v + 0.12), j * 0.175 + 0.16)
        line([p, q], milk, 0.94, 0.2)
      }
    }
    for (let i = 0; i < 170; i++) circle(rand(-r, r), rand(-r, r), rand(0.4, 2.2), milk, rand(0.05, 0.29))
    ctx.restore()
    circle(0.06 * r, 0, r * 0.033, glow, 0.87)
    ctx.restore()
  }
  pad(879, 8, 192, 1.96, 0.39)
  pad(777, 57, 105, 2.8, 0.09, 0.84)
  pad(915, 185, 131, 2.28, 0.12)
  pad(827, 308, 55, 1.79, 0.23)
  pad(92, 1154, 204, -1.1, 0.37)
  pad(-40, 946, 153, -0.12, 0.15)
  pad(216, 1008, 111, -0.36, 0.04)
  pad(68, 1049, 95, -0.72, 0.29)
  pad(307, 1210, 149, -1.66, 0.18)
  pad(890, 1086, 122, -2.8, 0.4)
  // A fin is a fan of curved rays. Each row describes one cubic from root to tip.
  function silk(rays, tint, base) {
    const strands = []
    for (let i = 0; i <= 44; i++) {
      const v = i / 44
      const c = spline(rays, v)
      const end = [c[6] + 2.8 * sin(i * 1.45), c[7] + 2.8 * cos(i * 1.47)]
      const row = []
      for (let j = 0; j <= 24; j++) row.push(cubic(c.slice(0, 2), c.slice(2, 4), c.slice(4, 6), end, j / 24))
      strands.push(row)
    }
    const [x, y] = strands[22][0],
      [u, v] = strands[22][24]
    const outline = [...strands[0], ...strands.map((a) => a[24]), ...strands[44].slice().reverse()]
    poly(outline, gradient(x, y, u, v, base, tint, mix(tint, milk, 0.7)), 0.82)
    trace(mix(tint, deep, 0.34), 2, 0.63)
    for (let i = 0; i < 45; i++) {
      line(strands[i], i % 2 === 0 ? pearl : mix(base, deep, 0.57), i % 4 === 0 ? 2.3 : 1.1, rand(0.2, 0.64))
    }
    line(strands[0], pearl, 3, 0.9)
    line(strands[44], glow, 2, 0.88)
  }
  function koi(spine, isRed, tail) {
    const body = isRed ? red : milk
    const edge = isRed ? mix(red, shadow, 0.44) : mix(gold, deep, 0.42)

    const finColor = isRed ? mix(red, gold, 0.45) : mix(milk, gold, 0.44)
    function at(t, q = 0) {
      const [x, y, r] = spline(spine, t)
      const [x1, y1] = spline(spine, t - 0.001),
        [x2, y2] = spline(spine, t + 0.001)
      const a = Math.atan2(y2 - y1, x2 - x1)
      return [x + q * r * sin(a), y - q * r * cos(a)]
    }
    const shape = []
    for (let i = 0; i <= 120; i++) shape.push(at(i / 120, 1))
    for (let i = 120; i >= 0; i--) shape.push(at(i / 120, -1))
    ctx.save()
    ctx.translate(4, 17)
    poly(shape, shadow, 0.47)
    ctx.restore()
    for (const rays of tail) silk(rays, finColor, body)
    for (const side of [-1, 1]) {
      for (const [t, size] of [
        [0.32, 0.91],
        [0.67, 0.48],
      ]) {
        const p = at(t, side * 0.74),
          c = at(t + 0.025, side * 0.74)
        const a = Math.atan2(c[1] - p[1], c[0] - p[0])
        ctx.save()
        ctx.translate(...p)
        ctx.rotate(a)
        ctx.scale(size * (isRed ? 0.83 : 1), -side * size * (isRed ? 0.82 : 1))
        silk(
          [
            [-21, 1, -32, 50, 5, 131, 91, 145],
            [-13, 0, -16, 60, 37, 134, 105, 140],
            [0, 0, 10, 64, 71, 127, 114, 117],
            [22, 0, 62, 76, 102, 83, 109, 79],
            [32, 0, 65, 38, 86, 59, 92, 49],
            [38, 0, 68, 34, 78, 31, 86, 26],
          ],
          finColor,
          baseTint(body),
        )
        ctx.restore()
      }
    }
    function baseTint(c) {
      return mix(c, gold, 0.32)
    }
    poly(shape, body)
    trace(edge, 2.3, 0.8)
    ctx.save()
    ctx.clip()
    function patch(t, q, len, b, c) {
      const a = rand(0, 6),
        ps = []
      for (let j = 0; j < 80; j++) {
        const theta = (tau * j) / 80,
          f = 1 + 0.115 * sin(theta * 4 + a) + 0.056 * sin(theta * 9 + a * 4) + 0.028 * cos(theta * 13)
        ps.push(at(t + len * f * cos(theta), q + b * f * sin(theta)))
      }
      poly(ps, c)
    }
    if (!isRed) {
      circle(...at(0.166, 0), 32, red)
      patch(0.182, 0.15, 0.062, 0.49, red)
      patch(0.356, 0.69, 0.085, 0.87, red)
      patch(0.438, -0.72, 0.072, 0.63, red)
      patch(0.536, 0.14, 0.098, 0.67, red)
      patch(0.74, -0.44, 0.074, 0.84, red)
      patch(0.831, 0.76, 0.078, 0.88, red)
      patch(0.94, -0.24, 0.042, 0.56, red)
      for (const [s, x] of [
        [0.31, -0.45],
        [0.476, 0.65],
        [0.655, 0.35],
        [0.76, 0.66],
        [0.86, -0.6],
      ]) {
        patch(s, x, 0.028, 0.29, deep)
        patch(s + 0.031, x - 0.25, 0.013, 0.16, deep)
      }
    } else {
      patch(0.192, 0.98, 0.077, 0.39, milk)
      patch(0.3, -0.83, 0.112, 0.5, milk)
      patch(0.43, 0.73, 0.086, 0.57, milk)
      patch(0.55, -0.74, 0.067, 0.66, milk)
      patch(0.715, 0.71, 0.083, 0.49, milk)
      patch(0.84, -0.55, 0.062, 0.74, milk)
      patch(0.932, 0.4, 0.053, 0.8, milk)
    }
    // Side shading follows the spine instead of the bounding box.
    for (let n = -35; n < 35; n++) {
      const q = n / 35,
        v = Math.abs(q)
      const a = [],
        b = []
      for (let j = 0; j <= 80; j++) {
        a.push(at(j / 80, q))
        b.push(at(j / 80, q + 0.031))
      }
      poly(
        [...a, ...b.reverse()],
        v > 0.56 ? shadow : pearl,
        v > 0.56 ? (v - 0.56) ** 1.65 * 1.1 : 0.15 * (0.56 - v),
      )
    }
    for (let row = 0; row < 26; row++) {
      const t = 0.308 + row * 0.025
      for (let j = -5; j < 5; j++) {
        const q = (j + (row % 2) * 0.5) * 0.234
        if (Math.abs(q) > 1.1) continue
        const lf = at(t, q - 0.114),
          rt = at(t, q + 0.114),
          mid = at(t + 0.028, q)
        ctx.beginPath()
        ctx.moveTo(...lf)
        ctx.quadraticCurveTo(...mid, ...rt)
        trace(edge, 1.8, rand(0.18, 0.47))
        ctx.beginPath()
        ctx.moveTo(...at(t - 0.002, q - 0.1))
        ctx.quadraticCurveTo(...at(t + 0.023, q), ...at(t - 0.002, q + 0.1))
        trace(pearl, 1.45, rand(0.2, 0.58))
        if (random() > 0.74) circle(...at(t + 0.006, q), 1.65, gold, 0.86)
      }
    }
    for (let i = 0; i < 510; i++) {
      const p = at(rand(0.045, 0.94), rand(-1, 1))
      circle(...p, rand(0.42, 1.9), random() > 0.49 ? pearl : edge, rand(0.08, 0.43))
    }
    ctx.restore()
    const ridge = [
      at(0.39, 0),
      at(0.48, -0.08),
      at(0.63, -0.1),
      at(0.76, 0.01),
      at(0.875, 0.035),
      at(0.74, 0.17),
      at(0.63, 0.16),
      at(0.5, 0.063),
    ]
    poly(ridge, mix(pearl, gold, 0.18), 0.47)
    trace(pearl, 1.8, 0.93)
    for (let i = 0; i < 15; i++) {
      const t = 0.44 + i * 0.023
      line([at(t, -0.036), at(t + 0.053, 0.138)], edge, 1.2, 0.38)
    }
    for (const side of [-1, 1]) {
      const eye = at(0.153, side * 0.89)
      circle(...eye, 10, shadow)
      circle(...eye, 8, glow)
      circle(...eye, 6, night)
      circle(eye[0] - 2, eye[1] - 1.5, 2.25, cotton)
      const gill = at(0.253, side * 0.94)
      ctx.beginPath()
      ctx.moveTo(...at(0.29, side * 0.42))
      ctx.quadraticCurveTo(...at(0.285, side * 0.91), ...gill)
      trace(edge, 2.5, 0.84)
      ctx.beginPath()
      ctx.moveTo(...at(0.282, side * 0.42))
      ctx.quadraticCurveTo(...at(0.274, side * 0.91), ...gill)
      trace(milk, 2.5, 0.7)
      const p = at(0.066, side * 0.75),
        b = at(0.115, side * 1.45),
        c = at(0.01, side * 2.8)
      ctx.beginPath()
      ctx.moveTo(...p)
      ctx.quadraticCurveTo(...c, ...b)
      trace(glow, 3.3, 0.94)
      circle(...at(0.071, side * 0.27), 2.8, edge, 0.88)
    }
    ctx.beginPath()
    ctx.moveTo(...at(0.03, -0.74))
    ctx.quadraticCurveTo(...at(0.057, 0), ...at(0.03, 0.74))
    trace(edge, 2.5, 0.93)
  }
  koi(
    [
      [315, 397, 4],
      [324, 380, 27],
      [351, 351, 52],
      [392, 326, 70],
      [450, 313, 78],
      [521, 316, 84],
      [588, 345, 80],
      [646, 397, 73],
      [684, 460, 61],
      [705, 531, 47],
      [706, 599, 31],
      [698, 657, 18],
    ],
    false,
    [
      [
        [681, 642, 670, 765, 505, 839, 543, 1055],
        [688, 642, 671, 794, 528, 846, 572, 1006],
        [693, 645, 688, 783, 583, 830, 605, 959],
        [698, 648, 688, 766, 615, 813, 634, 896],
        [702, 650, 682, 762, 683, 790, 664, 854],
        [709, 651, 691, 751, 694, 760, 689, 814],
      ],
      [
        [697, 642, 669, 775, 767, 849, 694, 945],
        [702, 645, 682, 774, 805, 887, 714, 987],
        [706, 643, 694, 762, 830, 817, 767, 915],
        [711, 643, 691, 774, 825, 768, 814, 854],
        [713, 646, 695, 744, 811, 775, 852, 822],
      ],
    ],
  )
  koi(
    [
      [501, 728, 5],
      [492, 745, 24],
      [471, 771, 42],
      [438, 798, 53],
      [393, 812, 63],
      [344, 813, 66],
      [288, 794, 64],
      [247, 752, 57],
      [225, 702, 43],
      [221, 654, 29],
      [228, 602, 16],
    ],
    true,
    [
      [
        [213, 618, 215, 520, 130, 539, 107, 394],
        [220, 617, 225, 520, 156, 473, 144, 412],
        [228, 619, 230, 506, 178, 450, 197, 419],
        [235, 616, 252, 531, 189, 488, 213, 462],
        [241, 615, 269, 535, 236, 484, 268, 448],
      ],
      [
        [213, 607, 209, 561, 104, 661, 21, 542],
        [217, 612, 185, 554, 85, 604, 30, 480],
        [226, 613, 187, 551, 98, 550, 57, 480],
        [231, 608, 191, 543, 127, 564, 98, 508],
        [235, 609, 197, 547, 175, 555, 153, 542],
      ],
    ],
  )
  function lotus(x, y, r, angle) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.scale(r / 100, r / 100)
    for (let i = 0; i < 15; i++) {
      const j = i < 8 ? (i * tau) / 8 : ((i - 8) * tau) / 7 + 0.31
      ctx.save()
      ctx.rotate(j)
      const size = i < 8 ? rand(89, 115) : rand(62, 84)
      ctx.beginPath()
      ctx.moveTo(0, 3)
      ctx.bezierCurveTo(-36, -17, -22, -size * 0.64, 0, -size)
      ctx.bezierCurveTo(10, -size * 0.74, 39, -size * 0.31, 0, 3)
      paint(gradient(0, 0, 0, -size, mix(red, paper, 0.6), milk, pearl))
      trace(glow, 1.7, 0.9)
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath()
        ctx.moveTo(0, -4)
        ctx.quadraticCurveTo(k * 11, -size * 0.5, 0, -size * 0.9)
        trace(red, 0.97, 0.28)
      }
      ctx.restore()
    }
    circle(0, 0, 17, gold)
    for (let i = 0; i < 23; i++) {
      const u = i * 2.4,
        r = rand(17, 33)
      line(
        [
          [0, 0],
          [cos(u) * r, sin(u) * r],
        ],
        gold,
        1.5,
        1,
      )
      circle(cos(u) * r, sin(u) * r, 3, mix(red, gold, 0.65))
    }
    ctx.restore()
  }
  lotus(117, 936, 83, -0.2)
  lotus(828, 174, 52, 0.4)
  for (const [x, y] of [
    [289, 425],
    [260, 462],
    [314, 455],
    [555, 708],
    [603, 696],
    [527, 672],
    [591, 652],
    [436, 962],
    [727, 301],
  ]) {
    const r = rand(4, 14)
    arc(x, y, r, 0, tau, milk, 1.8, 0.74)
    arc(x, y, r * 0.7, 3.6, 4.65, milk, 2.2, 0.85)
  }
  for (const [x, y, r] of [
    [356, 132, 11],
    [247, 371, 6],
    [506, 603, 13],
    [472, 627, 5],
    [377, 529, 7],
    [145, 710, 10],
    [164, 691, 5],
    [824, 733, 8],
    [82, 804, 7],
    [400, 1042, 10],
    [622, 1073, 6],
    [725, 108, 5],
    [482, 68, 6],
  ]) {
    star(x, y, r, edgeInk)
  }
  for (let i = 0; i < 410; i++) {
    const t = rand(0, tau),
      r = rand(352, 495),
      x = 444 + cos(t) * r,
      y = 602 + sin(t) * r * 1.26
    if (x < 254 && y < 393) continue
    const size = rand(0.8, 4)
    if (i % 4 === 0)
      poly(
        [
          [x - size, y],
          [x, y - size * 1.8],
          [x + size, y],
          [x, y + size],
        ],
        glow,
        rand(0.5, 0.96),
      )
    else circle(x, y, size * 0.67, glow, rand(0.3, 0.93))
  }
  ctx.restore()
  // A personal inscription set in vertical type and a small carved fish seal.
  const factor = k,
    left = 450 + (122 - 450) * k
  const titleInk = luminance(mix(water, night, 0.13)) > 0.2 ? night : mix(pearl, cotton, 0.7)
  const letters = Array.from(model.title),
    sig = Array.from(model.signature)
  const fs = Math.min(109, 215 / Math.max(1, letters.length)) * factor
  const top = oy + 75 * k
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = titleInk
  ctx.font = 'bold ' + fs + 'px "Songti SC", "Noto Serif CJK SC", SimSun, serif'
  letters.forEach((c, i) => ctx.fillText(c, left, top + fs * (0.54 + i * 1.1)))
  const stampY = top + fs * (letters.length * 1.1) + 12 * k
  ctx.save()
  ctx.translate(left - 24 * k, stampY)
  ctx.scale(0.95 * k, 0.95 * k)
  ctx.fillStyle = luminance(red) > 0.52 ? mix(red, night, 0.52) : red
  ctx.fillRect(0, 0, 52, 52)
  ctx.strokeStyle = cotton
  ctx.lineWidth = 2
  ctx.strokeRect(4, 4, 44, 44)
  ctx.beginPath()
  ctx.moveTo(12, 20)
  ctx.quadraticCurveTo(25, 7, 40, 31)
  ctx.quadraticCurveTo(23, 43, 12, 20)
  ctx.moveTo(12, 20)
  ctx.lineTo(10, 31)
  ctx.lineTo(22, 33)
  ctx.moveTo(39, 31)
  ctx.lineTo(42, 19)
  ctx.lineTo(30, 17)
  trace(cotton, 2.6)
  circle(20, 20, 2.4, cotton)
  circle(32, 31, 2.4, cotton)
  ctx.restore()
  if (sig.length) {
    const size = Math.min(27, 184 / sig.length) * factor
    ctx.font = '500 ' + size + 'px "Songti SC", "Noto Serif CJK SC", serif'
    ctx.fillStyle = titleInk
    const sx = left + fs * 0.64 + 29 * k
    sig.forEach((c, i) => ctx.fillText(c, sx, top + size * (0.89 + i * 1.35)))
    const y = top + size * (0.91 + sig.length * 1.35)
    line(
      [
        [sx, y],
        [sx, y + 45 * factor],
      ],
      titleInk,
      1.6,
      0.7,
    )
    star(sx, y + 57 * factor, 5.8, titleInk)
  }
  if (quality > 0.5) {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height),
      a = pixels.data
    for (let i = 0; i < a.length; i += 4) {
      const g = (random() + random() + random() - 1.5) * 15
      a[i] += g
      a[i + 1] += g
      a[i + 2] += g
    }
    ctx.putImageData(pixels, 0, 0)
  }
}
`
