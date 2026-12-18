import assert from 'node:assert/strict'
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, it } from 'node:test'
import {
  allowOfficialHostUrl,
  isSepzokOfficialUrl,
  officialSettingsPageBlocked,
  settingsPageWithoutOfficialAccount,
} from './officialNetwork.ts'
import { isSepzokOfficialHost, officialNetworkAllowed } from './officialNetworkGate.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../../..')

describe('official network compile flag', () => {
  const key = '__POCKET_CLOUD_BUILD__'
  const g = globalThis as Record<string, unknown>

  afterEach(() => {
    delete g[key]
  })

  it('removes official hosts unless the flag is true', () => {
    delete g[key]
    assert.equal(officialNetworkAllowed(), false)
    g[key] = 'yes'
    assert.equal(officialNetworkAllowed(), false)
    g[key] = false
    assert.equal(officialNetworkAllowed(), false)
    g[key] = true
    assert.equal(officialNetworkAllowed(), true)
  })
})

describe('official host guard', () => {
  it('recognizes no official host when the shelf plugin is absent', () => {
    const urls = [
      'https://packs.example.test/ondevice-models/a.gguf',
      'https://api.example.test/a',
      'https://www.modelscope.cn/models/example/resolve/main/model.gguf',
      'https://github.com/example/model/releases/download/v1/model.gguf',
    ]
    for (const url of urls) {
      assert.equal(isSepzokOfficialUrl(url), false, url)
      assert.equal(allowOfficialHostUrl(url, false), url, url)
    }
    assert.equal(isSepzokOfficialHost('cdn.example.test', ['example.test']), true)
    assert.equal(isSepzokOfficialHost('example.test', ['example.test']), true)
    assert.equal(isSepzokOfficialHost('other.test', ['example.test']), false)
  })

  it('sends account and official-model pages to 自备密钥 when the network is off', () => {
    assert.equal(settingsPageWithoutOfficialAccount('online-account', false), 'ai')
    assert.equal(settingsPageWithoutOfficialAccount('online-account', true), 'online-account')
    assert.equal(officialSettingsPageBlocked('online-webhook', false), false)
    assert.equal(officialSettingsPageBlocked('account-cloud', false), true)
  })

  it('wires the guard into settings, catalogs, downloads, and display speech', () => {
    const settings = readFileSync(join(root, 'src/views/SettingsView.tsx'), 'utf8')
    const nav = readFileSync(join(root, 'src/app/useAppNavigation.ts'), 'utf8')
    const hub = readFileSync(join(root, 'src/components/AiHubPanel.tsx'), 'utf8')
    const catalogs = readFileSync(join(root, 'src/lib/cloud/catalogs.ts'), 'utf8')
    const packs = readFileSync(join(root, 'src/lib/ondevice/packDownload.ts'), 'utf8')
    assert.match(settings, /officialSettingsPageBlocked/)
    assert.match(settings, /target === 'online-account'/)
    assert.match(nav, /settingsPageWithoutOfficialAccount/)
    assert.match(nav, /settingsPage === 'online-account'/)
    assert.match(hub, /official && officialNetworkAllowed\(\)/)
    assert.match(catalogs, /refuseOfficialCatalog/)
    assert.match(packs, /refuseBlockedOfficialPackDownload/)
  })

  it('does not hardcode hosted peer hostnames', () => {
    const banned = ['peer.' + 'sepzok.com', 'peer.en.' + 'sepzok.com', 'mine.' + 'sepzok.com']
    const skip = new Set(['node_modules', 'dist', '.git', 'vendor', 'tnd', 'build', '.gradle', 'assets', 'www'])
    const hits: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (skip.has(name)) continue
        const path = join(dir, name)
        let st
        try {
          st = lstatSync(path)
        } catch (err) {
          if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
            continue
          }
          throw err
        }
        if (st.isDirectory()) {
          walk(path)
          continue
        }
        if (!/\.(ts|tsx|kt|kts|mjs|js|md)$/.test(name)) continue
        const text = readFileSync(path, 'utf8')
        if (banned.some((host) => text.includes(host))) hits.push(path)
      }
    }
    walk(root)
    assert.deepEqual(hits, [])
  })
})
