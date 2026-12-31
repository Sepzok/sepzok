import type { T } from '../../base.ts'

export const layouts = (t: T) => String.raw`
function storefront({
  ctx,
  text,
  main,
  alt,
  warm,
  pop,
  paper,
  title,
  desc,
  light,
  sub,
  faint,
  gradient,
  rect,
  dot,
  ring,
  line,
  path,
  type,
  capsule,
  logo,
}) {
  logo(57, 46, 23, main)
  type('tono', 90, 46, 40, text, 800)
  type('${t('产品系列      品牌故事      服务支持', 'Products      About      Support')}', 360, 48, 21, text, 520)
  path('M798 33h36l4 31h-44z M808 36v-5a8 8 0 0 1 16 0v5', null, text, 3)
  rect(24, 91, 832, 462, light, 27)
  dot(683, 317, 170, alt)
  dot(807, 166, 27, warm)
  // Portable radio: chrome handle, grille, tuning window, selector and buttons.
  ctx.save()
  ctx.translate(628, 346)
  ctx.rotate(-0.125)
  ctx.shadowColor = '#15193438'
  ctx.shadowBlur = 27
  ctx.shadowOffsetY = 19
  rect(-165, -100, 334, 225, tint(main, text, 0.42), 37)
  ctx.shadowColor = 'transparent'
  path('M-128 -83V-126Q-128 -168 -86 -168H84Q124 -168 124 -128V-84', null, tint(text, '#000000', 0.24), 19)
  path('M-128 -83V-126Q-128 -168 -86 -168H84Q124 -168 124 -128V-84', null, tint(text, paper, 0.27), 10)
  rect(-92, -177, 181, 21, text, 9)
  for (let i = 0; i < 3; i++) rect(30 + i * 31, -119, 25, 20, i === 2 ? pop : warm, 6)
  rect(
    -169,
    -106,
    336,
    222,
    gradient(-105, -106, 54, 126, tint(main, paper, 0.19), main, tint(main, text, 0.16)),
    36,
  )
  rect(-158, -96, 313, 199, null, 28, '#ffffff50')
  dot(-55, 6, 87, tint(main, text, 0.54))
  dot(-55, 6, 83, main)
  for (let i = -10; i <= 10; i++)
    for (let j = -10; j <= 10; j++) {
      const x = i * 7.8 + (j % 2) * 3.9,
        y = j * 7.8
      if (x * x + y * y < 77 * 77) {
        dot(x - 55, y + 7, 2.45, '#ffffff50')
        dot(x - 55, y + 5.9, 2.55, tint(text, '#000000', 0.48))
      }
    }
  rect(47, -73, 88, 39, text, 9)
  rect(51, -69, 80, 30, warm, 6)
  for (let i = 0; i < 15; i++) line(56 + i * 5, -65, 56 + i * 5, i % 4 ? -58 : -53, text, 1.3)
  line(81, -68, 81, -41, pop, 3.4)
  dot(91, 25, 41, tint(main, text, 0.57))
  dot(91, 21, 40, gradient(59, -9, 124, 52, '#ffffff', warm))
  dot(91, 21, 32, tint(warm, paper, 0.25))
  line(91, 21, 104, 1, text, 4.5)
  type('tono', 91, 84, 20, ink(main), 800, 80, 'center')
  ctx.restore()
  type('T O N O    /    0 2', 65, 164, 21, main, 700, 330)
  const chars = Array.from(title.trim())
  const breaks = chars.map((c, i) => (c === ' ' ? i : 0)).filter(Boolean)
  const middle = Math.ceil(chars.length / 2)
  const split =
    chars.length <= 4
      ? 0
      : breaks.length
        ? breaks.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0]
        : middle
  if (split) {
    type(chars.slice(0, split).join(''), 62, 244, 79, text, 820, 352)
    type(chars.slice(split).join('').trim(), 62, 327, 79, text, 820, 352)
  } else type(title, 62, 280, 79, text, 820, 352)
  type(desc, 65, 395, 23, sub, 500, 349)
  capsule(64, 448, 204, 65, main, '${t('立即选购    ↗', 'Buy now    ↗')}', 24)
  type('¥ 399', 289, 483, 29, text, 700, 119)
  type('${t('选择外观', 'Color')}', 45, 605, 26, text, 680)
  ;[main, alt, warm, pop].forEach((c, i) => {
    dot(209 + i * 54, 605, 18, c)
    if (!i) ring(209, 605, 23, text, 2)
  })
  type('${t('无线音箱   /   S2', 'Speaker   /   S2')}', 830, 605, 22, sub, 500, 300, 'right')
  line(42, 647, 838, 647, faint, 2)
  ;['${t('360° 环绕声', '360° audio')}', '${t('18 小时续航', '18 h battery')}', '${t('蓝牙 5.3', 'Bluetooth 5.3')}'].forEach((v, i) => {
    dot(55 + i * 280, 687, 7, [main, pop, alt][i])
    type(v, 75 + i * 280, 687, 23, text, 550, 223)
  })
}
function mobile({
  ctx,
  text,
  main,
  alt,
  warm,
  pop,
  paper,
  light,
  sub,
  title,
  desc,
  gradient,
  rect,
  dot,
  line,
  ring,
  type,
  capsule,
  path,
  petal,
}) {
  rect(0, 0, 420, 309, light)
  dot(210, 159, 129, alt)
  dot(210, 159, 113, warm)
  // A ceramic cup seen from above, including latte art.
  ctx.save()
  ctx.translate(210, 159)
  ctx.rotate(0.37)
  ctx.shadowColor = '#26162740'
  ctx.shadowBlur = 18
  ctx.shadowOffsetY = 12
  dot(0, 0, 99, paper)
  ctx.shadowColor = 'transparent'
  rect(85, -16, 44, 31, paper, 13)
  dot(0, 0, 91, gradient(-60, -90, 65, 66, '#703519', '#bd6d33', '#8a431e'))
  ring(0, 0, 82, '#f1b77d', 2.6)
  ctx.rotate(-0.69)
  for (let i = 0; i < 7; i++) {
    const r = 61 - i * 5.5,
      y = 60 - i * 14
    for (const sign of [-1, 1]) {
      ctx.save()
      ctx.scale(sign, 1)
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(r * 0.8, y - 6, r * 1.21, y - 45, r * 0.94, y - 64 + i * 9)
      ctx.bezierCurveTo(r * 0.87, y - 65 + i * 9, r * 0.78, y - 26, 0, y - 10)
      ctx.fillStyle = '#fff1d0'
      ctx.fill()
      ctx.restore()
    }
  }
  path('M0 -23C-41 -44 -13 -67 0 -50C14 -67 39 -47 0 -23M0 -39Q-5 23 2 70Q5 25 0 -39', '#fff1d0')
  ctx.restore()
  petal(83, 217, 26, pop)
  dot(83, 217, 7, warm)
  petal(336, 96, 20, main)
  dot(336, 96, 5, paper)
  dot(35, 36, 19, paper)
  path('M39 29l-8 7 8 7', null, text, 2)
  dot(384, 36, 19, paper)
  type('···', 384, 36, 20, text, 700, 30, 'center')
  capsule(24, 260, 74, 26, main, '${t('本季新品', 'NEW')}', 12)
  rect(0, 297, 420, 379, paper, 25)
  type(title, 24, 338, 26, text, 750, 271)
  type('¥ 32', 395, 338, 25, main, 750, 90, 'right')
  type(desc, 24, 374, 15, sub, 450, 370)
  ;[
    ['${t('杯型', 'Size')}', '${t('中杯', 'Small')}', '${t('大杯', 'Medium')}', '${t('超大杯', 'Large')}'],
    ['${t('温度', 'Ice')}', '${t('热饮', 'Hot')}', '${t('少冰', 'Less ice')}', '${t('正常冰', 'Regular')}'],
  ].forEach(([label, ...items], i) => {
    const y = 417 + 83 * i
    type(label, 24, y, 16, text, 650)
    items.forEach((v, k) => {
      const selected = k === (i ? 0 : 1)
      rect(24 + 126 * k, y + 18, 118, 40, selected ? main : light, 11)
      type(v, 83 + k * 126, y + 39, 15, selected ? ink(main) : text, 560, 100, 'center')
    })
  })
  line(22, 581, 398, 581, light, 2)
  rect(23, 602, 116, 49, light, 24)
  type('−    1    +', 81, 628, 19, text, 600, 103, 'center')
  capsule(151, 602, 246, 49, main, '${t('加入购物车    ¥32', 'Add to cart    ¥32')}', 17)
}
function dashboard({
  ctx,
  text,
  main,
  alt,
  warm,
  pop,
  paper,
  title,
  desc,
  sub,
  light,
  faint,
  rect,
  dot,
  line,
  path,
  type,
  capsule,
  gradient,
}) {
  rect(0, 0, 920, 768, tint(paper, main, 0.055))
  type(title, 37, 57, 39, text, 720, 510)
  rect(667, 30, 220, 54, paper, 13)
  type(desc, 688, 58, 22, text, 560, 143)
  type('⌄', 850, 54, 24, text, 620)
  ;[
    ['${t('成交金额', 'Revenue')}', '¥ 86,420', '+ 18.6%'],
    ['${t('订单数', 'Orders')}', '1,284', '+ 12.4%'],
    ['${t('转化率', 'Conversion')}', '6.38%', '+ 0.8%'],
  ].forEach(([key, val, rate], i) => {
    const x = 34 + i * 290,
      c = i ? text : ink(main)
    rect(x, 112, 273, 158, i ? paper : main, 20)
    type(key, x + 22, 151, 23, c, 500)
    type(val, x + 21, 202, 40, c, 740, 240)
    type(rate, x + 22, 243, 21, i ? main : c, 570)
  })
  rect(34, 291, 852, 306, paper, 21)
  type('${t('销售趋势', 'Sales trend')}', 61, 336, 28, text, 700)
  dot(629, 336, 7, main)
  type('${t('本周', 'This week')}', 645, 336, 20)
  dot(746, 336, 7, alt)
  type('${t('上周', 'Last week')}', 762, 336, 20)
  for (let j = 0; j < 4; j++) {
    const y = 387 + j * 54
    line(129, y, 852, y, faint, 1.2)
    type(['${t('3万', '30k')}', '${t('2万', '20k')}', '${t('1万', '10k')}', '0'][j], 103, y, 19, sub, 500, 55, 'right')
  }
  const curve =
    'M131 511 C198 480 213 428 250 450S333 500 370 473S444 375 490 407S560 493 610 451S675 405 730 421S816 408 851 381'
  path(curve + 'V549H131Z', gradient(0, 390, 0, 549, tint(main, paper, 0.65), paper))
  path('M131 530Q205 513 250 495T370 503T490 491T610 474T730 461T851 489', null, alt, 5)
  path(curve, null, main, 6)
  ;[511, 450, 473, 407, 451, 421, 381].forEach((y, i) => {
    dot(131 + i * 120, y, 7, main)
    dot(131 + i * 120, y, 3, paper)
    type(
      ['${t('周一', 'Mon')}', '${t('周二', 'Tue')}', '${t('周三', 'Wed')}', '${t('周四', 'Thu')}', '${t('周五', 'Fri')}', '${t('周六', 'Sat')}', '${t('周日', 'Sun')}'][i],
      131 + i * 120,
      573,
      18,
      sub,
      500,
      80,
      'center',
    )
  })
  rect(34, 618, 852, 122, paper, 20)
  type('${t('订单来源', 'Channels')}', 61, 658, 26, text, 700)
  ;['${t('自然访问  52%', 'Direct  52%')}', '${t('推荐  30%', 'Referral  30%')}', '${t('广告  18%', 'Ads  18%')}'].forEach((v, i) => {
    dot(333 + i * 193, 658, 7, [main, pop, warm][i])
    type(v, 349 + i * 193, 658, 20, text, 500, 159)
  })
  rect(62, 696, 794, 17, warm, 8)
  rect(62, 696, 651, 17, pop, 8)
  rect(62, 696, 413, 17, main, 8)
}
function poster({ ctx, text, main, alt, warm, pop, paper, title, desc, rect, dot, line, type, petal, ring }) {
  rect(0, 0, 660, 850, main)
  const out = ink(main)
  type('E C H O    F E S T', 33, 43, 22, out, 690)
  type('08 / 16 — 17', 625, 43, 24, out, 690, 264, 'right')
  line(34, 79, 626, 79, out, 2)
  type(title, 27, 156, 108, out, 850, 606)
  type('SOUND      IN      MOTION', 38, 245, 24, out, 670, 510)
  petal(593, 246, 29, warm, 12)
  ctx.save()
  rect(0, 281, 660, 417, main)
  ctx.clip()
  dot(178, 441, 218, pop)
  ctx.save()
  ctx.translate(382, 501)
  ctx.rotate(0.44)
  ctx.scale(1, 0.75)
  for (let j = 0; j < 26; j++) {
    const v = j / 25,
      r = 272 - j * 8.3
    dot(-125 + v * 286, -33 + v * 46, r, j % 2 === 0 ? text : alt)
  }
  ctx.restore()
  petal(137, 596, 106, warm, 13)
  dot(137, 596, 32, main)
  dot(519, 575, 35, pop)
  ctx.restore()
  rect(0, 698, 660, 152, warm)
  type(desc, 34, 746, 34, text, 740, 590)
  type('OPEN  15:00      LIVE  17:30', 35, 804, 23, text, 700, 510)
  type('↗', 616, 800, 57, text, 600, 64, 'right')
}
function magazine({
  ctx,
  text,
  main,
  alt,
  warm,
  pop,
  paper,
  title,
  desc,
  sub,
  serif,
  rect,
  dot,
  line,
  path,
  type,
}) {
  type('STILL', 34, 46, 40, text, 700, 230, 'left', serif)
  type('${t('居住与建筑    /    12', 'Living    /    12')}', 665, 47, 19, text, 550, 315, 'right')
  line(34, 76, 666, 76, text, 2)
  ctx.save()
  rect(34, 103, 632, 383, alt)
  ctx.clip()
  dot(473, 224, 84, warm)
  rect(34, 349, 632, 137, main)
  path('M34 213L218 104L377 170V503H34Z', warm)
  path('M34 213L218 104V485H34Z', pop)
  path('M87 487V312A45 56 0 0 1 177 312V487Z', text)
  path('M218 485L377 282V485Z', main)
  for (let j = 0; j < 8; j++) {
    const x = 204 + j * 35,
      y = 460 - j * 19
    rect(x, y, 126, 21, paper)
    rect(x, y + 6, 126, 15, main)
  }
  path('M500 500V316A95 95 0 0 1 690 316V500Z', paper)
  path('M542 500V345A63 79 0 0 1 668 345V500Z', text)
  path('M542 419L658 357V500H542Z', pop)
  ctx.restore()
  type('01   /   SPACE', 35, 527, 21, main, 640)
  type(title, 30, 605, 76, text, 600, 635, 'left', serif)
  type(desc, 35, 676, 27, sub, 500, 629, 'left', serif)
  line(34, 715, 666, 715, text, 1.6)
  ;[
    ['${t('午后，太阳越过屋脊，', 'The afternoon sun')}', '${t('一束斜光从拱门穿过，', 'filters through an arch')}', '${t('在台阶上缓缓移动。', 'and moves downstairs.')}'],
    ['${t('远处的海水映着天光，', 'The sea mirrors the sky.')}', '${t('屋里的人拉开窗帘，', 'Someone draws the')}', '${t('让风吹进来。', 'curtains to let air in.')}'],
  ].forEach((col, i) => {
    col.forEach((str, k) => type(str, 35 + 324 * i, 752 + k * 40, 23, text, 450, 302, 'left', serif))
  })
}
function business({
  ctx,
  text,
  main,
  alt,
  warm,
  pop,
  paper,
  title,
  desc,
  light,
  sub,
  rect,
  dot,
  ring,
  line,
  type,
  logo,
}) {
  rect(0, 0, 690, 842, '#e6e5e3')
  function card(y, c) {
    ctx.save()
    ctx.shadowColor = '#00000029'
    ctx.shadowOffsetY = 8
    ctx.shadowBlur = 18
    rect(25, y, 640, 383, c, 4)
    ctx.restore()
  }
  card(25, main)
  ctx.save()
  rect(25, 25, 640, 383, main)
  ctx.clip()
  for (let i = 0; i < 12; i++) {
    const x = 420 + i * 22
    ring(x, 221, 137, alt, 11, Math.PI * 0.5, Math.PI * 1.5)
    ring(x, 221, 75, warm, 11, -Math.PI * 0.5, Math.PI * 0.5)
  }
  ctx.restore()
  const color = ink(main)
  logo(89, 98, 33, color)
  type(title, 59, 294, 48, color, 700, 265)
  type('S P A C E   S T U D I O', 62, 353, 17, color, 630, 260)
  card(434, paper)
  logo(85, 508, 28, main)
  type(title, 132, 509, 29, text, 700, 460)
  line(61, 573, 626, 573, text, 1.7)
  type(desc, 60, 628, 33, text, 630, 554)
  type('hello@space.example', 61, 727, 24, text, 550)
  type('${t('上海市 · 静安区', 'Jingan · Shanghai')}', 61, 769, 23, sub, 500)
  dot(563, 745, 30, main)
  dot(591, 745, 30, pop)
}
function menu({
  ctx,
  text,
  main,
  alt,
  warm,
  pop,
  paper,
  title,
  desc,
  light,
  serif,
  rect,
  dot,
  line,
  type,
  petal,
  path,
}) {
  rect(0, 0, 660, 850, tint(warm, paper, 0.79))
  rect(19, 19, 622, 812, null, 1, main)
  type('SEASONAL     •     TABLE', 330, 68, 21, main, 650, 465, 'center', serif)
  type(title, 330, 142, 77, text, 690, 489, 'center', serif)
  type(desc, 330, 213, 24, text, 500, 490, 'center')
  line(54, 258, 606, 258, main, 2.2)
  petal(73, 137, 28, pop)
  dot(73, 137, 8, warm)
  petal(587, 137, 28, pop)
  dot(587, 137, 8, warm)
  ;[
    ['${t('01    /    前菜', '01    /    Starters')}', '${t('炭烤杏鲍菇与松子', 'Grilled mushrooms')}', '${t('柚香番茄沙拉', 'Citrus tomato salad')}', '32', '38'],
    ['${t('02    /    主菜', '02    /    Mains')}', '${t('迷迭香烤春鸡', 'Rosemary chicken')}', '${t('野菌时蔬烩饭', 'Wild mushroom risotto')}', '88', '68'],
    ['${t('03    /    甜品', '03    /    Desserts')}', '${t('桂花米布丁', 'Rice pudding')}', '${t('柠檬芝士蛋糕', 'Lemon cheesecake')}', '26', '36'],
  ].forEach(([name, a, b, pa, pb], i) => {
    const y = 301 + 153 * i
    type(name, 54, y, 24, main, 660)
    ;[a, b].forEach((v, j) => {
      const top = y + 46 + j * 47
      type(v, 54, top, 27, text, 550, 314, 'left', serif)
      for (let k = 0; k < 13; k++) dot(349 + k * 13, top + 5, 1.55, main)
      type('¥ ' + [pa, pb][j], 606, top, 27, text, 550, 90, 'right', serif)
    })
  })
  rect(20, 751, 620, 79, main)
  type('${t('11:30  —  14:00     /     每周一店休', '11:30  —  14:00     /     Closed Mondays')}', 330, 791, 22, ink(main), 600, 510, 'center')
}
function slides({
  ctx,
  text,
  main,
  alt,
  warm,
  pop,
  paper,
  title,
  desc,
  sub,
  faint,
  light,
  rect,
  dot,
  ring,
  line,
  type,
  logo,
}) {
  rect(0, 0, 1120, 630, paper)
  logo(84, 62, 22, main)
  type('MOBILITY   /   06', 125, 65, 23, text, 680)
  type(desc, 1050, 65, 24, sub, 540, 535, 'right')
  line(62, 111, 1058, 111, faint, 2)
  type(title, 60, 194, 63, text, 760, 572)
  type('64%', 59, 327, 119, main, 740, 450)
  type('${t('公共交通成为首选', 'Transit leads the way')}', 65, 422, 37, text, 660, 517)
  type('${t('地铁与公交合计占比，较上年增加 8 个百分点。', 'Bus and rail rose 8 points year over year.')}', 65, 483, 25, sub, 500, 555)
  let start = -Math.PI / 2
  ctx.lineCap = 'butt'
  ;[0.64, 0.19, 0.11, 0.06].forEach((part, i) => {
    const end = start + Math.PI * 2 * part
    ring(851, 324, 139, [main, alt, pop, warm][i], 80, start + 0.014, end - 0.014)
    start = end
  })
  type('${t('出行占比', 'Travel')}', 851, 325, 30, text, 650, 160, 'center')
  ;['${t('公共交通', 'Transit')}', '${t('私家车', 'Car')}', '${t('步行', 'Walk')}', '${t('其他', 'Other')}'].forEach((label, i) => {
    const x = [634, 771, 886, 983][i]
    dot(x, 560, 10, [main, alt, pop, warm][i])
    type(label, x + 19, 561, 22, text, 500, 105)
  })
  type('${t('示例数据   /   n = 1,200', 'Sample data   /   n = 1,200')}', 65, 560, 21, sub)
}
`
