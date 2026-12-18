import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { describe, it } from 'node:test'
import {
  applyLegalSlotPatches,
  collectLegalPatchesByDoc,
  patchMatchesChannel,
  pluginIdsForLegalPatches,
} from './legal-patches.mjs'

const openRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const kernelLegalZh = join(openRoot, 'public/legal/zh-CN')

describe('kernel zh-CN legal stays free of sideload install permission copy', () => {
  it('uses slots instead of static REQUEST_INSTALL / 仅侧载 / 安装未知应用', () => {
    const requiredSlots = [
      'privacy-summary-sideload',
      'privacy-catalog-sideload',
      'privacy-perm-sideload-li',
      'personal-info-sideload-section',
      'user-agreement-sideload-update',
    ]
    const files = ['privacy-policy.html', 'personal-info-list.html', 'user-agreement.html']
    const joined = files.map((name) => readFileSync(join(kernelLegalZh, name), 'utf8')).join('\n')
    assert.doesNotMatch(joined, /REQUEST_INSTALL_PACKAGES/)
    assert.doesNotMatch(joined, /仅侧载安装包/)
    assert.doesNotMatch(joined, /安装未知应用/)
    assert.doesNotMatch(joined, /Android 侧载版另有/)
    for (const slot of requiredSlots) {
      assert.match(joined, new RegExp(`sepzok-legal-slot:${slot}`), slot)
    }
    // Slot markers must exist; leftover product copy must not hide in other zh-CN docs either.
    for (const name of readdirSync(kernelLegalZh).filter((n) => n.endsWith('.html'))) {
      const html = readFileSync(join(kernelLegalZh, name), 'utf8')
      assert.doesNotMatch(html, /REQUEST_INSTALL_PACKAGES/, name)
    }
  })
})

describe('legal slot patches', () => {
  it('appends and replaces slot content', () => {
    const html = [
      '<ul><li>a</li><!-- sepzok-legal-slot:extra --></ul>',
      '<!-- sepzok-legal-slot:row:begin --><p>fallback</p><!-- sepzok-legal-slot:row:end -->',
    ].join('\n')
    const out = applyLegalSlotPatches(html, {
      extra: ['<li>b</li>'],
      row: ['<p>patched</p>'],
    })
    assert.match(out, /<li>b<\/li>/)
    assert.match(out, /<p>patched<\/p>/)
    assert.doesNotMatch(out, /fallback/)
  })

  it('keeps replace fallback when no patch', () => {
    const html = '<!-- sepzok-legal-slot:row:begin --><p>fallback</p><!-- sepzok-legal-slot:row:end -->'
    const out = applyLegalSlotPatches(html, {})
    assert.match(out, /fallback/)
  })
})

describe('pluginIdsForLegalPatches', () => {
  it('without guard roots returns only channel plugins', () => {
    const ids = pluginIdsForLegalPatches({ id: 'fixture', plugins: ['core', 'extra'] }, null)
    assert.deepEqual(ids.sort(), ['core', 'extra'].sort())
  })
})

describe('materializePatchedLegalTree fixture', () => {
  it('merges a plugin fragment into the kernel template', () => {
    const root = mkdtempSync(join(tmpdir(), 'legal-patch-'))
    const pluginsDir = join(root, 'plugins', 'demo-plugin')
    mkdirSync(join(pluginsDir, 'legal/zh-CN'), { recursive: true })
    writeFileSync(
      join(pluginsDir, 'plugin.json'),
      JSON.stringify({
        id: 'demo-plugin',
        apiVersion: '1',
        distribution: 'commercial',
        provides: [],
        contributes: {
          legalPatches: [
            {
              doc: 'third-party-sharing',
              pack: 'zh-CN',
              slot: 'extra',
              file: 'legal/zh-CN/fragment.html',
            },
          ],
        },
      }),
    )
    writeFileSync(join(pluginsDir, 'legal/zh-CN/fragment.html'), '<li>plugin-row</li>')
    const legalRoot = join(root, 'public/legal')
    mkdirSync(join(legalRoot, 'zh-CN'), { recursive: true })
    writeFileSync(
      join(legalRoot, 'zh-CN/third-party-sharing.html'),
      '<ul><li>kernel</li><!-- sepzok-legal-slot:extra --></ul>',
    )
    const html = readFileSync(join(legalRoot, 'zh-CN/third-party-sharing.html'), 'utf8')
    const slots = collectLegalPatchesByDoc(
      { openRoot: root, assemblyRoot: null },
      { id: 'fixture', plugins: ['demo-plugin'], capabilities: {}, legalPack: 'zh-CN' },
      null,
    )['zh-CN/third-party-sharing']
    const merged = applyLegalSlotPatches(html, slots || {})
    assert.match(merged, /plugin-row/)
    assert.match(merged, /kernel/)
  })

  it('honors capability when guards on patch rows', () => {
    assert.equal(
      patchMatchesChannel({ when: { capability: 'capability-x', state: 'off' } }, {
        id: 'x',
        capabilities: { 'capability-x': 'on' },
      }),
      false,
    )
    assert.equal(
      patchMatchesChannel({ when: { capability: 'capability-x', state: 'on' } }, {
        id: 'x',
        capabilities: { 'capability-x': 'on' },
      }),
      true,
    )
  })

  it('clears append and empty replace slots when bySlot is empty', () => {
    const privacy = applyLegalSlotPatches(
      '<p>base.<!-- sepzok-legal-slot:privacy-summary-sideload -->tail</p>',
      {},
    )
    const list = applyLegalSlotPatches(
      '<!-- sepzok-legal-slot:personal-info-sideload-section:begin --><!-- sepzok-legal-slot:personal-info-sideload-section:end -->',
      {},
    )
    assert.equal(privacy, '<p>base.tail</p>')
    assert.equal(list, '')
    assert.doesNotMatch(privacy, /sepzok-legal-slot/)
    assert.doesNotMatch(list, /sepzok-legal-slot/)
  })
})