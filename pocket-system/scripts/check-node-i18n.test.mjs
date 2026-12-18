import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { nodeI18nProblems } from './check-node-i18n.mjs'

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'node-i18n-'))
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), text)
  }
  return dir
}

const HOST_ZH = "export const hostZh = {\n  'core.title': '标题',\n  'node.only': '仅节点',\n}\n"
const HOST_EN = "export const hostEn = {\n  'core.title': 'Title',\n  'node.only': 'Node only',\n}\n"
const CORE_USE = "t('core.title')\n"
const NODE_USE = "t('node.only')\n"
const SOURCES = ['src/app.ts', 'plugins/node-mine/web/Panel.ts']

function run(extra = {}) {
  const dir = fixture({
    'src/lib/i18n/locales/zh-CN/a.ts': HOST_ZH,
    'src/lib/i18n/locales/en/a.ts': HOST_EN,
    'src/app.ts': CORE_USE,
    'plugins/node-mine/web/Panel.ts': NODE_USE,
    ...extra,
  })
  try {
    return nodeI18nProblems(dir, SOURCES)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('a host key used only by a node plugin is reported', () => {
  const problems = run()
  assert.equal(problems.length, 1)
  assert.match(problems[0], /host catalog key node\.only is used only by node plugins/)
})

test('an operation-doc flow reading a node key does not keep it in the host catalog', () => {
  const dir = fixture({
    'src/lib/i18n/locales/zh-CN/a.ts': HOST_ZH,
    'src/lib/i18n/locales/en/a.ts': HOST_EN,
    'src/app.ts': CORE_USE,
    'plugins/node-mine/web/Panel.ts': NODE_USE,
    'e2e/guided-docs/flows/join/index.js': "hostCopy(locale, 'node.only')\n",
  })
  try {
    const problems = nodeI18nProblems(dir, [...SOURCES, 'e2e/guided-docs/flows/join/index.js'])
    assert.equal(problems.length, 1)
    assert.match(problems[0], /host catalog key node\.only is used only by node plugins/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a host key that core also uses stays', () => {
  const problems = run({ 'src/app.ts': "t('core.title')\nt('node.only')\n" })
  assert.deepEqual(problems, [])
})

test('a template prefix used by core keeps the key in the host catalog', () => {
  const problems = run({ 'src/app.ts': "t('core.title')\nt(`node.${kind}`)\n" })
  assert.deepEqual(problems, [])
})

test('moved keys live in the plugin, with both locales and matching text', () => {
  const clean = {
    'src/lib/i18n/locales/zh-CN/a.ts': "export const hostZh = {\n  'core.title': '标题',\n}\n",
    'src/lib/i18n/locales/en/a.ts': "export const hostEn = {\n  'core.title': 'Title',\n}\n",
    'plugins/node-mine/web/i18n/zh-CN.ts': "export const z = {\n  'node.only': '仅节点',\n}\n",
    'plugins/node-mine/web/i18n/en.ts': "export const e = {\n  'node.only': 'Node only',\n}\n",
  }
  assert.deepEqual(run(clean), [])
  assert.match(
    run({ ...clean, 'plugins/node-mine/web/i18n/en.ts': 'export const e = {}\n' }).join('\n'),
    /node-mine i18n has node\.only in zh-CN but not in en/,
  )
  assert.match(
    run({
      ...clean,
      'plugins/node-mine/web/i18n/zh-CN.ts': "export const z = {\n  'node.only': '仅节点',\n  'core.title': '重复',\n}\n",
      'plugins/node-mine/web/i18n/en.ts': "export const e = {\n  'node.only': 'Node only',\n  'core.title': 'Dup',\n}\n",
    }).join('\n'),
    /node-mine i18n key core\.title is already in the host zh-CN catalog/,
  )
})

const MOVED = {
  'src/lib/i18n/locales/zh-CN/a.ts': "export const hostZh = {\n  'core.title': '标题',\n}\n",
  'src/lib/i18n/locales/en/a.ts': "export const hostEn = {\n  'core.title': 'Title',\n}\n",
  'plugins/node-mine/web/i18n/zh-CN.ts': "export const z = {\n  'node.only': '仅节点',\n}\n",
  'plugins/node-mine/web/i18n/en.ts': "export const e = {\n  'node.only': 'Node only',\n}\n",
  'plugins/node-mine/plugin.json': '{"id":"node-mine","requires":[]}\n',
  'plugins/node-linked/plugin.json': '{"id":"node-linked","requires":[]}\n',
  'plugins/node-hosted/plugin.json': '{"id":"node-hosted","requires":["node-mine"]}\n',
}

function runMoved(uses) {
  const sources = Object.keys(uses)
  const dir = fixture({ ...MOVED, ...uses })
  try {
    return nodeI18nProblems(dir, sources)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('a plugin key is used by its owner and by plugins that require the owner', () => {
  assert.deepEqual(
    runMoved({
      'plugins/node-mine/web/Panel.ts': "t('node.only')\n",
      'plugins/node-hosted/web/View.ts': "t('node.only')\n",
    }),
    [],
  )
})

test('a plugin key used by core or by a plugin that does not require the owner is reported', () => {
  const core = runMoved({ 'src/app.ts': "t('node.only')\n" })
  assert.equal(core.length, 1)
  assert.match(core[0], /src\/app\.ts is outside the node plugins and uses node\.only/)
  const sibling = runMoved({ 'plugins/node-linked/web/View.ts': "t('node.only')\n" })
  assert.equal(sibling.length, 1)
  assert.match(sibling[0], /plugins\/node-linked\/web\/View\.ts uses node\.only, which node-mine carries and node-linked does not require/)
})

test('two plugins may carry a key only with the same text', () => {
  const base = {
    'src/lib/i18n/locales/zh-CN/a.ts': "export const hostZh = {\n  'core.title': '标题',\n}\n",
    'src/lib/i18n/locales/en/a.ts': "export const hostEn = {\n  'core.title': 'Title',\n}\n",
    'plugins/node-mine/web/i18n/zh-CN.ts': "export const z = {\n  'node.only': '仅节点',\n}\n",
    'plugins/node-mine/web/i18n/en.ts': "export const e = {\n  'node.only': 'Node only',\n}\n",
    'plugins/node-base/web/i18n/zh-CN.ts': "export const z = {\n  'node.only': '仅节点',\n}\n",
    'plugins/node-base/web/i18n/en.ts': "export const e = {\n  'node.only': 'Node only',\n}\n",
  }
  assert.deepEqual(run(base), [])
  const diff = run({
    ...base,
    'plugins/node-base/web/i18n/zh-CN.ts': "export const z = {\n  'node.only': '另一句',\n}\n",
  })
  assert.equal(diff.length, 1)
  assert.match(diff[0], /^node\.only has different zh-CN text in node-(base and node-mine|mine and node-base)$/)
})
