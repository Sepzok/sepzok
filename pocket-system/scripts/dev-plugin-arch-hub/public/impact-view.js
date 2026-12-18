import { dependencyGraph } from './graph.js'
import { matrixLegend, renderMatrix } from './matrix.js'
import {
  GROUP_LABEL,
  POOL_LABEL,
  chip,
  chips,
  columnGroupLabel,
  esc,
  sortChannels,
} from './util.js'

const PART_LABEL = { manifest: '清单', api: '接口', source: '源码' }
const SCALAR_LABEL = {
  delivery: '交付方式',
  status: '状态',
  storeSafe: '可上架商店',
  distribution: '分发',
  exclusive: '互斥',
}
const LIST_LABEL = { provides: '提供能力', requires: '依赖', slots: '绑定扩展点', conflicts: '互斥' }

function fileList(files, limit = 8) {
  if (!files.length) return ''
  const shown = files.slice(0, limit)
  const rest = files.length - shown.length
  return `<ul class="files">${shown
    .map((f) => `<li><code>${esc(f.repo === 'assembly' ? '组装仓/' : '')}${esc(f.path)}</code></li>`)
    .join('')}${rest > 0 ? `<li class="more">另有 ${rest} 个文件</li>` : ''}</ul>`
}

const SCALAR_VALUE = {
  true: '是',
  false: '否',
  compiled: '随包',
  download: '下载',
  active: '启用',
  open: '开源',
  commercial: '商业',
}

function scalarText(value) {
  if (value === null || value === undefined) return '未设置'
  return esc(SCALAR_VALUE[String(value)] || String(value))
}

function contractLines(contract) {
  if (!contract) return ''
  const lines = []
  if (contract.created) lines.push('新增插件')
  if (contract.removed) lines.push('删除插件')
  for (const [key, delta] of Object.entries(contract.lists)) {
    const bits = []
    if (delta.added.length) bits.push(`+ ${delta.added.map(esc).join('、')}`)
    if (delta.removed.length) bits.push(`− ${delta.removed.map(esc).join('、')}`)
    lines.push(`${LIST_LABEL[key] || key}：${bits.join('；')}`)
  }
  for (const s of contract.scalars) {
    const label = SCALAR_LABEL[s.key] || s.key
    if (contract.created || s.from === null) lines.push(`${label}：${scalarText(s.to)}`)
    else if (contract.removed || s.to === null) lines.push(`${label}：${scalarText(s.from)}（已删除）`)
    else lines.push(`${label}：${scalarText(s.from)} → ${scalarText(s.to)}`)
  }
  return `<div class="contract"><b>契约变化</b>${lines.map((l) => `<span>${l}</span>`).join('')}</div>`
}

function viaText(via) {
  return via
    .map((v) => (v.kind === 'point' ? `扩展点 ${esc(v.id)}` : `依赖 ${esc(v.id)}`))
    .join('；')
}

function kernelBand(impact) {
  const k = impact.kernel
  if (!k.files.length) {
    return `<section class="band" data-testid="band-kernel"><div class="band-head"><h2>内核</h2><span class="meta">这段没有改动</span></div></section>`
  }
  const byPkg = new Map()
  for (const f of k.files) {
    const pkg = f.path.split('/')[1] || f.path
    byPkg.set(pkg, [...(byPkg.get(pkg) || []), f])
  }
  const verdict = k.runtime
    ? `<span class="verdict runtime">运行时内核改动 · 波及全部 ${k.blast.plugins} 个插件、${k.blast.channels} 个渠道</span>`
    : `<span class="verdict tooling">只动了工具链 · 不进安装包，不波及插件和渠道</span>`
  const pts = k.points
  const ptLine =
    pts && (pts.added.length || pts.removed.length || pts.policyChanged.length)
      ? `<div class="contract"><b>扩展点登记</b>${pts.added.length ? `<span>+ ${esc(pts.added.join('、'))}</span>` : ''}${pts.removed.length ? `<span>− ${esc(pts.removed.join('、'))}</span>` : ''}${pts.policyChanged.length ? `<span>策略变化：${esc(pts.policyChanged.join('、'))}</span>` : ''}</div>`
      : ''
  return `<section class="band kernel" data-testid="band-kernel">
    <div class="band-head"><h2>内核</h2>${verdict}</div>
    ${ptLine}
    ${[...byPkg.entries()]
      .map(([pkg, files]) => `<details><summary><code>${esc(pkg)}</code> · ${files.length} 个文件</summary>${fileList(files, 20)}</details>`)
      .join('')}
  </section>`
}

function pluginBand(impact) {
  const direct = impact.direct
  const waves = impact.waves
  if (!direct.length && !waves.length) {
    return `<section class="band" data-testid="band-plugins"><div class="band-head"><h2>插件</h2><span class="meta">这段没有改动插件代码</span></div></section>`
  }
  const chRow = (ids) =>
    `<div class="rowline"><span class="rl">所在渠道 ${ids.length}</span>${chips('channel', ids, 10)}</div>`
  const directHtml = direct
    .map((r) => {
      const parts = r.parts.map((p) => PART_LABEL[p] || p).join(' · ')
      return `<article class="pitem changed">
        <div class="phead"><i class="tag chg">改动</i>${chip('plugin', r.id)}<span class="meta">${esc(GROUP_LABEL[r.group] || r.group)} · ${esc(POOL_LABEL[r.pool] || '')} · ${esc(parts)} · ${r.files.length} 个文件</span>${r.known ? '' : '<i class="tag warn">已不在当前树</i>'}</div>
        ${contractLines(r.contract)}
        ${r.dependents.length ? `<div class="rowline"><span class="rl">依赖它的插件 ${r.dependents.length}</span>${chips('plugin', r.dependents, 10)}</div>` : ''}
        ${r.known ? chRow(r.channels) : ''}
        <details><summary>改动的文件</summary>${fileList(r.files, 30)}</details>
      </article>`
    })
    .join('')
  const waveHtml = waves
    .map(
      (r) => `<article class="pitem wave">
        <div class="phead"><i class="tag wave">波及</i>${chip('plugin', r.id)}<span class="meta">${esc(GROUP_LABEL[r.group] || r.group)} · ${viaText(r.via)}</span></div>
        ${chRow(r.channels)}
      </article>`,
    )
    .join('')
  return `<section class="band" data-testid="band-plugins">
    <div class="band-head"><h2>插件</h2><span class="meta">改动 ${direct.length} · 波及 ${waves.length}</span></div>
    ${directHtml}${waveHtml}
  </section>`
}

function pluginSummary(cls, label, ids) {
  if (!ids.length) return ''
  const head = ids.slice(0, 3).map(esc).join('、')
  const rest = ids.length - 3
  const all = ids.map(esc).join('、')
  return `<i class="tag ${cls}" title="${all}">${label} ${ids.length} 个 · ${head}${rest > 0 ? ` 等` : ''}</i>`
}

function reasonTags(c) {
  const tags = []
  if (c.reasons.some((r) => r.type === 'kernel')) tags.push('<i class="tag kernel">运行时内核</i>')
  tags.push(
    pluginSummary(
      'chg',
      '装有改动插件',
      c.reasons.filter((r) => r.type === 'code').map((r) => r.plugin),
    ),
  )
  tags.push(
    pluginSummary(
      'wave',
      '装有波及插件',
      c.reasons.filter((r) => r.type === 'wave').map((r) => r.plugin),
    ),
  )
  const a = c.assembly
  if (a) {
    tags.push(pluginSummary('add', '清单新增', a.added))
    tags.push(pluginSummary('remove', '清单移除', a.removed))
    if (a.edited) tags.push('<i class="tag asm">清单文件改动</i>')
  }
  return tags.filter(Boolean).join('')
}

function channelBand(impact, arch) {
  const channels = impact.channels
  if (!channels.length) {
    return `<section class="band" data-testid="band-channels"><div class="band-head"><h2>渠道</h2><span class="meta">没有渠道受影响</span></div></section>`
  }
  const byGroup = new Map()
  for (const c of channels) {
    const meta = arch.channels.find((x) => x.id === c.id) || c
    const label = columnGroupLabel(meta)
    byGroup.set(label, [...(byGroup.get(label) || []), { ...c, meta }])
  }
  return `<section class="band" data-testid="band-channels">
    <div class="band-head"><h2>渠道</h2><span class="meta">受影响 ${channels.length} 个 / 共 ${arch.channels.length} 个${impact.totals.assemblyChannels ? ` · 其中 ${impact.totals.assemblyChannels} 个清单有增减` : ''}</span></div>
    <p class="channel-note">预览版与对应的正式版功能一致，用于避免正式版频繁发版；两者通常一起受影响。</p>
    ${[...byGroup.entries()]
      .map(
        ([label, list]) => `<div class="cgroup"><h3>${esc(label)}</h3>
        ${sortChannels(list.map((c) => ({ ...c.meta, reasons: c.reasons, assembly: c.assembly })))
          .map((c) => {
            const drift =
              c.parity && (c.parity.onlyPreview.length || c.parity.onlyOfficial.length)
                ? '<i class="tag warn" title="预览与对应正式版的插件清单不同">与正式版不同</i>'
                : ''
            const twin = c.officialId ? `<i class="tag">预览 · 对应 ${esc(c.officialId)}</i>` : ''
            return `<div class="crow ${c.officialId ? 'preview-row' : ''}">${chip('channel', c.id)}<span class="tags">${twin}${drift}${reasonTags(c)}</span></div>`
          })
          .join('')}</div>`,
      )
      .join('')}
  </section>`
}

function matrixBand(impact, arch, sel, view) {
  if (impact.kernel.runtime) {
    return `<section class="band" data-testid="band-matrix"><div class="band-head"><h2>装配矩阵</h2><span class="meta">运行时内核波及全部，完整矩阵在「装配」页</span></div></section>`
  }
  if (!impact.matrixPluginIds.length) return ''
  const rows = arch.plugins.filter((p) => impact.matrixPluginIds.includes(p.id))
  const tone = new Map()
  for (const r of impact.waves) tone.set(r.id, 'wave')
  for (const r of impact.direct) tone.set(r.id, 'changed')
  const marks = new Map(impact.assemblyMarks.map((m) => [`${m.plugin}|${m.channel}`, m.mark]))
  const hot = new Set(impact.channels.map((c) => c.id))
  return `<section class="band" data-testid="band-matrix">
    <div class="band-head"><h2>装配矩阵</h2><span class="meta">只列相关插件${view === 'graph' ? '' : '；渠道表头着色 = 受影响'}</span></div>
    ${
      view === 'graph'
        ? dependencyGraph(arch, { rows, sel, tone })
        : renderMatrix(arch, { rows, channels: arch.channels, sel, marks, tone, hot }) + matrixLegend(true)
    }
  </section>`
}

export function renderImpact(arch, change, sel, view) {
  if (!change) return '<p class="meta">读取中…</p>'
  if (change.available === false) {
    return `<section class="band"><p>${esc(change.reason || change.sentence || '读取失败')}</p></section>`
  }
  const impact = change.impact
  const t = impact.totals
  const tile = (n, label, cls) =>
    `<div class="tile ${cls}"><b>${n}</b><span>${label}</span></div>`
  const other = change.summary.other
  return `
    <div class="tiles" data-testid="impact-tiles">
      ${tile(t.kernel, '内核文件', impact.kernel.runtime ? 'kernel' : '')}
      ${tile(t.direct, '改动插件', 't-chg')}
      ${tile(t.waves, '波及插件', 't-wave')}
      ${tile(t.channels, '受影响渠道', '')}
      ${tile(t.assemblyChannels, '清单增减的渠道', 't-asm')}
    </div>
    <p class="legend impact-legend"><span><i class="tag chg">改动</i>插件代码有改动</span><span><i class="tag wave">波及</i>依赖它或绑定被改扩展点</span><span><i class="tag add">清单</i>渠道清单增减（装配，不是代码）</span></p>
    ${kernelBand(impact)}
    <div class="flow">影响向上传导 ↓</div>
    ${pluginBand(impact)}
    <div class="flow">装有这些插件的渠道 ↓</div>
    ${channelBand(impact, arch)}
    ${matrixBand(impact, arch, sel, view)}
    ${other.length ? `<details class="other"><summary>其它文件（${other.length}）· 不属于内核、插件或渠道清单</summary>${fileList(other, 60)}</details>` : ''}`
}

