import type { T } from '../../base.ts'

export const scenes = (t: T) => String.raw`
// Layout samples use the same named inks. Drawing units are independent of the viewport.
const layouts = [
  ['${t('商品网页', 'Storefront')}', 880, 730, '${t('让声音有颜色', 'Color your sound')}', '${t('无线蓝牙音箱  /  便携系列 02', 'Portable speaker  /  Series 02')}', storefront],
  ['${t('手机点单', 'Mobile order')}', 420, 676, '${t('桂花燕麦拿铁', 'Oat milk latte')}', '${t('浅烘咖啡豆 · 桂花蜜 · 燕麦奶', 'Light roast · Honey · Oat milk')}', mobile],
  ['${t('数据看板', 'Dashboard')}', 920, 768, '${t('经营概览', 'Sales overview')}', '${t('过去 7 天', 'Last 7 days')}', dashboard],
  ['${t('活动海报', 'Event poster')}', 660, 850, '${t('回声音乐节', 'Echo Fest')}', '${t('城市草坪 · 夏夜特别场', 'City Park · Summer nights')}', poster],
  ['${t('杂志内页', 'Magazine')}', 700, 882, '${t('光落在墙上', 'Walls of light')}', '${t('在海边，重新认识建筑与日光。', 'Sunlight shapes a home by the sea.')}', magazine],
  ['${t('双面名片', 'Cards')}', 690, 842, '${t('序间设计', 'Space Studio')}', '${t('林然  /  视觉设计师', 'Ran Lin  /  Visual Designer')}', business],
  ['${t('餐厅菜单', 'Menu')}', 660, 850, '${t('山间小馆', 'The Grove')}', '${t('当季食单  /  午间供应', 'Seasonal lunch menu')}', menu],
  ['${t('演示文稿', 'Slides')}', 1120, 630, '${t('城市出行趋势', 'Urban mobility')}', '${t('年度观察  /  通勤方式', 'Annual report  /  Commutes')}', slides],
  ['${t('海岸明信片', 'Postcard')}', 720, 880, '${t('海风来信', 'Sea Breeze')}', 'COASTAL SERIES', coast],
  ['${t('锦鲤画笺', 'Koi print')}', 900, 1200, '${t('浮光', 'GLOW')}', '${t('仲夏夜', 'SUMMER')}', koiPrint],
]
const uses = ['${t('正文', 'Text')}', '${t('主色', 'Main')}', '${t('辅色', 'Second')}', '${t('衬色', 'Warm')}', '${t('强调', 'Accent')}', '${t('底色', 'Paper')}']
const naturalRoles = {
  8: ['${t('近岸', 'Cliff')}', '${t('海水', 'Sea')}', '${t('远山', 'Hills')}', '${t('天空', 'Sky')}', '${t('落日', 'Sun')}', '${t('浪花', 'Foam')}'],
  9: ['${t('池水', 'Pond')}', '${t('荷叶', 'Leaf')}', '${t('月光', 'Moon')}', '${t('金纹', 'Gold')}', '${t('锦鲤', 'Koi')}', '${t('纸色', 'Paper')}'],
}
const roleLabels = () => naturalRoles[layoutIndex] ?? uses
// Five indices keep the background automatic. A sixth pins a paper color chosen in Roles.
function editableRoles(s) {
  const count = s.roles?.[5] == null ? 5 : 6
  return uses.slice(0, count).map((_, i) => {
    const k = s.roles?.[i]
    return Number.isInteger(k) && k >= -2 && k < s.colors.length ? k : i % s.colors.length
  })
}
function roleMap(s) {
  const roles = editableRoles(s)
  if (roles.length === 5) {
    const text = roles[0]
    const color = text === -1 ? '#FFFFFF' : text === -2 ? '#000000' : s.colors[text]
    roles.push(ink(color) === '#FFFFFF' ? -1 : -2)
  }
  return roles
}
function words(i, s = state) {
  return [0, 1].map((j) => (typeof s.words?.[i]?.[j] === 'string' ? s.words[i][j] : layouts[i][j + 3]))
}
function paletteFor(s) {
  return roleMap(s).map((i) => (i === -1 ? '#FFFFFF' : i === -2 ? '#000000' : s.colors[i]))
}
function tint(a, b, t) {
  const end = rgb(b)
  return hex(rgb(a).map((v, i) => v + (end[i] - v) * t))
}
function renderLayout(canvas, index, s = state, scale = 1.5) {
  const [name, W, H, , , paint] = layouts[index],
    ctx = canvas.getContext('2d')
  canvas.width = Math.round(W * scale)
  canvas.height = Math.round(H * scale)
  canvas.setAttribute('aria-label', name + ' · ' + words(index, s)[0])
  ctx.scale(canvas.width / W, canvas.height / H)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const [text, main, alt, warm, pop, paper] = paletteFor(s)
  const [title, desc] = words(index, s)
  if (paint === koiPrint) {
    koiPrint(canvas, { title, signature: desc, inks: [text, main, pop, warm, alt], base: paper }, W, H, scale)
    return canvas
  }
  const light = tint(paper, main, 0.085),
    faint = tint(paper, text, 0.15),
    sub = tint(text, paper, 0.24)
  const sans = '"Helvetica Neue","PingFang SC","Microsoft YaHei",Arial,sans-serif'
  const serif = 'Georgia,"Songti SC","Noto Serif CJK SC",serif'
  function gradient(x, y, x1, y1, ...colors) {
    const g = ctx.createLinearGradient(x, y, x1, y1)
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c))
    return g
  }
  function fill(c) {
    ctx.fillStyle = c
    ctx.fill()
  }
  function stroke(c, b = 1) {
    ctx.strokeStyle = c
    ctx.lineWidth = b
    ctx.stroke()
  }
  function rect(x, y, w, h, c, r = 0, outline = null) {
    r = Math.min(r, h / 2, w / 2)
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
    if (c) fill(c)
    if (outline) stroke(outline, 1.5)
  }
  function dot(x, y, r, c, ry = r) {
    ctx.beginPath()
    ctx.ellipse(x, y, r, ry, 0, 0, Math.PI * 2)
    fill(c)
  }
  function ring(x, y, r, c, b = 1, start = 0, end = 2 * Math.PI) {
    ctx.beginPath()
    ctx.arc(x, y, r, start, end)
    stroke(c, b)
  }
  function line(x, y, a, b, c = text, n = 1) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(a, b)
    stroke(c, n)
  }
  function path(d, c, outline, n = 1) {
    const p = new Path2D(d)
    if (c) {
      ctx.fillStyle = c
      ctx.fill(p)
    }
    if (outline) {
      ctx.strokeStyle = outline
      ctx.lineWidth = n
      ctx.stroke(p)
    }
  }
  function type(v, x, y, size, color = text, weight = 500, width = W - x, align = 'left', font = sans) {
    ctx.font = weight + ' ' + size + 'px ' + font
    const length = ctx.measureText(v).width
    if (length > width) ctx.font = weight + ' ' + (size * width) / length + 'px ' + font
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    ctx.fillText(v, x, y)
  }
  function capsule(x, y, w, h, c, label, size = 20, fg = ink(c)) {
    rect(x, y, w, h, c, h / 2)
    type(label, x + w / 2, y + h / 2 + 1, size, fg, 650, w - 18, 'center')
  }
  function logo(x, y, r, c) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-0.55)
    for (let i = -1; i <= 1; i++)
      rect(r * i * 0.63 - r * 0.235, -r * (i ? 0.65 : 1), r * 0.47, r * (i ? 1.3 : 2), c, r / 4)
    ctx.restore()
  }
  function petal(x, y, r, c, count = 9) {
    ctx.save()
    ctx.translate(x, y)
    for (let i = 0; i < count; i++) {
      ctx.rotate((2 * Math.PI) / count)
      dot(0, r * 0.47, r * 0.24, c, r * 0.53)
    }
    ctx.restore()
  }
  rect(0, 0, W, H, paper)
  paint({
    ctx,
    W,
    H,
    text,
    main,
    alt,
    warm,
    pop,
    paper,
    title,
    desc,
    light,
    faint,
    sub,
    sans,
    serif,
    gradient,
    rect,
    dot,
    ring,
    line,
    path,
    type,
    capsule,
    logo,
    petal,
    stroke,
    fill,
  })
  return canvas
}
`
