import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

/**
 * Official-model quota is 额度 in every Chinese string a user can read (the 积分 row of the zh
 * calque table). Covers the whole zh-CN locale tree and the zh-CN legal pages, so a new key or a
 * new phrasing cannot bring 积分 or 点数 back. Engineering ids (`points`, `pointsGate`) are not
 * Chinese copy and are not scanned. 点数 is a quota word here; 节点数据 / 站点数据 are not.
 *
 * Wire sentences that already shipped apps match on live in src/lib/chatClient.ts,
 * chatClientTransient.ts and diagnostics/userFacingError.ts (not scanned: they are regexes,
 * not copy).
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '../../..')

const BANNED = [
  { id: '积分', re: /积分/ },
  { id: '点数', re: /(?<!节)点数(?!据)/ },
]

export function findQuotaWordingHits(text: string): Array<{ line: number; id: string }> {
  const hits: Array<{ line: number; id: string }> = []
  text.split(/\r?\n/).forEach((line, i) => {
    for (const ban of BANNED) {
      if (ban.re.test(line)) {
        hits.push({ line: i + 1, id: ban.id })
        break
      }
    }
  })
  return hits
}

function walk(dir: string, ext: RegExp): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) out.push(...walk(path, ext))
    else if (ext.test(name) && !name.includes('.test.')) out.push(path)
  }
  return out
}

describe('zh-CN quota wording', () => {
  it('flags 积分 and 点数 and lets ordinary words through', () => {
    assert.deepEqual(findQuotaWordingHits('获取积分\n本月剩余点数\n节点数据目录\n额度已用完'), [
      { line: 1, id: '积分' },
      { line: 2, id: '点数' },
    ])
  })

  it('has no 积分 or 点数 in the zh-CN locale tree or legal pages', () => {
    const files = [
      ...walk(join(root, 'src/lib/i18n/locales/zh-CN'), /\.ts$/),
      ...walk(join(root, 'public/legal/zh-CN'), /\.html$/),
    ]
    assert.ok(files.length > 5, 'zh-CN copy files found')
    const found: string[] = []
    for (const file of files) {
      for (const hit of findQuotaWordingHits(readFileSync(file, 'utf8'))) {
        found.push(`${relative(root, file)}:${hit.line} [${hit.id}]`)
      }
    }
    assert.deepEqual(found, [])
  })
})
