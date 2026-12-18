#!/usr/bin/env node
// zh-CN copy deny-list (zh-calque table). Only multi-character phrases; single
// characters are never banned. Counts may only go down.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRatchet } from './lib/ratchet.mjs'
import { trackedSourceFiles } from './lib/tracked-source.mjs'

const ROOT = join(fileURLToPath(import.meta.url), '..', '..')
export const DENY = [
  '这一页', '没做成', '没写成', '没画成', '没想成', '没改成', '没想出', '没读到', '没写上', '没发出去',
  '没装上', '没送出', '没清掉', '跑长', '水位', '读稿壳', '预览壳', '轻应用壳', '挂载壳', '安静简报',
  '模板货架', '应用货架', '联邦协议', '重生变体', '重生产品', '独立播放器', '播放器模板', '墙钟',
]
const ALLOW = ['外壳']

export function zhCalqueFiles(root = ROOT) {
  const locale = trackedSourceFiles(root, ['.ts'], ['src/lib/i18n/locales/zh-CN'])
  const pluginCopy = trackedSourceFiles(root, ['.ts', '.tsx', '.mjs', '.js', '.json']).filter(
    (file) => (file.startsWith('plugins/') || file.startsWith('packages/')) && file.includes('/i18n/'),
  )
  return [...new Set([...locale, ...pluginCopy])]
}

export function zhCalqueCounts(root = ROOT) {
  /** @type {Record<string, number>} */
  const counts = {}
  for (const phrase of DENY) counts[phrase] = 0
  for (const file of zhCalqueFiles(root)) {
    let text = readFileSync(join(root, file), 'utf8')
    for (const ok of ALLOW) text = text.split(ok).join('')
    for (const phrase of DENY) counts[phrase] += text.split(phrase).length - 1
  }
  return counts
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(runRatchet('check-zh-calque', zhCalqueCounts()))
}
