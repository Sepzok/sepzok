#!/usr/bin/env node
/**
 * guided-docs flows must not use lab / trial-page surfaces as delivery paths.
 * See ~/.cursor/rules/e2e-real-product-surface.mdc
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const FLOWS_DIR = join(root, 'e2e/guided-docs/flows')

/**
 * Affirmative lab *activation* only — mentions in deny-assertions/comments are OK
 * if they do not mount or click the lab.
 */
export const FORBIDDEN = [
  {
    id: 'pocket-saas-lab-query',
    re: /['"]pocket-saas-lab['"]\s*:/,
    label: "pocket-saas-lab query key (extra / URL mount)",
  },
  {
    id: 'dsh-saas-lab-root',
    re: /getByTestId\(\s*['"]dsh-saas-lab-root['"]\s*\)/,
    label: "getByTestId('dsh-saas-lab-root')",
  },
  {
    id: 'lab-open-control',
    re: /getByTestId\(\s*['"]lab-open-[a-z0-9-]+['"]\s*\)/,
    label: "getByTestId('lab-open-*')",
  },
  {
    id: 'pocket-saas-panel-query',
    re: /['"]pocket-saas-(?:node-home|mine-menu)['"]\s*:/,
    label: 'pocket-saas-node-home / mine-menu lab panel query key',
  },
  {
    id: 'trial-page-title',
    re: /title:\s*(?:locale\s*===\s*['"]en['"]\s*\?\s*)?['"`][^'"`]*(试验页|\(lab\))/i,
    label: 'flow title marks lab / 试验页',
  },
  {
    id: 'getByTestId-lab',
    re: /getByTestId\(\s*['"]lab-[a-z0-9-]+['"]\s*\)/,
    label: "getByTestId('lab-…')",
  },
]

/**
 * @param {string} dir
 * @param {(rel: string, src: string) => void} visit
 */
export function walkFlowSources(dir, visit) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const abs = join(dir, name)
    const st = statSync(abs)
    if (st.isDirectory()) {
      walkFlowSources(abs, visit)
      continue
    }
    if (!/\.(js|mjs|cjs|ts)$/.test(name)) continue
    if (name.endsWith('.test.js') || name.endsWith('.test.mjs')) continue
    const src = readFileSync(abs, 'utf8')
    visit(relative(root, abs), src)
  }
}

/**
 * @param {string} [flowsDir]
 * @returns {{ ok: true } | { ok: false, findings: Array<{ file: string, id: string, label: string }> }}
 */
export function checkE2eRealProductSurface(flowsDir = FLOWS_DIR) {
  /** @type {Array<{ file: string, id: string, label: string }>} */
  const findings = []
  walkFlowSources(flowsDir, (rel, src) => {
    for (const rule of FORBIDDEN) {
      if (rule.re.test(src)) {
        findings.push({ file: rel, id: rule.id, label: rule.label })
      }
    }
  })
  if (findings.length) return { ok: false, findings }
  return { ok: true }
}

function main() {
  const result = checkE2eRealProductSurface()
  if (!result.ok) {
    console.error('\ncheck-e2e-real-product-surface: lab / trial surface in guided-docs flows:\n')
    for (const f of result.findings) {
      console.error(`  ${f.file}: ${f.label} (${f.id})`)
    }
    console.error(
      '\nUse the real product path (host home / DSH formal view). See e2e-real-product-surface.mdc.\n',
    )
    process.exit(1)
  }
  console.log('check-e2e-real-product-surface: ok')
}

const thisFile = fileURLToPath(import.meta.url)
const argvPath = process.argv[1] ? resolve(process.argv[1]) : ''
if (argvPath && pathToFileURL(argvPath).href === pathToFileURL(thisFile).href) {
  main()
}
