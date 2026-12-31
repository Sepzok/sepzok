import type { T } from '../../base.ts'

export const preview = (t: T) => String.raw`
function bindSwatch(i) {
  const roles = editableRoles(state),
    prior = roles[1],
    swap = roles.indexOf(i)
  if (swap >= 0) roles[swap] = prior
  roles[1] = i
  change({ roles, active: i })
}
const layoutName = () => layouts[layoutIndex][0]
function renderCurrent() {
  $('sceneName').textContent = layoutName()
  $('sceneN').textContent = layoutIndex + 1 + ' / ' + layouts.length
  renderLayout($('example'), layoutIndex)
  $('big').setAttribute('aria-label', '${t('放大', 'Zoom')}' + layoutName())
}
function stepScene(step) {
  layoutIndex = (layoutIndex + step + layouts.length) % layouts.length
  store()
  update()
  if ($('detail').open) paintDetail()
}
$('prevScene').onclick = () => stepScene(-1)
$('nextScene').onclick = () => stepScene(1)
function swipe(el) {
  let x, y
  el.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) {
        x = null
        return
      }
      x = e.touches[0].clientX
      y = e.touches[0].clientY
    },
    { passive: true },
  )
  el.addEventListener(
    'touchend',
    (e) => {
      if (x == null || el.classList.contains('panned')) return
      const end = e.changedTouches[0],
        dx = end.clientX - x
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(end.clientY - y) * 1.4) stepScene(dx > 0 ? -1 : 1)
      x = null
    },
    { passive: true },
  )
}
swipe($('big'))
swipe($('detailView'))
function openLayouts() {
  sheet(
    '${t('全部场景', 'All layouts')}',
    '<button id="saveAll" class="soft">' + icon('download') + '${t('保存总览图', 'Save overview')}</button><div id="overview"></div>',
  )
  $('saveAll').onclick = boardOverview
  layouts.forEach(([name], i) => {
    const b = document.createElement('button'),
      c = document.createElement('canvas'),
      tile = document.createElement('div')
    renderLayout(c, i, state, 0.78)
    tile.append(c)
    b.append(tile)
    const label = document.createElement('span')
    label.textContent = name
    if (i === layoutIndex) label.insertAdjacentHTML('beforeend', icon('check'))
    b.append(label)
    b.onclick = () => {
      layoutIndex = i
      close()
      store()
      update()
    }
    $('overview').append(b)
  })
}
$('overviewBtn').onclick = openLayouts
function saveLayout() {
  const c = document.createElement('canvas')
  renderLayout(c, layoutIndex, state, Math.max(2, 1600 / layouts[layoutIndex][1]))
  download(c, layoutName() + '-' + (layoutIndex + 1))
}
$('saveScene').onclick = $('bigSave').onclick = saveLayout
function paintDetail() {
  $('detailName').textContent = layoutName()
  $('detailView').classList.remove('panned')
  $('magnify').textContent = '${t('放大', 'Zoom')}'
  renderLayout($('detailCanvas'), layoutIndex, state, 2)
}
$('openFull').onclick = $('big').onclick = () => {
  paintDetail()
  $('detail').showModal()
}
$('detail').onclose = () => document.body.append($('toast'))
$('bigClose').onclick = () => $('detail').close()
$('bigPrev').onclick = () => stepScene(-1)
$('bigNext').onclick = () => stepScene(1)
$('detail').onkeydown = (e) => {
  if (e.key === 'ArrowRight') stepScene(1)
  if (e.key === 'ArrowLeft') stepScene(-1)
  e.stopPropagation()
}
$('magnify').onclick = () => {
  const view = $('detailView'),
    enlarged = view.classList.toggle('panned')
  $('magnify').textContent = enlarged ? '${t('适应屏幕', 'Fit')}' : '${t('放大', 'Zoom')}'
  view.scrollTop = 0
  view.scrollLeft = 0
}
$('detailCanvas').onclick = () => $('magnify').click()
$('editWords').onclick = () => {
  const input = words(layoutIndex)
  sheet(
    '${t('修改', 'Edit ')}' + layoutName() + '${t('文案', ' text')}',
    '<div class="proof"><canvas id="draftCanvas"></canvas></div><label>${t('标题', 'Title')}<input id="headline" type="text" maxlength="16"></label><label>${t('副标题', 'Subtitle')}<input id="tagline" type="text" maxlength="36"></label><div class="tools"><button class="soft" id="resetText">${t('恢复示例', 'Reset')}</button><button id="acceptText" class="dark">${t('完成', 'Done')}</button></div>',
  )
  const e1 = $('headline'),
    e2 = $('tagline')
  if (layoutIndex === 9) {
    e1.maxLength = 6
    e2.maxLength = 8
    e1.parentElement.firstChild.nodeValue = '${t('题字', 'Title')}'
    e2.parentElement.firstChild.nodeValue = '${t('落款', 'Signature')}'
  } else if (layoutIndex === 8) {
    e1.maxLength = 24
    e2.maxLength = 24
  }
  function result() {
    return { ...state.words, [layoutIndex]: [e1.value.trim(), e2.value.trim()] }
  }
  function refresh() {
    renderLayout($('draftCanvas'), layoutIndex, { ...state, words: result() }, 1)
    $('acceptText').disabled = !e1.value.trim()
  }
  e1.value = input[0]
  e2.value = input[1]
  e1.oninput = e2.oninput = refresh
  $('resetText').onclick = () => {
    e1.value = layouts[layoutIndex][3]
    e2.value = layouts[layoutIndex][4]
    refresh()
  }
  $('acceptText').onclick = () => {
    change({ words: result() })
    close()
  }
  refresh()
}
$('assign').onclick = () => {
  const roles = editableRoles(state)
  let current = 1
  sheet(
    '${t('分配颜色', 'Roles')}',
    '<div class="proof"><canvas id="draftCanvas"></canvas></div><div id="assignments"></div><div id="pigments"></div><div class="between"><small id="readability"></small><button id="autoRoles">${t('恢复默认', 'Reset')}</button></div><button id="useRoles" class="dark">${t('完成', 'Done')}</button>',
  )
  function show() {
    const draft = { ...state, roles }
    const resolved = roleMap(draft)
    renderLayout($('draftCanvas'), layoutIndex, draft, 1)
    $('assignments').replaceChildren()
    $('pigments').replaceChildren()
    roleLabels().forEach((name, i) => {
      const b = document.createElement('button'),
        chip = document.createElement('i')
      chip.style.background = pairValue(resolved[i])
      b.append(chip, name)
      b.setAttribute('aria-pressed', i === current)
      b.onclick = () => {
        current = i
        show()
      }
      $('assignments').append(b)
    })
    const available = [...state.colors.keys(), -1, -2]
    for (const i of available) {
      const c = pairValue(i)
      const b = colorButton(c, i, i === resolved[current], () => {
        roles[current] = i
        show()
      })
      b.setAttribute('aria-label', roleLabels()[current] + '${t('用', ' uses ')}' + (i === -1 ? '${t('纯白', 'White')}' : i === -2 ? '${t('纯黑', 'Black')}' : c))
      $('pigments').append(b)
    }
    const value = ratio(pairValue(resolved[0]), pairValue(resolved[5]))
    $('readability').hidden = !!naturalRoles[layoutIndex]
    $('readability').textContent = '${t('正文与底色  ', 'Text on paper  ')}' + (Math.floor(value * 100) / 100).toFixed(2) + ' : 1'
    $('readability').style.color = value < 4.5 ? '#b1412a' : '#136151'
  }
  $('autoRoles').onclick = () => {
    roles.splice(0, 6, ...editableRoles({ colors: state.colors }))
    show()
  }
  $('useRoles').onclick = () => {
    change({ roles, active: roles[1] < 0 ? state.active : roles[1] })
    close()
  }
  show()
}

function boardOverview() {
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d')
  const W = 2080,
    slot = 976,
    H = 5468
  canvas.width = W
  canvas.height = H
  ctx.fillStyle = '#f3f4f7'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#191b23'
  ctx.font = 'bold 58px system-ui'
  ctx.fillText('${t('灵感配色', 'Palette')}', 64, 105)
  ctx.font = '35px system-ui'
  ctx.fillText('${t('应用场景', 'Layouts')}', 64, 173)
  const section = 1536 / state.colors.length
  for (const [i, c] of state.colors.entries()) {
    ctx.fillStyle = c
    ctx.fillRect(480 + i * section, 54, section + 1, 136)
    ctx.fillStyle = ink(c)
    ctx.font = 'bold 33px monospace'
    ctx.fillText(c, 502 + i * section, 138, section - 35)
  }
  // Pair landscape layouts on row one. Keep the two prints together.
  const order = [0, 2, 1, 3, 4, 5, 6, 7, 8, 9]
  for (const [i, id] of order.entries()) {
    const [name, w, h] = layouts[id],
      x = 64 + (i % 2) * slot,
      y = [275, 1228, 2290, 3344, 4398][Math.floor(i / 2)]
    const maxH = i < 2 ? 777 : 895
    ctx.fillStyle = '#242631'
    ctx.font = '600 42px system-ui'
    ctx.fillText(name, x, y + 34)
    const k = Math.min((slot - 26) / w, maxH / h)
    const art = renderLayout(document.createElement('canvas'), id, state, k)
    ctx.fillStyle = '#e8eaf0'
    ctx.fillRect(x, y + 70, slot - 26, maxH)
    ctx.drawImage(
      art,
      Math.round(x + (slot - 26 - art.width) / 2),
      Math.round(y + 70 + (maxH - art.height) / 2),
    )
  }
  download(canvas, '${t('应用场景总览', 'All layouts')}')
}
`
