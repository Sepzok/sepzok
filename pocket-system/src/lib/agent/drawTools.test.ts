import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  AGENT_TOOLS,
  WORKSPACE_MUTATING_TOOLS,
  createWorkspace,
  executeTool,
} from './tools.ts'

describe('draw studio tools', () => {
  it('registers sprite_build / sprite_edit / install_generated_sprite', () => {
    const names = AGENT_TOOLS.map((t) => t.function.name)
    assert.ok(names.includes('sprite_build'))
    assert.ok(names.includes('sprite_edit'))
    assert.ok(names.includes('install_generated_sprite'))
    const build = AGENT_TOOLS.find((t) => t.function.name === 'sprite_build')
    assert.match(build?.function.description ?? '', /禁止落到 shape/)
    assert.match(build?.function.description ?? '', /draw-painterly-subject/)
    assert.ok(WORKSPACE_MUTATING_TOOLS.has('sprite_build'))
    assert.ok(WORKSPACE_MUTATING_TOOLS.has('sprite_edit'))
    assert.ok(WORKSPACE_MUTATING_TOOLS.has('install_generated_sprite'))
    const install = AGENT_TOOLS.find((t) => t.function.name === 'install_generated_sprite')
    assert.ok(install)
    assert.ok(!install.function.parameters.required?.includes('pngBase64'))
  })

  it('installs an explicit png and refuses empty install', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const ok = await executeTool(ws, {
      id: '1',
      name: 'install_generated_sprite',
      arguments: JSON.stringify({ pngBase64: 'AAAA', name: 'dot' }),
    })
    assert.equal(ok.isError, undefined)
    assert.match(ok.content, /assets\/dot\.png/)
    assert.match(ws.files['assets/dot.png'] || '', /^data:image\/png;base64,AAAA$/)

    const empty = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const fail = await executeTool(empty, {
      id: '2',
      name: 'install_generated_sprite',
      arguments: JSON.stringify({ name: 'missing' }),
    })
    assert.equal(fail.isError, true)
    assert.match(fail.content, /先 sprite_build/)
  })

  it('rejects install_generated_sprite when the data URL exceeds the file budget', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const fail = await executeTool(ws, {
      id: '1b',
      name: 'install_generated_sprite',
      arguments: JSON.stringify({
        pngBase64: 'A'.repeat(200_050),
        name: 'huge',
      }),
    })
    assert.equal(fail.isError, true)
    assert.match(fail.content, /data URL|太大/)
    assert.equal(ws.files['assets/huge.png'], undefined)
  })

  it('sprite_build fails honestly without grant', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const fail = await executeTool(ws, {
      id: '3',
      name: 'sprite_build',
      arguments: JSON.stringify({ prompt: '圆形红图标' }),
    })
    assert.equal(fail.isError, true)
    assert.match(fail.content, /未授权画素材/)
  })

  it('does not echo pngBase64 back to the model', () => {
    const src = readFileSync(
      path.resolve(
        path.dirname(fileURLToPath(import.meta.url)),
        'tools/execute/drawTools.ts',
      ),
      'utf8',
    )
    const start = src.indexOf('function formatSpriteToolResult')
    const end = src.indexOf('export async function execSpriteBuild')
    assert.ok(start >= 0 && end > start)
    const formatter = src.slice(start, end)
    assert.match(formatter, /pngStaged/)
    assert.match(formatter, /sheet/)
    assert.match(formatter, /parts/)
    assert.doesNotMatch(formatter, /pngBase64:/)
  })

  it('paint fails honestly without an image generation model', async () => {
    const store = new Map<string, string>([['sepzok.draw.granted', '1']])
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value)
        },
        removeItem: (key: string) => {
          store.delete(key)
        },
      },
    })
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const fail = await executeTool(ws, {
      id: '4',
      name: 'sprite_build',
      arguments: JSON.stringify({ prompt: '一只猫', level: 'paint' }),
    })
    assert.equal(fail.isError, true)
    assert.match(fail.content, /图像生成|出图|没有指定/)
    assert.doesNotMatch(fail.content, /pngStaged/)
  })
})
