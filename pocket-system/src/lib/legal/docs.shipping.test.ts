import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  loadCommercialCatalog,
  requireAssemblyRoot,
  resolveAssemblyRoot,
} from '../../../packages/plugin-tools/assembly-root.mjs'
import { installChannelSlot } from '../capability/query.ts'
import {
  LEGAL_CONSENT_DOCS,
  LEGAL_DOCS_VERSION,
  LEGAL_DOCS_VERSION_EN,
  legalDocPath,
  legalDocsVersion,
} from './docs.ts'

const legalRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../public/legal')
const publicRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../public')

const assemblySkip = resolveAssemblyRoot()
  ? false
  : 'Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout (ad-network names come from its catalog).'

/** Vendor tokens of every ad-network plugin the commercial catalog assigns to a channel. */
function adNetworkVendors(commercial: { adsByProfile?: Record<string, string[]> }): string[] {
  const ids = new Set(Object.values(commercial.adsByProfile ?? {}).flat())
  return [...ids]
    .filter((id) => id.startsWith('ads-network-'))
    .map((id) => id.slice('ads-network-'.length).toLowerCase())
}

describe('legalDocPath shipping pack', () => {
  it('includes the children statement in the login consent line', () => {
    const ids = LEGAL_CONSENT_DOCS.map((doc) => doc.id)
    assert.ok(ids.includes('children-privacy'))
    assert.ok(ids.includes('privacy-policy'))
    assert.ok(!ids.includes('refund-policy'))
  })

  it('uses zh-CN pack when the channel legal pack is Chinese', () => {
    installChannelSlot({ legalPack: 'zh-CN' })
    assert.equal(
      legalDocPath('privacy-policy', 'en'),
      '/legal/zh-CN/privacy-policy.html',
    )
    installChannelSlot(null)
  })

  it('uses en pack when the channel legal pack is English even if locale is zh', () => {
    installChannelSlot({ legalPack: 'en' })
    assert.equal(
      legalDocPath('privacy-policy', 'zh-CN'),
      '/legal/en/privacy-policy.html',
    )
    installChannelSlot(null)
  })

  it('keeps the China consent version and versions the English pack on its own', () => {
    installChannelSlot({ legalPack: 'zh-CN' })
    assert.equal(legalDocsVersion(), LEGAL_DOCS_VERSION)
    installChannelSlot({ legalPack: 'en' })
    assert.equal(legalDocsVersion(), LEGAL_DOCS_VERSION_EN)
    installChannelSlot(null)
    assert.equal(LEGAL_DOCS_VERSION_EN, '2026-10-23')
  })

  it('English deletion page meets store deletion-URL copy requirements', () => {
    const page = readFileSync(join(publicRoot, 'account-delete.en.html'), 'utf8')
    assert.match(page, /Google Play listing name/)
    assert.match(page, /Sepzok/)
    assert.match(page, /How to request account deletion/)
    assert.match(page, /Settings/)
    assert.match(page, /Delete account/)
    assert.match(page, /Data that is deleted/)
    assert.match(page, /Sign-in credentials/)
    assert.match(page, /Data that is kept/)
    assert.match(page, /only on your device/)
    assert.match(page, /Retention/)
    assert.match(page, /no additional retention period/)
    assert.match(page, /\/v1\/auth\/delete-account/)
  })

  it('English privacy names the overseas processors, GDPR, CCPA, and rights paths', () => {
    const privacy = readFileSync(join(legalRoot, 'en/privacy-policy.html'), 'utf8')
    const sharing = readFileSync(join(legalRoot, 'en/third-party-sharing.html'), 'utf8')
    const rights = readFileSync(join(publicRoot, 'privacy-rights.en.html'), 'utf8')
    const dns = readFileSync(join(publicRoot, 'do-not-sell.en.html'), 'utf8')
    assert.match(privacy, /2026-10-23/)
    assert.match(privacy, /Shenzhen Keluosaisi Intelligent Technology Co\., Ltd/)
    assert.match(privacy, /Alibaba Cloud/)
    assert.match(privacy, /Singapore/)
    assert.match(privacy, /Model Studio/)
    assert.match(privacy, /16 or older/)
    assert.match(privacy, /delete the account/)
    assert.match(privacy, /Standard Contractual Clauses/)
    assert.match(privacy, /Access a copy/)
    assert.match(privacy, /California \(CCPA \/ CPRA\)/)
    assert.match(privacy, /Global Privacy Control/)
    assert.match(privacy, /privacy-rights\.en\.html/)
    assert.match(privacy, /do-not-sell\.en\.html/)
    assert.doesNotMatch(privacy, /OpenRouter/)
    assert.doesNotMatch(privacy, /See the Chinese version/)
    assert.doesNotMatch(privacy, /CloudBase/)
    assert.doesNotMatch(privacy, /DeepSeek/)
    assert.match(sharing, /Alibaba Cloud/)
    assert.match(sharing, /Model Studio/)
    assert.match(sharing, /DirectMail/)
    assert.match(sharing, /Paddle/)
    assert.doesNotMatch(sharing, /OpenRouter/)
    assert.doesNotMatch(sharing, /Cloudflare/)
    assert.doesNotMatch(sharing, /Fly\.io/)
    assert.doesNotMatch(sharing, /Supabase/)
    assert.doesNotMatch(sharing, /DeepSeek/)
    assert.match(rights, /\/v1\/auth\/privacy-export/)
    assert.match(rights, /\/v1\/auth\/privacy-restrict/)
    assert.match(rights, /\/v1\/auth\/privacy-erase/)
    assert.match(rights, /Delete data \(keep account\)/)
    assert.match(rights, /Delete submitted feedback only/)
    assert.match(rights, /Delete all removable data/)
    assert.match(rights, /usage counters/)
    assert.doesNotMatch(rights, /\balert\s*\(/)
    assert.doesNotMatch(rights, /\bconfirm\s*\(/)
    assert.match(dns, /\/v1\/auth\/privacy-opt-out/)
    assert.match(dns, /Global Privacy Control/)
    assert.doesNotMatch(dns, /\balert\s*\(/)
    const zh = readFileSync(join(legalRoot, 'zh-CN/privacy-policy.html'), 'utf8')
    assert.match(zh, /更新日期：2026年12月15日/)
  })

  it('China and English packs omit ad-network SDK disclosure while ads are not shipping', () => {
    const zhPrivacy = readFileSync(join(legalRoot, 'zh-CN/privacy-policy.html'), 'utf8')
    const zhSharing = readFileSync(join(legalRoot, 'zh-CN/third-party-sharing.html'), 'utf8')
    const zhList = readFileSync(join(legalRoot, 'zh-CN/personal-info-list.html'), 'utf8')
    const enPrivacy = readFileSync(join(legalRoot, 'en/privacy-policy.html'), 'utf8')
    const enSharing = readFileSync(join(legalRoot, 'en/third-party-sharing.html'), 'utf8')
    for (const page of [zhPrivacy, zhSharing, zhList]) {
      assert.doesNotMatch(page, /穿山甲|csjplatform|巨量引擎|看视频领额度/)
    }
    assert.doesNotMatch(enPrivacy, /穿山甲|csjplatform/)
    assert.doesNotMatch(enSharing, /穿山甲|csjplatform/)
  })

  it('English packs name no ad-network vendor from the commercial catalog', { skip: assemblySkip }, () => {
    const vendors = adNetworkVendors(loadCommercialCatalog(requireAssemblyRoot()))
    assert.ok(vendors.length > 0, 'commercial catalog adsByProfile must list ad-network plugins')
    const enPrivacy = readFileSync(join(legalRoot, 'en/privacy-policy.html'), 'utf8').toLowerCase()
    const enSharing = readFileSync(join(legalRoot, 'en/third-party-sharing.html'), 'utf8').toLowerCase()
    for (const vendor of vendors) {
      assert.equal(enPrivacy.includes(vendor), false, `en/privacy-policy.html names ${vendor}`)
      assert.equal(enSharing.includes(vendor), false, `en/third-party-sharing.html names ${vendor}`)
    }
  })
})
