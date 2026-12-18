import type { ChatToolDef } from '../chatClient'
import type { PocketApp } from '../../types'
import { unknownToolMessage } from '../agent/tools/unknownTool.ts'
import { formatAppIconList } from '../appIcons/catalog.ts'
import { formatAppIconListWithPaintPresets } from '../appIcons/paintPresets.ts'
import {
  formatIconSearchResults,
  searchIconifyIcons,
} from '../appIcons/iconCache.ts'
import { isHomeApp } from '../homes'
import { t } from '../i18n/runtime.ts'
import { isArchived, listCategoryNames } from '../libraryOrg'
import {
  appToAssistantSummary,
  parseMutationPlan,
  validateMutationsAgainstApps,
  type MutationPlan,
} from './mutations'

export const LIBRARY_ASSISTANT_TOOLS: ChatToolDef[] = [
  {
    type: 'function',
    function: {
      name: 'list_library_apps',
      description:
        '列出应用库摘要（可含归档）。含 id/name/description/category/icon/orientation/theme/share/capabilities/openCount 等。',
      parameters: {
        type: 'object',
        properties: {
          includeArchived: {
            type: 'boolean',
            description: '是否包含已归档应用，默认 false',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_icons',
      description:
        '列出内置种子图标 id（线框图标，非 emoji）。换图标前可先看；更多用 search_icons。',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_icons',
      description:
        '按关键词搜索内置 Lucide 图标 id。找到后用 propose_mutations 的 set_icon。',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: '搜索词，如 alarm、shopping、hospital',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_mutations',
      description:
        '提交整理计划供用户确认。mutations 至少一条。允许 set_category | set_meta | set_icon | archive | restore；禁止 purge。无变更时不要调用本工具。',
      parameters: {
        type: 'object',
        properties: {
          rationale: { type: 'string', description: '简短中文理由' },
          mutations: {
            type: 'array',
            minItems: 1,
            items: {
              type: 'object',
              properties: {
                op: {
                  type: 'string',
                  enum: [
                    'set_category',
                    'set_meta',
                    'set_icon',
                    'archive',
                    'restore',
                  ],
                },
                id: { type: 'string' },
                category: {
                  type: 'string',
                  description: 'set_category 时必填',
                },
                name: { type: 'string', description: 'set_meta：新名称' },
                description: {
                  description: 'set_meta：描述；null 清空',
                  anyOf: [{ type: 'string' }, { type: 'null' }],
                },
                preferredOrientation: {
                  description:
                    'set_meta：any|landscape|portrait；null 清除',
                  anyOf: [
                    {
                      type: 'string',
                      enum: ['any', 'landscape', 'portrait'],
                    },
                    { type: 'null' },
                  ],
                },
                themeColor: {
                  description: 'set_meta：#hex；null 清除',
                  anyOf: [{ type: 'string' }, { type: 'null' }],
                },
                colorScheme: {
                  description: 'set_meta：light|dark；null 清除',
                  anyOf: [
                    { type: 'string', enum: ['light', 'dark'] },
                    { type: 'null' },
                  ],
                },
                acceptShare: {
                  description:
                    'set_meta：{ mimeTypes }；null 清除；禁 */*',
                  anyOf: [
                    {
                      type: 'object',
                      properties: {
                        mimeTypes: {
                          type: 'array',
                          items: { type: 'string' },
                          minItems: 1,
                        },
                      },
                      required: ['mimeTypes'],
                    },
                    { type: 'null' },
                  ],
                },
                requestedCapabilities: {
                  description:
                    'set_meta：能力声明数组；null 清除。偏保守，勿臆造',
                  anyOf: [
                    {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          connectionId: { type: 'string' },
                          provider: { type: 'string' },
                          capabilities: {
                            type: 'array',
                            items: { type: 'string' },
                            minItems: 1,
                          },
                          description: { type: 'string' },
                        },
                        required: ['capabilities'],
                      },
                    },
                    { type: 'null' },
                  ],
                },
                clear: {
                  type: 'boolean',
                  description: 'set_icon：true 清除图标',
                },
                iconId: {
                  type: 'string',
                  description: 'set_icon：图标 id（list_icons / search_icons）',
                },
                color: {
                  type: 'string',
                  description: 'set_icon：前景色 #hex 或 currentColor',
                },
                background: {
                  type: 'string',
                  description: 'set_icon：底色 #hex',
                },
              },
              required: ['op', 'id'],
            },
          },
        },
        required: ['mutations'],
      },
    },
  },
]

export type LibraryToolResult =
  | { kind: 'list'; content: string }
  | { kind: 'propose'; plan: MutationPlan; content: string }
  | { kind: 'error'; content: string }

export async function executeLibraryTool(
  name: string,
  argsJson: string,
  apps: PocketApp[],
): Promise<LibraryToolResult> {
  let args: Record<string, unknown> = {}
  try {
    args = argsJson ? (JSON.parse(argsJson) as Record<string, unknown>) : {}
  } catch {
    return { kind: 'error', content: '工具参数不是合法 JSON' }
  }

  if (name === 'list_library_apps') {
    const includeArchived = Boolean(args.includeArchived)
    const business = apps.filter((a) => !isHomeApp(a))
    const filtered = includeArchived
      ? business
      : business.filter((a) => !isArchived(a))
    const payload = {
      categories: listCategoryNames(filtered),
      apps: filtered.map(appToAssistantSummary),
    }
    return { kind: 'list', content: JSON.stringify(payload) }
  }

  if (name === 'list_icons') {
    return {
      kind: 'list',
      content: formatAppIconListWithPaintPresets(formatAppIconList()),
    }
  }

  if (name === 'search_icons') {
    const query = typeof args.query === 'string' ? args.query : ''
    if (!query.trim()) {
      return { kind: 'error', content: 'search_icons 需要 query' }
    }
    try {
      const hits = await searchIconifyIcons(query)
      return {
        kind: 'list',
        content: formatIconSearchResults(hits, query.trim()),
      }
    } catch (err) {
      return {
        kind: 'error',
        content: err instanceof Error ? err.message : String(err),
      }
    }
  }

  if (name === 'propose_mutations') {
    try {
      const plan = parseMutationPlan(args)
      if (!plan.mutations.length) {
        // Soft guidance for the model — do not surface as a user-visible error.
        return {
          kind: 'list',
          content: JSON.stringify({
            ok: false,
            code: 'empty_mutations',
            hint: t('library.assistant.error.emptyMutations'),
          }),
        }
      }
      const { ok, errors } = validateMutationsAgainstApps(plan.mutations, apps)
      if (errors.length) {
        return {
          kind: 'error',
          content: errors.join('；'),
        }
      }
      const resolved: MutationPlan = {
        mutations: ok,
        rationale: plan.rationale,
      }
      return {
        kind: 'propose',
        plan: resolved,
        content: JSON.stringify({
          ok: true,
          count: resolved.mutations.length,
          rationale: resolved.rationale || '',
        }),
      }
    } catch (err) {
      return {
        kind: 'error',
        content: err instanceof Error ? err.message : String(err),
      }
    }
  }

  return {
    kind: 'error',
    content: unknownToolMessage(
      name,
      LIBRARY_ASSISTANT_TOOLS.map((tool) => tool.function.name),
    ),
  }
}
