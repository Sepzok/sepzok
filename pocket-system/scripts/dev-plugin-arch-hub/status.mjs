/**
 * Plan progress for the plugin-architecture board.
 * Reads the Cursor plan frontmatter; architecture itself comes from model.mjs.
 */
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

export const PLUGIN_ARCH_PORT_DEFAULT = 39190

export const DEFAULT_PLAN_REL =
  '.cursor/plans/渠道插件化开源_309ea272.plan.md'

/** Fixed phase labels for the board (ids match plan todos). */
export const PHASE_META = [
  {
    id: 'p1-contract',
    title: '合同与对账',
    summary: '插件 / 渠道清单、能力表、旧 id 对照',
  },
  {
    id: 'p2-kernel',
    title: '插件内核',
    summary: 'SDK、扩展点、统一桥、装配与试点',
  },
  {
    id: 'p3-capability-split',
    title: '开源能力迁移',
    summary: '设备与创作等能力进插件目录',
  },
  {
    id: 'p4-ondevice',
    title: '本机模型三层',
    summary: '基础、引擎、模型家族；清单生成',
  },
  {
    id: 'p5-services-ads',
    title: '商业服务与广告',
    summary: '账号、支付、推送、分析、广告等',
  },
  {
    id: 'p6-channels',
    title: '开源渠道',
    summary: '开源版 / 开源实验版与预览；内核可启动',
  },
  {
    id: 'p7-public-private',
    title: '公开与私有组装',
    summary: '商业插件进组装仓；公开树黑名单归零',
  },
  {
    id: 'p8-apple-native',
    title: '苹果原生装配',
    summary: 'iOS / macOS 按清单引入插件源码',
  },
  {
    id: 'guards',
    title: '守卫全集',
    summary: '引用方向、核心零改动、黑名单、预算',
  },
]

/**
 * @param {string} [envPath]
 * @param {string} [home]
 */
export function resolvePlanPath(envPath, home = homedir()) {
  const fromEnv = String(envPath || '').trim()
  if (fromEnv) return resolve(fromEnv)
  return join(home, DEFAULT_PLAN_REL)
}

/**
 * @param {string} markdown
 * @returns {{ id: string, content: string, status: string }[]}
 */
export function parsePlanTodos(markdown) {
  const fence = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!fence) return []
  const block = fence[1]
  /** @type {{ id: string, content: string, status: string }[]} */
  const out = []
  let cur = null
  for (const line of block.split(/\r?\n/)) {
    const id = line.match(/^\s*-\s+id:\s*(\S+)\s*$/)
    if (id) {
      cur = { id: id[1], content: '', status: 'pending' }
      out.push(cur)
      continue
    }
    if (!cur) continue
    const content = line.match(/^\s+content:\s*(.+)\s*$/)
    if (content) {
      cur.content = content[1].trim()
      continue
    }
    const status = line.match(/^\s+status:\s*(\S+)\s*$/)
    if (status) cur.status = status[1]
  }
  return out
}

/**
 * @param {{
 *   planPath?: string | null
 *   planMarkdown?: string | null
 *   now?: string
 * }} opts
 */
export function buildPluginArchStatus(opts) {
  const planPath =
    opts.planPath === null
      ? null
      : opts.planPath
        ? resolve(opts.planPath)
        : resolvePlanPath(process.env.PLUGIN_ARCH_PLAN)

  /** @type {{ path: string, found: boolean, todos: { id: string, content: string, status: string }[] }} */
  let plan = { path: planPath || '', found: false, todos: [] }
  if (planPath && opts.planMarkdown != null) {
    plan = {
      path: planPath,
      found: true,
      todos: parsePlanTodos(String(opts.planMarkdown)),
    }
  } else if (planPath && existsSync(planPath)) {
    plan = {
      path: planPath,
      found: true,
      todos: parsePlanTodos(readFileSync(planPath, 'utf8')),
    }
  }

  const todoById = new Map(plan.todos.map((t) => [t.id, t]))
  const phases = PHASE_META.map((meta) => {
    const t = todoById.get(meta.id)
    return {
      id: meta.id,
      title: meta.title,
      summary: meta.summary,
      status: t?.status || (plan.found ? 'unknown' : 'unread'),
      content: t?.content || '',
    }
  })

  const counts = {
    completed: phases.filter((p) => p.status === 'completed').length,
    inProgress: phases.filter((p) => p.status === 'in_progress').length,
    pending: phases.filter(
      (p) => p.status === 'pending' || p.status === 'unread' || p.status === 'unknown',
    ).length,
  }

  return {
    generatedAt: opts.now || new Date().toISOString(),
    title: '插件架构',
    sideChat: {
      planName: '渠道插件化开源',
      conversationId: '20552d13-c846-4ad4-bece-442889f5c96f',
    },
    plan,
    phases,
    counts,
  }
}
