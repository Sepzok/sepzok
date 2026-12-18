import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { APP_ICON_IDS } from './catalog.ts'
import {
  HOST_ICON,
  OPS_HOST_ICON,
  STORE_HOST_ICON,
  renderHostIconSvg,
} from './hostIcon.ts'
import { resolveAssemblyRoot } from '../../../packages/plugin-tools/assembly-root.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..')

const assemblySkip = resolveAssemblyRoot()
  ? false
  : 'Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout (generate-host-icons lives in private assembly).'

describe('hostIcon', () => {
  it('is not a light-app seed id (no collision)', () => {
    assert.equal(APP_ICON_IDS.includes(HOST_ICON.id), false)
  })

  it('points at a committed raster source', () => {
    assert.equal(HOST_ICON.source, 'branding/host-icon-source.png')
    assert.equal(existsSync(join(root, HOST_ICON.source)), true)
  })

  it('keeps the lite launcher file on the opaque plate', () => {
    assert.equal(STORE_HOST_ICON.background, '#eff6ff')
    assert.notEqual(STORE_HOST_ICON.background, HOST_ICON.background)
    assert.equal(STORE_HOST_ICON.background, OPS_HOST_ICON.background)
    assert.equal(STORE_HOST_ICON.source, 'branding/lite-icon-source.png')
    assert.equal(existsSync(join(root, STORE_HOST_ICON.source)), true)
    assert.equal(APP_ICON_IDS.includes(STORE_HOST_ICON.id), false)
  })

  it('keeps the Ops launcher file on the same opaque plate', () => {
    assert.equal(OPS_HOST_ICON.background, '#eff6ff')
    assert.notEqual(OPS_HOST_ICON.background, HOST_ICON.background)
    assert.equal(OPS_HOST_ICON.source, 'branding/ops-icon-source.png')
    assert.equal(existsSync(join(root, OPS_HOST_ICON.source)), true)
    assert.equal(APP_ICON_IDS.includes(OPS_HOST_ICON.id), false)
  })

  it(
    'generate-host-icons in private assembly keeps the favicon contract',
    { skip: assemblySkip },
    () => {
      const asm = resolveAssemblyRoot()
      assert.ok(asm)
      const genPath = join(asm, 'private/scripts/generate-host-icons.mjs')
      assert.equal(existsSync(genPath), true)
      const gen = readFileSync(genPath, 'utf8')
      assert.match(gen, /CANONICAL_FAVICON/)
      assert.match(gen, /readCanonicalLogoSvg/)
      assert.match(gen, /Never outline with plate/)
      assert.doesNotMatch(gen, /outline=plate/)
      assert.doesNotMatch(gen, /favicon-gapped\.svg.*writeFileSync/)
      assert.doesNotMatch(gen, /knockoutPlate|host-icon-character|writeFaviconSvg/)
      assert.doesNotMatch(
        gen,
        /writeFaviconSvg\(faviconPngPath, 'public\/favicon\.svg'\)/,
      )
      assert.doesNotMatch(gen, /writeFileSync\(CANONICAL_FAVICON/)
    },
  )

  it('uses the same community mark in the host and favicon', () => {
    const logo = readFileSync(join(root, 'branding/logo.svg'), 'utf8').trim()
    assert.equal(readFileSync(join(root, 'public/favicon.svg'), 'utf8').trim(), logo)
    assert.equal(renderHostIconSvg(32).replace(' width="32" height="32"', ''), logo)
  })
})
