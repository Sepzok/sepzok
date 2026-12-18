/**
 * Print every plugin root, the plugins and channels each root owns.
 * Discovery is not installation: a plugin ships only when a channel names it.
 */
import { join, sep } from 'node:path'
import { loadAllPlugins, loadChannelsByRoot, pluginRoots } from './plugin-roots.mjs'

import { rootTier } from './plugin-lock.mjs'

const ROLE_LABEL = { open: '本仓', assembly: '组装仓', external: '外部根' }
const VIA_LABEL = { env: '环境变量', sibling: '同级目录', lock: '版本锁' }

function describeRoot(row) {
  const label = ROLE_LABEL[row.role] ?? row.role
  const via = row.via ? `（来源：${VIA_LABEL[row.via] ?? row.via}）` : ''
  const name = row.name ? ` 名称：${row.name}` : ''
  const tier = rootTier(row)
  const tierLabel = tier ? ` 档位：${tier}` : ''
  return `- ${label}${via}${name}${tierLabel}\n  路径：${row.path}`
}

function main() {
  const input = {}
  const rows = pluginRoots(input)
  const plugins = loadAllPlugins(input)
  const channelRows = loadChannelsByRoot(input)

  const pluginsByRoot = new Map(rows.map((row) => [row.path, []]))
  for (const [id, manifest] of plugins) {
    const owner = rows.find((row) => manifest.dir.startsWith(join(row.path, 'plugins') + sep))
    if (!owner) throw new Error(`plugin ${id} at ${manifest.dir} is outside every root`)
    pluginsByRoot.get(owner.path).push(id)
  }

  console.log('插件根：')
  for (const row of rows) {
    const pluginIds = pluginsByRoot.get(row.path).sort()
    const channelRow = channelRows.find((item) => item.root === row.path)
    const channelIds = (channelRow?.channels ?? []).map((channel) => channel.id).sort()
    console.log(describeRoot(row))
    console.log(`  插件：${pluginIds.length ? pluginIds.join('、') : '（无）'}`)
    console.log(`  渠道：${channelIds.length ? channelIds.join('、') : '（无）'}`)
  }
  console.log('')
  console.log('发现不等于装入：只有渠道 plugins 数组点名的插件才进安装包。')
}

try {
  main()
} catch (err) {
  console.error(`plugin:roots 失败：${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
}
