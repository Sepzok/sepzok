// Offline artwork for the template plugin. Coordinates are in a 100 × 100 plate.
function wordmark(index, lang, plate, compact) {
  const zh = lang === 'zh-CN',
    W = '#ffffff',
    D = '#132138',
    A = '#ffe688',
    sky = '#9cf4ff',
    ink = [5, 17, 19].includes(index) ? D : W;
  const fonts = {
    heavy: 'PingFang SC',
    round: 'Wawati SC',
    ink: 'Weibei SC',
    pen: 'Hannotate SC',
    brush: 'Xingkai SC',
    kai: 'Kaiti SC',
    serif: 'Songti SC',
    wide: 'Lantinghei SC',
    g: 'Avenir Next',
    n: 'DIN Condensed',
    sports: 'Impact',
    roman: 'Georgia',
    italic: 'Trebuchet MS',
    book: 'Baskerville',
    marker: 'Chalkboard SE',
    sign: 'Brush Script MT',
    bold: 'Arial Black',
    bubble: 'Arial Rounded MT Bold',
    modern: 'Futura',
    slab: 'Rockwell',
    din: 'DIN Alternate'
  };
  const fill = (d, c = ink, o = 1) => '<path d="' + d + '" fill="' + c + '" opacity="' + o + '"/>';
  const line = (d, w = 4, c = ink, o = 1, ext = '') => '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" opacity="' + o + '" ' + ext + '/>';
  const dot = (x, y, r, c = ink, o = 1) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '" opacity="' + o + '"/>';
  const box = (x, y, w, h, r, c = ink, o = 1) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '" fill="' + c + '" opacity="' + o + '"/>';
  const at = (angle, markup, x = 50, y = 50) => '<g transform="rotate(' + angle + ' ' + x + ' ' + y + ')">' + markup + '</g>';
  const star = (x, y, r, c = W) => '<g transform="translate(' + x + ' ' + y + ') scale(' + r / 10 + ')">' + fill('M0 -10Q1.3 -1.4 10 0Q1.2 1.4 0 10Q-1.2 1.4 -10 0Q-1.2 -1.4 0 -10', c) + '</g>';
  const txt = (s, x, y, w, h, f = zh ? 'heavy' : 'bold', color = ink, b = 0, ls = 0, ital = false) => {
    if (compact && !['¥', '$'].includes(s)) {
      // Make the name a small detail. Keep shorter lines legible on cards and calendars.
      const target = zh ? (s.length >= 3 ? .60 : .54) : (s.length >= 6 ? .62 : .56);
      const scale = Math.max(target, Math.min(.70, (zh ? 18 : 15) / h));
      x += w * (1 - scale) / 2;
      y += h * (1 - scale) / 2;
      w *= scale;
      h *= scale;
    }
    return '<text font-family="\'' + fonts[f] + '\',\'PingFang SC\',sans-serif" font-size="100" font-weight="' + (f === 'heavy' ? 600 : f === 'g' ? 800 : f === 'sign' ? 400 : 700) + '" ' + (ital ? 'font-style="italic"' : '') + ' fill="' + color + '" stroke="' + color + '" stroke-width="' + b + '" paint-order="stroke" letter-spacing="' + ls + '" data-fit="' + [x, y, w, h].join(' ') + '">' + s + '</text>';
  };
  const zip = (cn, en) => zh ? cn : en;
  let s = '';
  switch (index) {
    case 0:
      // dial
      s = line('M18 38a34 34 0 0 1 64 0', 5.4, W, .9);
      for (let a = -60; a <= 60; a += 30) s += at(a, line('M50 18v5', 3.2), 50, 51);
      s += fill('M46 39 66 19 54 43Z', A) + dot(50, 40, 4.7, A);
      s += zip(txt('专注', 14, 51, 72, 33, 'wide', W, 4), txt('FOCUS', 13, 52, 74, 29, 'n', W, 2, 1));
      break;
    case 1:
      // water
      s = fill('M0 75Q19 64 43 73T100 69V100H0Z', sky, .52) + fill('M0 83Q35 69 58 80T100 78V100H0Z', W, .41);
      s += fill('M52 8c-2 5-11 14-11 20a11 11 0 1 0 22 0C63 22 55 15 52 8Z', W) +
        line('M46 28q0 4 4 5', 2.8, plate) +
        dot(70, 18, 3.8, sky);
      s += zip(txt('喝水', 14, 39, 72, 30, 'heavy', W, 2, -1), txt('Hydrate', 7, 41, 86, 28, 'bubble', W, 0, -2));
      break;
    case 2:
      // Bound planner with three progress marks
      s = box(9, 18, 82, 68, 11, '#fffdf1') +
        line('M32 13v11m36-11v11', 10, plate) +
        line('M32 12v11m36-11v11', 5, A) +
        zip(txt('三件事', 15, 34, 70, 24, 'heavy', plate, 3),
          txt('Top 3', 17, 32, 66, 28, 'bubble', plate, 0, -1)) +
        line('m26 69 4 4 8-9', 4.5, plate) +
        dot(51, 69, 3.8, plate, .65) + dot(69, 69, 3.8, plate, .4);
      break;
    case 3:
      // restaurant
      s = box(13, 15, 74, 70, 26, '#a22229', .13);
      s += line('M27 37a24 21 0 0 1 46 0M21 37H79M50 16v-4', 4.5, '#ffe6ba') + dot(50, 13, 3.7, '#ffe6ba');
      s += at(-6, zip(txt('吃什么', 7, 43, 86, 32, 'ink', W, 3, -1), txt('Menu', 10, 40, 80, 34, 'roman', W, 0, -4, true)) +
        line('M23 82q25-5 54 0', 3.5, '#ffe6ba'));
      break;
    case 4:
      // rest interval
      s = dot(50, 51, 36, W, .08) + line('M22 33a33 33 0 0 1 56 0M24 72a34 34 0 0 0 52 0', 5, W, .66);
      s += line('M44 10h12m20 14 5-6', 5) + fill('M43 81h14v8H43Z', sky);
      s += at(-6, zip(txt('计时', 12, 34, 76, 33, 'wide', W, 3), txt('REST', 15, 33, 70, 32, 'din', W, 3, 1, true)));
      break;
    case 5:
      // word mole
      s = fill('M25 55V39a25 24 0 0 1 50 0v16Z', D) + dot(39, 36, 3.4, W) + dot(61, 36, 3.4, W);
      s += fill('M44 42Q50 39 56 42Q50 52 44 42Z', A) + line('M18 28l-5-5m15-5-2-7', 3.7, D);
      s += box(9, 50, 82, 34, 8, '#fff6d9') + dot(28, 51, 4.8, D) + dot(72, 51, 4.8, D);
      s += zip(txt('单词', 22, 55, 56, 26, 'heavy', D, 2), txt('Word', 14, 56, 72, 23, 'bubble', D, 1, -4));
      break;
    case 6:
      // receipt
      s = at(-6, fill('M19 12h62v73l-8-5-8 5-8-5-7 5-7-5-8 5-8-5-8 5Z', W) +
        line('M28 24h44', 2.5, plate, .75, 'stroke-dasharray="4 6"') +
        zip(txt('花销', 23, 33, 54, 29, 'heavy', '#006fae', 3), txt('Spend', 22, 33, 56, 26, 'din', '#006fae', 2, -2)) +
        line('M30 69h39', 3.3, plate, .6));
      break;
    case 7:
      // shopping
      s = fill('M14 31h72l4 46q0 7-7 7H17q-7 0-7-7Z', W, .19) +
        line('M34 36v-8a16 16 0 0 1 32 0v8', 5) +
        line('M20 79h60', 3.5, W, .8);
      s += zip(txt('购物', 16, 42, 68, 30, 'heavy', W, 1), txt('Shop', 13, 42, 74, 30, 'g', W, 0, -2));
      break;
    case 8:
      // Carry-on in sunglasses
      s = at(-10,
        line('M32 26V14q0-3 3-3h23q3 0 3 3v12M24 78v8m46-8v8', 8, W) +
        box(6, 21, 84, 62, 12, '#ee8521') +
        box(6, 21, 84, 58, 12, '#ffcd38') +
        line('M13 33q0-6 7-6h39', 3.5, '#ffef9e') +
        fill('M6 30H90v8l-3 2v7q0 15-16 15h-4q-16 0-16-15v-8h-6v8q0 15-16 15h-4Q9 62 9 47v-7l-3-2Z', D) +
        line('M40 67q9 8 18-2', 5, D) +
        zip(txt('行', 14, 34, 26, 24, 'heavy', W, 3) + txt('李', 56, 34, 26, 24, 'heavy', W, 3),
          txt('PA', 14, 34, 26, 24, 'n', W, 2, 4) + txt('CK', 56, 34, 26, 24, 'n', W, 2, 4))) +
        star(80, 16, 12);
      break;
    case 9:
      // stamp
      s = at(-7, line('M16 28Q20 17 31 17H62M82 34v31q0 15-15 15H30Q15 80 15 66V37', 4, W, .6) +
        star(76, 21, 13, '#fff2ab') +
        zip(txt('打卡', 22, 30, 56, 32, 'heavy', W, 2), txt('Habit', 21, 34, 58, 26, 'bubble', W, 0, -3)) +
        line('m38 78 8 8 17-17', 6, '#fff2ab'));
      break;
    case 10:
      // bill split
      s = dot(50, 17, 5.6, '#c0ffe6') + dot(50, 82, 5.6, '#c0ffe6') + line('M37 17H24M63 17H76M37 82H24M63 82H76', 3.4, W, .58);
      s += zip(txt('分', 8, 32, 33, 36, 'heavy', W, 2) +
        line('M56 31 44 69', 3.6, '#b7ffdf') +
        txt('账', 59, 32, 33, 36, 'heavy', W, 2), txt('Split', 10, 28, 80, 43, 'g', W, 0, -3, true));
      break;
    case 11:
      // matching cards
      s = at(-12, box(12, 19, 38, 56, 7, W, .93) +
        star(31, 27, 4, plate) + (zh ? txt('翻', 16, 33, 30, 30, 'heavy', '#415cb1', 0) : ''), 32, 50) +
        at(10, box(49, 24, 38, 56, 7, W, .8) +
        star(67, 71, 5, plate) + (zh ? txt('牌', 53, 34, 30, 31, 'heavy', '#415cb1', 1) : ''), 68, 54) +
        star(64, 12, 8, A);
      if (!zh) s += at(-5, txt('Pairs', 14, 34, 72, 32, 'roman', '#304fa4', 2, -3, true));
      break;
    case 12:
      // calendar
      s = box(12, 21, 76, 63, 10, W) + box(12, 20, 76, 15, 7, '#ffd5cd') + line('M31 15v12m38-12v12', 7, W);
      s += zip(txt('倒数', 18, 42, 64, 33, 'wide', '#d84351', 4), txt('DAY', 26, 38, 48, 19, 'sports', '#d84351', 0, 3) +
        txt('COUNT', 18, 61, 64, 17, 'n', '#d84351', 1, 2));
      break;
    case 13:
      // smile
      s = at(-7, zip(txt('心情', 13, 21, 74, 33, 'pen', W, 1), txt('Mood', 9, 23, 82, 32, 'bubble', W, 0, -4)) +
        line('M27 65q20 26 46-1', 5) +
        dot(19, 61, 4, '#ffceb5') +
        dot(81, 60, 4, '#ffceb5'));
      break;
    case 14:
      // kitchen / serving size
      s = fill('M13 57h74Q82 80 55 80H45Q18 80 13 57Z', '#fff2cf') + line('M36 82h28', 4, W);
      s += line('M41 12q-4 4 0 9m11-13q-4 6 0 13m10-9q-4 4 0 9', 3, W, .86);
      s += zip(txt('食谱', 17, 26, 66, 26, 'heavy', W, 1), txt('Portions', 8, 26, 84, 26, 'din', W, 1, -2));
      break;
    case 15:
      // cards
      s = at(-13, box(14, 19, 65, 60, 8, W, .45)) +
        at(6, box(17, 23, 68, 59, 8, W) +
        zip(txt('记忆', 22, 34, 58, 34, 'heavy', '#9144a4', 3), txt('Flash', 23, 29, 55, 20, 'bubble', '#9144a4', 0, -2) +
        txt('Cards', 23, 53, 58, 20, 'bubble', '#9144a4', 0, -2)));
      break;
    case 16:
      // hardcover
      s = fill('M13 16Q13 13 19 13H84V80H21Q15 80 13 84Z', '#004a38', .28) +
        line('M18 82H83M13 19V79Q13 72 24 72H83', 3.3, '#f8efd7') +
        fill('M65 0h11v27l-5.5-5-5.5 5Z', A);
      s += zip(txt('阅读', 20, 31, 60, 33, 'serif', '#fff4d9', 3), txt('Read', 18, 32, 64, 28, 'book', '#fff4d9', 1, -3, true));
      break;
    case 17:
      // savings
      s = dot(50, 25, 16, '#fff1a4') +
        dot(50, 25, 11, D, .13) +
        txt(zh ? '¥' : '$', 43, 16, 14, 18, 'bold', D) +
        line('M30 44H70', 5, D);
      s += zip(txt('储蓄', 15, 51, 70, 32, 'heavy', D, 1), txt('Savings', 8, 50, 84, 29, 'bubble', D, 0, -3));
      break;
    case 18:
      // breathing
      s = dot(50, 50, 43, W, .12) + dot(50, 50, 33, W, .17) + dot(50, 50, 25, plate, .32);
      s += line('M32 24q8-6 18-1t18 0M32 76q8-6 18-1t18 0', 3.4, W, .8);
      s += zip(txt('呼吸', 14, 33, 72, 34, 'kai', W, 1), txt('Breathe', 7, 33, 86, 32, 'italic', W, 1, -4, true));
      break;
    case 19:
      // flip score
      s = zip(box(8, 23, 40, 55, 6, D) + box(52, 23, 40, 55, 6, D), box(7, 23, 86, 55, 8, D));
      s += line('M8 52H92', 2.2, plate, .4) + line('M28 19v9m44-9v9', 6, D);
      s += zip(txt('计', 13, 35, 30, 32, 'heavy', W, 3) +
        txt('分', 57, 35, 30, 32, 'heavy', '#e1ff7b', 3), txt('SCORE', 13, 35, 74, 32, 'n', W, 2, 1));
      break;
    case 20:
      // chalk arithmetic
      s = line('M23 18h14M30 11v14M64 18h14M24 72l12 12M24 84l12-12M62 74h16m-16 8h16', 4.3, '#fff0b4');
      s += at(-5, zip(txt('口算', 15, 32, 70, 33, 'pen', W, 0), txt('Math', 10, 30, 80, 33, 'marker', W, 0, -2)));
      break;
    case 21:
      // shift log
      s = at(-6, box(13, 17, 74, 67, 7, W, .15) +
        line('M21 20H80M21 80H80', 4, W) +
        zip(txt('工时', 17, 34, 66, 34, 'wide', W, 3), txt('HOURS', 14, 34, 72, 34, 'n', W, 1, 1))) +
        dot(74, 19, 12, '#ffea99') +
        line('M74 12v7l5 3', 3.2, '#384f96');
      break;
    case 22:
      // paint
      s = at(-9, fill('M4 43 96 29 75 52 93 60 23 81Z', '#922f6e', .23) +
        zip(txt('随手画', 7, 26, 86, 35, 'brush', W, .7), txt('Sketch', 9, 24, 82, 35, 'sign', W, 0, 2)) +
        fill('M10 72Q39 60 89 68L78 75Q36 68 10 76Z', A) +
        dot(84, 17, 3, W));
      break;
    case 23:
      // swatches
      s = at(-8, box(18, 58, 17, 20, 5, '#ffbb89') +
        box(39, 58, 17, 20, 5, '#fff2a1') +
        box(60, 58, 17, 20, 5, '#a3ffed') +
        zip(txt('配色', 15, 19, 70, 33, 'heavy', W, 2), txt('Palette', 8, 22, 84, 30, 'bubble', W, 1, -4)));
      break;
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" style="display:block;width:100%;height:100%;overflow:hidden" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + s + '</svg>';
}
function fitMark(el) {
  const svg = el.querySelector('svg');
  for (const t of svg.querySelectorAll('[data-fit]')) {
    const [x, y, w, h] = t.dataset.fit.split(' ').map(Number);
    const b = t.getBBox();
    const ctx = window.studyCtx || (window.studyCtx = document.createElement('canvas').getContext('2d'));
    const f = getComputedStyle(t);
    ctx.font = f.fontStyle + ' ' + f.fontWeight + ' 100px ' + f.fontFamily;
    ctx.letterSpacing = f.letterSpacing === 'normal' ? '0px' : f.letterSpacing;
    const m = ctx.measureText(t.textContent);
    const l = m.actualBoundingBoxLeft,
      a = m.actualBoundingBoxAscent;
    const sx = w / (l + m.actualBoundingBoxRight),
      sy = h / (a + m.actualBoundingBoxDescent);
    if (!isFinite(sx + sy) || !b.width) throw Error('bad type ' + t.textContent);
    t.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + sx + ' ' + sy + ') translate(' + l + ' ' + a + ')');
  }
}
