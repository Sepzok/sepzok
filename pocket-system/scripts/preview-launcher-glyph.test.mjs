import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const master = join(root, 'branding/host-icon-source.png')
const script = join(here, 'preview-launcher-glyph.py')

const OPS_GLOBAL = {
  '#3b82f6': '#f59e0b',
  '#3574e0': '#d97706',
  '#1e40af': '#92400e',
  '#93c5fd': '#fde68a',
  '#60a5fa': '#fbbf24',
  '#5b9af8': '#eab308',
}
const PLATE = '#eff6ff'

function run(args) {
  return spawnSync('python3', [script, ...args], { encoding: 'utf8' })
}

function pixel(pngPath, x, y) {
  const code = `
from PIL import Image
im = Image.open(${JSON.stringify(pngPath)}).convert("RGBA")
print(",".join(str(v) for v in im.getpixel((${x}, ${y}))))
`
  const r = spawnSync('python3', ['-c', code], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout.trim().split(',').map(Number)
}

function colourCounts(pngPath) {
  const code = `
from PIL import Image
from collections import Counter
import json
im = Image.open(${JSON.stringify(pngPath)}).convert("RGB")
c = Counter(im.getdata())
print(json.dumps({"#%02x%02x%02x" % k: v for k, v in c.items()}))
`
  const r = spawnSync('python3', ['-c', code], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return JSON.parse(r.stdout)
}

function hex(rgb) {
  return `#${rgb.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

describe('preview-launcher-glyph', () => {
  it('recolours glyph facets and keeps the product plate', () => {
    const out = mkdtempSync(join(tmpdir(), 'glyph-'))
    try {
      const r = run([
        '--master', master,
        '--plate', PLATE,
        '--palette', JSON.stringify(OPS_GLOBAL),
        '--out-res', out,
      ])
      assert.equal(r.status, 0, r.stderr)
      for (const density of ['mdpi', 'xxxhdpi']) {
        const folder = density === 'mdpi' ? 'mipmap-mdpi' : 'mipmap-xxxhdpi'
        for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
          assert.ok(existsSync(join(out, folder, name)), `${folder}/${name}`)
        }
      }
      const counts = colourCounts(join(out, 'mipmap-xxxhdpi/ic_launcher.png'))
      assert.equal(hex(pixel(join(out, 'mipmap-xxxhdpi/ic_launcher.png'), 2, 2)), PLATE)
      for (const target of Object.values(OPS_GLOBAL)) {
        assert.ok((counts[target] || 0) > 100, `expected ${target} glyph pixels`)
      }
      for (const source of Object.keys(OPS_GLOBAL)) {
        assert.equal(counts[source] || 0, 0, `original product tone ${source} must be gone`)
      }
    } finally {
      rmSync(out, { recursive: true, force: true })
    }
  })

  it('fails loudly when a mapped tone is missing from the master', () => {
    const out = mkdtempSync(join(tmpdir(), 'glyph-'))
    try {
      const r = run([
        '--master', master,
        '--plate', PLATE,
        '--palette', JSON.stringify({ '#123456': '#abcdef' }),
        '--out-res', out,
      ])
      assert.notEqual(r.status, 0)
      assert.match(r.stderr + r.stdout, /not found in master/)
    } finally {
      rmSync(out, { recursive: true, force: true })
    }
  })
})
