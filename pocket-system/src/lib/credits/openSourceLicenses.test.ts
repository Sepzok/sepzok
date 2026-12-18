import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import {
  allLicenseUrls,
  FIRST_PARTY_NPM_DEPS,
  OPEN_SOURCE_LICENSES,
} from './openSourceLicenses.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..')

describe('open-source licenses', () => {
  it('covers every shipped npm dependency except first-party vendors', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
    }
    const skip = new Set<string>(FIRST_PARTY_NPM_DEPS)
    const listed = new Set(
      OPEN_SOURCE_LICENSES.map((item) => item.npmName).filter(Boolean),
    )
    for (const name of Object.keys(pkg.dependencies)) {
      if (skip.has(name)) continue
      assert.ok(listed.has(name), `missing license entry for ${name}`)
    }
    for (const name of listed) {
      assert.ok(
        name && name in pkg.dependencies,
        `catalog npmName ${name} is not a package.json dependency`,
      )
    }
  })

  it('covers Android implementation coordinates and sherpa-onnx', () => {
    const gradle = readFileSync(
      join(ROOT, 'apps/mobile-shell/android/app/build.gradle.kts'),
      'utf8',
    )
    const coords = [...gradle.matchAll(/implementation\("([^"]+)"\)/g)].map(
      (match) => match[1].replace(/:[^:]+$/, ''),
    )
    const listed = new Set(
      OPEN_SOURCE_LICENSES.flatMap((item) => item.androidCoords ?? []),
    )
    assert.ok(coords.length > 0)
    for (const coord of coords) {
      assert.ok(listed.has(coord), `missing license entry for ${coord}`)
    }
    assert.ok(
      OPEN_SOURCE_LICENSES.some((item) => item.id === 'sherpa-onnx'),
      'sherpa-onnx',
    )
    assert.ok(
      OPEN_SOURCE_LICENSES.some((item) => item.id === 'onnxruntime'),
      'onnxruntime',
    )
    assert.match(gradle, /sherpa-onnx/)
    assert.match(gradle, /onnxruntime-android/)
  })

  it('lists llama.cpp with its vendored MIT license', () => {
    const llama = OPEN_SOURCE_LICENSES.find((item) => item.id === 'llama-cpp')
    assert.ok(llama)
    assert.equal(llama.license, 'MIT')
    const licensePath = join(ROOT, 'vendor/llama.cpp/LICENSE')
    assert.ok(existsSync(licensePath), 'vendor/llama.cpp/LICENSE')
    assert.match(readFileSync(licensePath, 'utf8'), /MIT License/)
  })

  it('keeps LICENSES.md in sync with the catalog', () => {
    const md = readFileSync(join(ROOT, 'LICENSES.md'), 'utf8')
    assert.match(md, /开源许可|Open-source licenses/)
    for (const url of allLicenseUrls()) {
      assert.ok(md.includes(url), url)
    }
    for (const item of OPEN_SOURCE_LICENSES) {
      assert.ok(md.includes(item.name), item.name)
    }
  })
})
