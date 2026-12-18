import { relationSvg } from './graph.js'
import {
  GROUP_LABEL,
  GROUP_ORDER,
  ISSUE_LABEL,
  POLICY_LABEL,
  POOL_LABEL,
  PRODUCT_LABEL,
  STABILITY_LABEL,
  chip,
  chips,
  esc,
  sortChannels,
} from './util.js'

function row(label, html) {
  return `<div class="drow"><div class="dl">${esc(label)}</div><div class="dv">${html}</div></div>`
}

function issuesFor(arch, test) {
  const list = arch.issues.filter((i) => i.severity !== 'info' && test(i))
  if (!list.length) return ''
  return `<div class="dissues">${list.map((i) => `<p class="${i.severity}">${esc(i.message)}</p>`).join('')}</div>`
}

function pluginDetail(arch, p) {
  const channelsOf = sortChannels(arch.channels.filter((c) => p.channels.includes(c.id)))
  const byProduct = new Map()
  for (const c of channelsOf) byProduct.set(c.product, [...(byProduct.get(c.product) || []), c.id])
  const where = [...byProduct.entries()]
    .map(
      ([product, ids]) =>
        `<div class="sub"><span class="sublabel">${esc(PRODUCT_LABEL[product])}</span>${chips('channel', ids)}</div>`,
    )
    .join('')
  const kernelIds = new Set(arch.kernel.extensionPoints.map((x) => x.id))
  const slots = p.slots.length
    ? p.slots
        .map((id) => chip('point', id, kernelIds.has(id) ? id : `${id}（插件层）`))
        .join('')
    : '<span class="none">无</span>'
  const tags = [
    `<i class="tag ${p.pool}">${POOL_LABEL[p.pool]}</i>`,
    `<i class="tag">${esc(GROUP_LABEL[p.group] || p.group)}</i>`,
    p.delivery ? `<i class="tag">${p.delivery === 'download' ? '下载交付' : '随包编译'}</i>` : '',
    p.storeSafe ? '' : '<i class="tag warn">不可上架商店</i>',
    p.status && p.status !== 'active' ? `<i class="tag warn">${esc(p.status)}</i>` : '',
    p.exclusive ? '<i class="tag">互斥</i>' : '',
  ].join('')
  return `<h2>${esc(p.id)}</h2><div class="tags">${tags}</div>
    ${issuesFor(arch, (i) => i.plugin === p.id)}
    ${row('提供能力', p.provides.length ? p.provides.map((x) => `<code>${esc(x)}</code>`).join(' ') : '<span class="none">无</span>')}
    ${row('绑定扩展点', slots)}
    ${row(`依赖（${p.requires.length}）`, chips('plugin', p.requires))}
    ${row(`被依赖（直接 ${p.requiredBy.length}，传递 ${p.dependents.length}）`, chips('plugin', p.dependents, 12))}
    ${p.conflicts.length ? row('互斥', chips('plugin', p.conflicts)) : ''}
    ${row(`装配在 ${p.channels.length} 个渠道`, where || '<span class="none">没有渠道装配它</span>')}
    ${row('位置', `<code>${esc(p.repo === 'assembly' ? '组装仓/' : '')}${esc(p.path)}</code>${p.androidPackage ? `<br><code>${esc(p.androidPackage)}</code>` : ''}`)}
    ${relationSvg(arch, p) ? `<div class="relwrap"><div class="dl">关系图</div>${relationSvg(arch, p)}</div>` : ''}`
}

function twinRows(c) {
  if (c.officialId) {
    const par = c.parity
    const diff = par
      ? par.onlyPreview.length || par.onlyOfficial.length
        ? `${par.onlyPreview.length ? `<div class="sub"><span class="sublabel">预览多出</span>${chips('plugin', par.onlyPreview)}</div>` : ''}${par.onlyOfficial.length ? `<div class="sub"><span class="sublabel">预览缺少</span>${chips('plugin', par.onlyOfficial)}</div>` : ''}`
        : '<span class="good">与正式版插件完全一致</span>'
      : ''
    const contract = par?.byContract?.length
      ? row('按合同只在正式版', `${chips('plugin', par.byContract)}<span class="meta">广告只随官网版发布</span>`)
      : ''
    return `${row('对应正式版', chip('channel', c.officialId))}${diff ? row('与正式版对比', diff) : ''}${contract}`
  }
  if (c.previewIds?.length) return row('预览版', chips('channel', c.previewIds))
  return ''
}

function channelDetail(arch, c) {
  const plugins = c.plugins
    .map((id) => arch.plugins.find((p) => p.id === id))
    .filter(Boolean)
  const unknown = c.plugins.filter((id) => !arch.plugins.some((p) => p.id === id))
  const byGroup = GROUP_ORDER.map((g) => ({
    g,
    list: plugins.filter((p) => p.group === g),
  })).filter((x) => x.list.length)
  const listed = new Set(c.plugins)
  const lacking = plugins
    .flatMap((p) => p.requires.filter((r) => !listed.has(r)).map((r) => `${p.id} → ${r}`))
  return `<h2>${esc(c.id)}</h2>
    <div class="tags"><i class="tag ${c.product === 'commercial' ? 'commercial' : 'open'}">${esc(PRODUCT_LABEL[c.product])}</i>${c.preview ? '<i class="tag">预览</i>' : ''}${c.platform ? `<i class="tag">${esc(c.platform)}</i>` : ''}${c.tier ? `<i class="tag">${esc(c.tier)}</i>` : ''}${c.region ? `<i class="tag">${esc(c.region)}</i>` : ''}</div>
    ${issuesFor(arch, (i) => i.channel === c.id)}
    ${twinRows(c)}
    ${row('应用标识', `<code>${esc(c.applicationId || '—')}</code> ${c.versionSuffix ? `<code>${esc(c.versionSuffix)}</code>` : ''}`)}
    ${row('清单', `<code>${esc(c.repo === 'assembly' ? '组装仓/' : '')}${esc(c.path)}</code>`)}
    ${row(`插件（${c.plugins.length}）`, byGroup.map(({ g, list }) => `<div class="sub"><span class="sublabel">${esc(GROUP_LABEL[g])}</span>${list.map((p) => chip('plugin', p.id)).join('')}</div>`).join('') || '<span class="none">无</span>')}
    ${unknown.length ? row('未知插件', unknown.map((x) => `<code>${esc(x)}</code>`).join(' ')) : ''}
    ${lacking.length ? row('缺少的依赖', lacking.map((x) => `<code>${esc(x)}</code>`).join('<br>')) : ''}`
}

function pointDetail(arch, id) {
  const kernel = arch.kernel.extensionPoints.find((p) => p.id === id)
  const plug = arch.kernel.pluginPoints.find((p) => p.id === id)
  const bound = kernel ? kernel.boundPlugins : plug ? plug.boundPlugins : []
  return `<h2>${esc(id)}</h2>
    <div class="tags">${kernel ? `<i class="tag kernel">内核登记</i><i class="tag">${POLICY_LABEL[kernel.policy] || kernel.policy}</i><i class="tag">${STABILITY_LABEL[kernel.stability] || kernel.stability}</i>` : '<i class="tag warn">只在插件清单里</i>'}</div>
    ${row(`绑定它的插件（${bound.length}）`, chips('plugin', bound))}
    ${kernel ? row('位置', '<code>packages/plugin-api/src/points.ts</code>') : row('说明', '内核登记里没有这个扩展点，目前只靠插件清单的 slots 字段声明。')}`
}

export function renderDetail(arch, sel) {
  if (!sel) {
    return `<div class="detail-empty"><h2>点任意插件、渠道或扩展点</h2><p>这里显示它的依赖、被依赖、所在渠道和绑定的扩展点。</p></div>`
  }
  if (sel.kind === 'plugin') {
    const p = arch.plugins.find((x) => x.id === sel.id)
    return p ? pluginDetail(arch, p) : `<h2>${esc(sel.id)}</h2><p>当前树里没有这个插件。</p>`
  }
  if (sel.kind === 'channel') {
    const c = arch.channels.find((x) => x.id === sel.id)
    return c ? channelDetail(arch, c) : `<h2>${esc(sel.id)}</h2><p>当前树里没有这个渠道。</p>`
  }
  return pointDetail(arch, sel.id)
}

export function renderKernel(arch, sel) {
  const k = arch.kernel
  const card = (p, layer) =>
    `<button type="button" class="pt ${layer} ${sel?.kind === 'point' && sel.id === p.id ? 'sel' : ''}" data-select="point:${esc(p.id)}">
      <span class="ptid">${esc(p.id)}</span>
      ${p.policy ? `<i class="tag">${POLICY_LABEL[p.policy] || p.policy}</i><i class="tag ${p.stability}">${STABILITY_LABEL[p.stability] || p.stability}</i>` : '<i class="tag">插件层</i>'}
      <span class="ptbound">${p.boundPlugins.length ? esc(p.boundPlugins.slice(0, 3).join('、')) + (p.boundPlugins.length > 3 ? ` 等 ${p.boundPlugins.length} 个` : '') : '暂无插件绑定'}</span>
    </button>`
  return `<section class="layer kernel" data-testid="kernel-layer">
    <div class="layer-head"><h2>内核</h2><span class="meta">${k.extensionPoints.length} 个内核扩展点 · ${k.pluginPoints.length} 个插件层扩展点</span></div>
    ${k.pointsError ? `<p class="errline">${esc(k.pointsError)}</p>` : ''}
    <div class="pkgs">${k.packages.map((p) => `<span class="pkg ${p.role}"><b>${esc(p.id)}</b> ${esc(p.label)} · ${p.files} 个文件${p.role === 'tooling' ? ' · 不进安装包' : ''}</span>`).join('')}</div>
    <h3>内核扩展点</h3>
    <div class="pts">${k.extensionPoints.map((p) => card(p, 'kernel')).join('')}</div>
    ${k.pluginPoints.length ? `<h3>插件层扩展点 <span class="meta">由插件清单声明，内核登记里没有</span></h3><div class="pts">${k.pluginPoints.map((p) => card(p, 'plug')).join('')}</div>` : ''}
  </section>`
}

export function renderIssues(arch, open) {
  const errors = arch.issues.filter((i) => i.severity === 'error')
  const warns = arch.issues.filter((i) => i.severity === 'warn')
  const infos = arch.issues.filter((i) => i.severity === 'info')
  const byKind = (list) => {
    const map = new Map()
    for (const i of list) map.set(i.kind, [...(map.get(i.kind) || []), i])
    return map
  }
  const block = (title, list) =>
    [...byKind(list).entries()]
      .map(
        ([kind, items]) => `<div class="iss"><h4>${esc(ISSUE_LABEL[kind] || kind)} · ${items.length}</h4>
          ${items
            .map((i) => {
              const target = i.plugin ? `plugin:${i.plugin}` : i.channel ? `channel:${i.channel}` : i.other ? `point:${i.other}` : ''
              return target
                ? `<button type="button" class="issue" data-select="${esc(target)}">${esc(i.message)}</button>`
                : `<p class="issue">${esc(i.message)}</p>`
            })
            .join('')}</div>`,
      )
      .join('')
  const summary = errors.length
    ? `<b class="bad">${errors.length} 项需要处理</b>`
    : '<b class="good">没有需要处理的问题</b>'
  return `<details class="issues" data-testid="issues" ${open ? 'open' : ''}>
    <summary>装配检查 · ${summary} <span class="meta">${warns.length ? `${warns.length} 条差异 · ` : ''}另有 ${infos.length} 条提示</span></summary>
    <div class="issbody">${block('错误', errors)}${block('差异', warns)}${block('提示', infos)}</div>
  </details>`
}

