import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  crossingBody,
  encodeWorkspaceDirtyPatch,
  encodeWorkspaceIndex,
  EXTERNAL_BIN_STUB_HEAD,
  parseWorkspaceIndex,
  workspaceDirtyPatch,
  workspaceIndex,
} from './workspaceCrossing.ts'
import { FIXTURE_A, FIXTURE_B } from './workspaceCrossing.fixtures.ts'

function assertNoFixtureBodies(payload: string, files: Record<string, string>) {
  for (const body of Object.values(files)) {
    assert.doesNotMatch(payload, new RegExp(escapeReg(body.slice(0, 48))))
    assert.ok(!payload.includes(body))
  }
}

function escapeReg(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

describe('workspaceCrossing', () => {
  it('index lists path + chars and never the fixture body', () => {
    for (const files of [FIXTURE_A, FIXTURE_B]) {
      const index = workspaceIndex(files)
      const encoded = encodeWorkspaceIndex(index)
      assert.equal(index.files.length, 2)
      for (const [path, body] of Object.entries(files)) {
        const row = index.files.find((item) => item.path === path)
        assert.ok(row)
        assert.equal(row.chars, body.length)
      }
      assertNoFixtureBodies(encoded, files)
    }
  })

  it('dirty patch only includes changed paths and never fixture bodies', () => {
    const files = { ...FIXTURE_A, 'keep.js': 'same' }
    const patch = workspaceDirtyPatch(files, ['index.html', 'assets/photo.bin'], [])
    const encoded = encodeWorkspaceDirtyPatch(patch)
    assert.deepEqual(patch.dirtyPaths, ['assets/photo.bin', 'index.html'])
    assert.equal(patch.chars['index.html'], FIXTURE_A['index.html'].length)
    assert.ok(!patch.dirtyPaths.includes('keep.js'))
    assert.ok(encoded.includes('index.html'))
    assertNoFixtureBodies(encoded, files)
  })

  it('crossingBody stubs data URLs and leaves text', () => {
    assert.equal(crossingBody('a.html', '<p>ok</p>'), '<p>ok</p>')
    const stub = crossingBody('x.bin', FIXTURE_A['assets/photo.bin'])
    assert.ok(stub.startsWith(EXTERNAL_BIN_STUB_HEAD))
    assert.ok(!stub.includes('HEAPCOPY_A_BIN_'))
  })

  it('parseWorkspaceIndex reads the index shape', () => {
    const parsed = parseWorkspaceIndex(workspaceIndex(FIXTURE_B))
    assert.deepEqual(
      parsed.files.map((row) => row.path).sort(),
      ['media/cover.bin', 'pages/home.html'],
    )
  })
})

const TOOL_HOST_SOURCES = [
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioToolHost.kt',
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioToolHostInteract.kt',
]

const LOOP_AND_HOST_SOURCES = [
  'src/lib/studio/toolHostExecute.ts',
  'src/lib/studioAgentNative.ts',
  'src/main.tsx',
  ...TOOL_HOST_SOURCES,
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentCore.kt',
]

const EXIT_ALLOW = [
  'src/lib/studio/workspaceCrossing.ts',
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioWorkspaceCrossing.kt',
]

describe('workspaceCrossing source guard', () => {
  it('Studio loop / ToolHost must not serialize a full files map', () => {
    const forbidden = [
      /mapToJson\(\s*workspace\.files\s*\)/,
      /files:\s*options\.files/,
      /files:\s*\{\s*\.\.\.workspace\.files/,
      /files:\s*\{\s*\.\.\.\(payload\.files/,
      /JSON\.stringify\(\s*workspace\.files\s*\)/,
      /put\(\s*"files"\s*,\s*mapToJson\(\s*workspace\.files/,
      /workspace\.files\.clear\(\)/,
    ]
    for (const rel of LOOP_AND_HOST_SOURCES) {
      const src = readFileSync(join(process.cwd(), rel), 'utf8')
      for (const pattern of forbidden) {
        assert.doesNotMatch(
          src,
          pattern,
          `${rel} matches ${pattern}`,
        )
      }
    }
  })

  it('must not load a ToolHost isolate or quote fixture bodies in evaluateJavascript', () => {
    const host = TOOL_HOST_SOURCES
      .map((rel) => readFileSync(join(process.cwd(), rel), 'utf8'))
      .join('\n')
    const main = readFileSync(join(process.cwd(), 'src/main.tsx'), 'utf8')
    const core = readFileSync(
      join(process.cwd(), 'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentCore.kt'),
      'utf8',
    )
    assert.doesNotMatch(host, /studioToolHost=1/)
    assert.doesNotMatch(host, /index\.html\?studio/)
    assert.doesNotMatch(host, /buildSrcdoc/)
    assert.doesNotMatch(main, /toolHostExecute/)
    assert.doesNotMatch(main, /installStudioToolHost/)
    for (const src of [host, core, main]) {
      assert.ok(!src.includes('HEAPCOPY_A_'))
      assert.ok(!src.includes('HEAPCOPY_B_'))
    }
    assert.doesNotMatch(core, /json\.put\(\s*"files"/)
    const ops = readFileSync(
      join(
        process.cwd(),
        'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentCoreOps.kt',
      ),
      'utf8',
    )
    assert.doesNotMatch(ops, /json\.put\(\s*"files"/)
    assert.match(ops, /json\.put\("dirtyPaths"/)
  })

  it('exit modules are the only place that encode an index or dirty patch', () => {
    for (const rel of EXIT_ALLOW) {
      const src = readFileSync(join(process.cwd(), rel), 'utf8')
      assert.match(src, /workspaceIndex|fun workspaceIndex/)
      assert.match(src, /workspaceDirtyPatch|fun workspaceDirtyPatch/)
    }
  })
})
