import { RECORDS_V2_JS } from './starterRecords.ts'
import type { PocketApp } from '../../types.ts'
import {
  DEFAULT_PACKAGE_VERSION,
  derivedUserPackageKey,
} from '../packageIdentity.ts'
import { newId } from '../id.ts'
import { EMPTY_STARTER_ATTR, EMPTY_STARTER_CSS } from '../studio/emptyStarter.ts'

/** Fallback when the caller has no i18n (CLI). Matches zh-CN `errors.db.emptyAppHint`. */
export const DEFAULT_EMPTY_APP_HINT =
  '在对话里描述你想要的功能，随造会生成可直接运行的代码。'

export const MAX_CREATE_APP_NAME_LEN = 64

export function normalizeCreateAppName(raw: string): string {
  const name = String(raw ?? '').trim()
  if (!name) throw new Error('名称不能为空')
  if (name.length > MAX_CREATE_APP_NAME_LEN) {
    throw new Error(`名称最多 ${MAX_CREATE_APP_NAME_LEN} 个字`)
  }
  return name
}

export function buildEmptyApp(opts: {
  name: string
  hint: string
  now?: number
  id?: string
}): PocketApp {
  const now = opts.now ?? Date.now()
  const name = opts.name
  const hint = opts.hint
  const id = opts.id ?? newId('app')
  return {
    id,
    name,
    description: '',
    packageKey: derivedUserPackageKey(id),
    packageVersion: DEFAULT_PACKAGE_VERSION,
    files: {
      'index.html': `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <title>${name}</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main id="app" ${EMPTY_STARTER_ATTR}="1">
    <h1>${name}</h1>
    <p>${hint}</p>
  </main>
  <script type="module" src="./main.js"></script>
</body>
</html>`,
      'styles.css': EMPTY_STARTER_CSS,
      'shared/records.js': RECORDS_V2_JS,
      'main.js': `// await records.add({title}); await records.list(); await records.state.get(key, defaultValue)
console.log('Sepzok app ready');`,
    },
    entry: 'index.html',
    messages: [],
    createdAt: now,
    updatedAt: now,
    role: 'app',
  }
}
