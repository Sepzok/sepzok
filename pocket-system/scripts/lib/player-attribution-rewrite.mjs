/**
 * One rewriter for the pack template. Host sources stay as they are.
 * Holds: light-app `window.sepzok` / `sepzok.<api>`, the open-source host
 * package (share authority, not a publisher), and the download hostnames.
 */
import { readFileSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadCommercialCatalog, resolveAssemblyRoot } from '../../packages/plugin-tools/assembly-root.mjs'
import { loadShelfHostingHosts } from '../../packages/plugin-tools/shelf-hosts.mjs'

const here = dirname(fileURLToPath(import.meta.url))

/**
 * hostedHosts are the official download hosts from the private shelf plugin.
 * Open builds (no SEPZOK_ASSEMBLY_ROOT) have none to rewrite, so the list is empty.
 * @param {string | null} [assemblyRoot]
 */
export function loadPlayerRuntimePackage(assemblyRoot = resolveAssemblyRoot()) {
  const spec = JSON.parse(readFileSync(join(here, 'player-runtime-package.json'), 'utf8'))
  const hostedHosts = assemblyRoot ? loadShelfHostingHosts(assemblyRoot) : []
  const shelfSource = assemblyRoot
    ? realpathSync(join(assemblyRoot, loadCommercialCatalog(assemblyRoot).shelfPluginKotlin))
    : null
  return { ...spec, hostedHosts, shelfSource }
}

const BRAND_PAIRS = [
  ['SEPZOK', 'PACKRUN'],
  ['SEPZAP', 'PACKRUN'],
  ['ZAOGET', 'PACKRUN'],
  ['SUIZAO', 'PACKRUN'],
  ['Sepzok', 'Packrun'],
  ['Sepzap', 'Packrun'],
  ['ZaoGet', 'Packrun'],
  ['Suizao', 'Packrun'],
  ['sepzok', 'packrun'],
  ['sepzap', 'packrun'],
  ['zaoget', 'packrun'],
  ['suizao', 'packrun'],
  ['随造', ''],
  ['造格', ''],
]

// The Android shelf stores its base independently of the relative engine
// paths. Protect only these declarations in the catalog's own Kotlin source.
function holdShelfDownloads(text, hosts, hold) {
  const root = /\bconst val ROOT\s*=\s*"([^"]+)"/
  const list = /\bval HOSTS:\s*Set<String>\s*=\s*setOf\(([^)]*)\)/
  const base = text.match(root)?.[1]
  const members = text.match(list)?.[1]
  if (base !== 'https://' + hosts[0] || !members || hosts.some(host => !members.includes('"' + host + '"'))) {
    throw new Error('Player shelf ROOT and HOSTS must match the configured download hosts')
  }
  return text
    .replace(root, declaration => hold(declaration))
    .replace(list, () => hold('val HOSTS: Set<String> = setOf(' + hosts.map(host => JSON.stringify(host)).join(', ') + ')'))
}

export function rewritePlayerAttribution(text, spec = loadPlayerRuntimePackage(), sourceFile) {
  let s = String(text)
  const pkg = String(spec.packageName)
  const pkgUnderscore = pkg.replaceAll('.', '_')
  s = s.split('app.sepzok.runtime').join(pkg)
  s = s.split('app_sepzok_runtime').join(pkgUnderscore)

  const holds = []
  const hold = (value) => {
    const token = `\u0000H${holds.length}\u0000`
    holds.push(value)
    return token
  }
  // A shelf can share the publisher's domain. Keep download URLs intact
  // without treating the site root or unrelated pages as engine downloads.
  const hostedHosts = spec.hostedHosts || []
  if (spec.shelfSource && sourceFile?.endsWith('.kt') && realpathSync(sourceFile) === spec.shelfSource) {
    s = holdShelfDownloads(s, hostedHosts, hold)
  }
  s = s.replace(
    /https:\/\/([^/\s"']+)(?=\/(?:llm|llm-packs|image-packs)(?:\/|[?#\s"']|$))/g,
    (url, host) => hostedHosts.includes(host) ? hold(url) : url,
  )
  s = s.split('sepzok.com').join('packrun.com')
  s = s.split('Sepzok.com').join('Packrun.com')
  const exact = [String(spec.hostSharePackage), ...hostedHosts]
  for (const item of exact) {
    if (item) s = s.split(item).join(hold(item))
  }
  s = s.replace(/window\.sepzok/g, () => hold('window.sepzok'))
  s = s.replace(/(?<![.\w])sepzok\.(?!com\b)(?=[A-Za-z_])/g, () =>
    hold('sepzok.'),
  )
  // Light-app contract: package format, connection ids, and event names.
  // Update channel path names stay rewritable.
  s = s.replace(
    /(?<![.\w])sepzok-(?!update\b|store\b)[A-Za-z0-9-]+/g,
    (match) => hold(match),
  )
  s = s.replace(/(?<=\.)sepzok(?=\.json\b)/g, () => hold('sepzok'))
  for (const [from, to] of BRAND_PAIRS) s = s.split(from).join(to)
  holds.forEach((value, i) => {
    s = s.split(`\u0000H${i}\u0000`).join(value)
  })
  return s
}
