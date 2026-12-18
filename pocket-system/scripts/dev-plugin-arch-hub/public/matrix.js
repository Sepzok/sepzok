import {
  GROUP_LABEL,
  GROUP_ORDER,
  POOL_LABEL,
  channelShort,
  columnGroupKey,
  columnGroupLabel,
  esc,
  sortChannels,
} from './util.js'

/**
 * Plugin × channel matrix.
 * rows      plugin objects to show
 * channels  channel objects (any order; sorted here)
 * sel       { kind, id } | null
 * marks     Map "plugin|channel" -> 'add' | 'remove'   (assembly edits)
 * tone      Map pluginId -> 'changed' | 'wave'         (code impact)
 * hot       Set of channel ids to tint in the header
 */
export function renderMatrix(arch, o) {
  const channels = sortChannels(o.channels)
  const marks = o.marks || new Map()
  const tone = o.tone || new Map()
  const hot = o.hot || new Set()
  const sel = o.sel || null

  const missing = new Set()
  const bad = new Map()
  for (const issue of arch.issues) {
    if (issue.kind === 'missing-requires') {
      missing.add(`${issue.plugin}|${issue.channel}`)
    }
    if (issue.kind === 'conflict') {
      bad.set(`${issue.plugin}|${issue.channel}`, issue.message)
      bad.set(`${issue.other}|${issue.channel}`, issue.message)
    }
    if (issue.kind === 'distribution') {
      bad.set(`${issue.plugin}|${issue.channel}`, issue.message)
    }
  }

  const selPlugin = sel?.kind === 'plugin' ? arch.plugins.find((p) => p.id === sel.id) : null
  const requiresOfSel = new Set(selPlugin ? selPlugin.requires : [])
  const requiredBySel = new Set(selPlugin ? selPlugin.requiredBy : [])
  const selChannel = sel?.kind === 'channel' ? sel.id : ''

  // column groups
  const groups = []
  for (const c of channels) {
    const key = columnGroupKey(c)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.count += 1
    else groups.push({ key, label: columnGroupLabel(c), product: c.product, count: 1 })
  }

  const head1 = groups
    .map((g) => `<th class="cg ${esc(g.product)}" colspan="${g.count}">${esc(g.label)}</th>`)
    .join('')
  const head2 = channels
    .map((c) => {
      const cls = [
        'cn',
        c.preview ? 'preview' : '',
        c.preview && c.parity && (c.parity.onlyPreview.length || c.parity.onlyOfficial.length) ? 'drifted' : '',
        hot.has(c.id) ? 'hot' : '',
        selChannel === c.id ? 'sel' : '',
      ].join(' ')
      return `<th class="${cls}" data-select="channel:${esc(c.id)}" title="${esc(c.id)}${c.applicationId ? ' · ' + esc(c.applicationId) : ''}"><span>${esc(channelShort(c))}</span></th>`
    })
    .join('')

  const byGroup = new Map()
  for (const p of o.rows) {
    byGroup.set(p.group, [...(byGroup.get(p.group) || []), p])
  }

  let body = ''
  for (const g of GROUP_ORDER) {
    const list = byGroup.get(g)
    if (!list?.length) continue
    list.sort((a, b) => a.depth - b.depth || a.id.localeCompare(b.id))
    body += `<tr class="grp"><th colspan="${channels.length + 1}">${esc(GROUP_LABEL[g] || g)} · ${list.length}</th></tr>`
    for (const p of list) {
      const rowCls = [
        'row',
        sel?.kind === 'plugin' && sel.id === p.id ? 'sel' : '',
        requiresOfSel.has(p.id) ? 'rel-req' : '',
        requiredBySel.has(p.id) ? 'rel-by' : '',
        tone.get(p.id) ? `tone-${tone.get(p.id)}` : '',
      ].join(' ')
      const tags = [
        p.pool === 'commercial' ? `<i class="tag commercial">${POOL_LABEL.commercial}</i>` : '',
        p.delivery === 'download' ? '<i class="tag">下载</i>' : '',
        p.status && p.status !== 'active' ? `<i class="tag warn">${esc(p.status)}</i>` : '',
        tone.get(p.id) === 'changed' ? '<i class="tag chg">改动</i>' : '',
        tone.get(p.id) === 'wave' ? '<i class="tag wave">波及</i>' : '',
      ].join('')
      const provides = p.provides.length ? esc(p.provides.join(' · ')) : ''
      const label = `<th class="pl" data-select="plugin:${esc(p.id)}" style="--depth:${p.depth}">
        <span class="pid">${esc(p.id)}</span>${tags}
        <span class="pmeta">${provides}</span></th>`
      const cells = channels
        .map((c) => {
          const key = `${p.id}|${c.id}`
          const on = p.channels.includes(c.id)
          const mark = marks.get(key)
          let cls = 'cell'
          let text = ''
          let title = `${p.id} · ${c.id}`
          if (on) {
            cls += ' on'
            text = '●'
          }
          if (missing.has(key)) {
            cls += ' miss'
            text = '!'
            title = `缺依赖：${p.requires.join('、')}`
          }
          if (bad.has(key)) {
            cls += ' bad'
            text = '⚠'
            title = bad.get(key)
          }
          if (mark === 'add') {
            cls += ' add'
            text = '+'
            title = `本次新增：${p.id} → ${c.id}`
          }
          if (mark === 'remove') {
            cls += ' remove'
            text = '−'
            title = `本次移除：${p.id} ← ${c.id}`
          }
          if (c.parity?.onlyPreview.includes(p.id) && on) {
            cls += ' drift'
            title = `预览有、对应正式版 ${c.parity.officialId} 没有：${p.id}`
          }
          if (c.parity?.onlyOfficial.includes(p.id)) {
            cls += ' drift-gap'
            text = '○'
            title = `对应正式版 ${c.parity.officialId} 有、预览没有：${p.id}`
          }
          if (selChannel === c.id) cls += ' colsel'
          return `<td class="${cls}" data-select="plugin:${esc(p.id)}" title="${esc(title)}">${text}</td>`
        })
        .join('')
      body += `<tr class="${rowCls}">${label}${cells}</tr>`
    }
  }
  if (!body) {
    body = `<tr><td class="empty" colspan="${channels.length + 1}">没有符合条件的插件</td></tr>`
  }

  return `<div class="matrix-wrap" data-testid="matrix"><table class="matrix">
    <thead>
      <tr class="colgroups"><th class="corner" rowspan="2">插件 ↓　渠道 →</th>${head1}</tr>
      <tr class="colnames">${head2}</tr>
    </thead>
    <tbody>${body}</tbody></table></div>`
}

export function matrixLegend(showAssembly) {
  return `<div class="legend">
    <span><i class="dot on">●</i>已装配</span>
    <span><i class="dot miss">!</i>缺依赖</span>
    <span><i class="dot bad">⚠</i>互斥或混入商业插件</span>
    <span><i class="dot drift">●</i>预览多出（正式版没有）</span>
    <span><i class="dot drift-gap">○</i>预览缺少（正式版有）</span>
    ${showAssembly ? '<span><i class="dot add">+</i>本次新增装配</span><span><i class="dot remove">−</i>本次移除装配</span>' : ''}
    <span class="hint">预览列紧跟它对应的正式版，功能应一致；行缩进 = 依赖层数；选中插件后，依赖它的行与它依赖的行会着色</span>
  </div>`
}
