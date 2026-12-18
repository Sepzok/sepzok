import { GROUP_ORDER, POLICY_LABEL, esc } from './util.js'

const NODE_W = 176
const NODE_H = 26
const GAP_X = 96
const GAP_Y = 10

/**
 * Selected plugin and its direct neighbours, stacked like the matrix:
 * what it requires above, the plugin in the middle, who requires it below,
 * then the extension points it binds.
 */
export function relationSvg(arch, plugin) {
  const byId = new Map(arch.plugins.map((p) => [p.id, p]))
  const up = plugin.requires.filter((id) => byId.has(id))
  const down = plugin.requiredBy
  const points = plugin.slots
  if (!up.length && !down.length && !points.length) return ''

  const W = 340
  const nodeW = 156
  const nodeH = 26
  const cols = 2
  const xs = [8, W - nodeW - 8]
  const short = (id) => (id.length > 22 ? id.slice(0, 21) + '…' : id)
  const place = (ids, top) =>
    ids.map((id, i) => ({
      id,
      x: ids.length === 1 ? (W - nodeW) / 2 : xs[i % cols],
      y: top + Math.floor(i / cols) * (nodeH + 8),
    }))
  const block = (ids) => (ids.length ? Math.ceil(ids.length / cols) * (nodeH + 8) : 0)

  let y = 8
  let out = ''
  const upNodes = place(up, up.length ? y + 14 : y)
  if (up.length) {
    out += `<text class="gcap" x="8" y="${y + 8}">依赖（上层）</text>`
    y += 14 + block(up) + 18
  }
  const self = { id: plugin.id, x: (W - nodeW) / 2, y }
  y += nodeH + 18
  const downNodes = place(down, down.length ? y + 14 : y)
  if (down.length) {
    out += `<text class="gcap" x="8" y="${y + 8}">被依赖（下层）</text>`
    y += 14 + block(down) + 12
  }
  const pointNodes = place(points, points.length ? y + 14 : y)
  if (points.length) {
    out += `<text class="gcap" x="8" y="${y + 8}">绑定的扩展点</text>`
    y += 14 + block(points)
  }
  const height = y + 6

  const mid = (n) => ({ cx: n.x + nodeW / 2, top: n.y, bottom: n.y + nodeH })
  for (const n of upNodes) {
    const a = mid(n)
    const b = mid(self)
    out += `<path class="gedge" d="M${b.cx} ${b.top} C${b.cx} ${b.top - 12} ${a.cx} ${a.bottom + 12} ${a.cx} ${a.bottom}" marker-end="url(#arr)"/>`
  }
  for (const n of downNodes) {
    const a = mid(n)
    const b = mid(self)
    out += `<path class="gedge" d="M${a.cx} ${a.top} C${a.cx} ${a.top - 12} ${b.cx} ${b.bottom + 12} ${b.cx} ${b.bottom}" marker-end="url(#arr)"/>`
  }
  for (const n of pointNodes) {
    const a = mid(n)
    out += `<path class="gedge dashed" d="M${mid(self).cx + 40} ${mid(self).bottom} L${a.cx} ${a.top}"/>`
  }

  const node = (n, cls, kind) =>
    `<g class="gnode ${cls}" data-select="${kind}:${esc(n.id)}"><rect x="${n.x}" y="${n.y}" width="${nodeW}" height="${nodeH}" rx="${kind === 'point' ? 13 : 6}"/><text x="${n.x + 9}" y="${n.y + 17}">${esc(short(n.id))}</text></g>`
  out += upNodes.map((n) => node(n, 'req', 'plugin')).join('')
  out += downNodes.map((n) => node(n, 'by', 'plugin')).join('')
  out += node(self, 'self', 'plugin')
  out += pointNodes.map((n) => node(n, 'point', 'point')).join('')
  return `<svg class="rel" viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(plugin.id)} 的依赖关系">${marker()}${out}</svg>`
}

function marker() {
  return `<defs><marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#64748b"/></marker></defs>`
}

/**
 * Whole dependency graph. Columns run from the deepest dependents to the base
 * plugins, then the extension points they bind. Plugins with no edges are
 * counted, not drawn.
 */
export function dependencyGraph(arch, o) {
  const sel = o.sel
  const inScope = new Set(o.rows.map((p) => p.id))
  const plugins = arch.plugins.filter(
    (p) => inScope.has(p.id) && (p.requires.length || p.requiredBy.length || p.slots.length),
  )
  const isolated = o.rows.length - plugins.length
  const maxDepth = Math.max(0, ...plugins.map((p) => p.depth))
  const columns = []
  for (let d = maxDepth; d >= 0; d--) {
    const list = plugins
      .filter((p) => p.depth === d)
      .sort(
        (a, b) =>
          GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || a.id.localeCompare(b.id),
      )
    if (list.length) columns.push({ depth: d, plugins: list })
  }
  const pointIds = [
    ...new Set(plugins.flatMap((p) => p.slots)),
  ].sort()
  const policy = new Map(
    [...arch.kernel.extensionPoints.map((p) => [p.id, p.policy])],
  )

  const pos = new Map()
  let height = 40
  columns.forEach((col, ci) => {
    col.plugins.forEach((p, i) => {
      pos.set(p.id, { x: 8 + ci * (NODE_W + GAP_X), y: 30 + i * (NODE_H + GAP_Y) })
    })
    height = Math.max(height, 30 + col.plugins.length * (NODE_H + GAP_Y) + 10)
  })
  const pointX = 8 + columns.length * (NODE_W + GAP_X)
  const pointPos = new Map()
  pointIds.forEach((id, i) => {
    pointPos.set(id, { x: pointX, y: 30 + i * (NODE_H + GAP_Y) })
  })
  height = Math.max(height, 30 + pointIds.length * (NODE_H + GAP_Y) + 10)
  const width = pointX + NODE_W + 12

  const related = new Set()
  if (sel?.kind === 'plugin') {
    const p = arch.plugins.find((x) => x.id === sel.id)
    if (p) {
      related.add(p.id)
      p.requires.forEach((id) => related.add(id))
      p.requiredBy.forEach((id) => related.add(id))
      p.slots.forEach((id) => related.add(`point:${id}`))
    }
  }
  const dim = (...ids) => (related.size && !ids.every((id) => related.has(id)) ? 'dim' : '')

  let edges = ''
  for (const p of plugins) {
    const a = pos.get(p.id)
    for (const req of p.requires) {
      const b = pos.get(req)
      if (!a || !b) continue
      const x1 = a.x + NODE_W
      const y1 = a.y + NODE_H / 2
      edges += `<path class="gedge ${dim(p.id, req)}" d="M${x1} ${y1} C${x1 + 50} ${y1} ${b.x - 50} ${b.y + NODE_H / 2} ${b.x} ${b.y + NODE_H / 2}" marker-end="url(#arr)"/>`
    }
    for (const slot of p.slots) {
      const b = pointPos.get(slot)
      if (!a || !b) continue
      const x1 = a.x + NODE_W
      const y1 = a.y + NODE_H / 2
      edges += `<path class="gedge dashed ${dim(p.id, `point:${slot}`)}" d="M${x1} ${y1} C${x1 + 70} ${y1} ${b.x - 70} ${b.y + NODE_H / 2} ${b.x} ${b.y + NODE_H / 2}"/>`
    }
  }

  let nodes = ''
  columns.forEach((col, ci) => {
    nodes += `<text class="gcap" x="${8 + ci * (NODE_W + GAP_X)}" y="16">${col.depth === 0 ? '基础插件' : `依赖层 ${col.depth}`}</text>`
    for (const p of col.plugins) {
      const at = pos.get(p.id)
      const tone = o.tone?.get(p.id) || ''
      nodes += `<g class="gnode ${p.pool} ${tone ? 'tone-' + tone : ''} ${sel?.kind === 'plugin' && sel.id === p.id ? 'self' : ''} ${dim(p.id)}" data-select="plugin:${esc(p.id)}"><rect x="${at.x}" y="${at.y}" width="${NODE_W}" height="${NODE_H}" rx="6"/><text x="${at.x + 8}" y="${at.y + 17}">${esc(p.id.length > 24 ? p.id.slice(0, 23) + '…' : p.id)}</text></g>`
    }
  })
  nodes += `<text class="gcap" x="${pointX}" y="16">扩展点</text>`
  for (const id of pointIds) {
    const at = pointPos.get(id)
    const kernel = policy.has(id)
    nodes += `<g class="gnode point ${kernel ? 'kernel' : 'plug'} ${dim(`point:${id}`)}" data-select="point:${esc(id)}"><rect x="${at.x}" y="${at.y}" width="${NODE_W}" height="${NODE_H}" rx="13"/><text x="${at.x + 12}" y="${at.y + 17}">${esc(id)}${kernel ? ' · ' + (POLICY_LABEL[policy.get(id)] || '') : ''}</text></g>`
  }

  if (!plugins.length) {
    return '<div class="draw-empty">没有符合条件的依赖关系。</div>'
  }
  return `<div class="graph-wrap" data-testid="dependency-graph">
    <svg class="graph" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="插件依赖图">${marker()}${edges}${nodes}</svg>
    <p class="hint">箭头从依赖方指向被依赖方；虚线连到插件绑定的扩展点（深色为内核登记，浅色只出现在插件清单里）。${isolated > 0 ? `另有 ${isolated} 个独立插件未画出。` : ''}</p>
  </div>`
}
