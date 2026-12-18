import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  AGENT_KIT_MARKER,
  CONSTRAINT_PACK_REL,
  VERIFY_APP_MARKER,
  buildAgentsMd,
  ensurePocketDataAgentKit,
} from './sepzok-data-agent-kit.mjs'
import {
  OFFICIAL_APP_PACK_REL,
  SYSTEM_PROMPT_REL,
} from './sepzok-data-studio-harness.mjs'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const REPO_PACK = join(
  SCRIPT_DIR,
  '../../public/agent-constraints/agent-constraints.sepzok.json',
)
const REPO_ROOT = join(SCRIPT_DIR, '../..')

const dirs = []

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function tmp() {
  const dir = mkdtempSync(join(tmpdir(), 'pocket-agent-kit-'))
  dirs.push(dir)
  return dir
}

describe('ensurePocketDataAgentKit', () => {
  it('writes AGENTS.md, create-app.mjs, verify-app.mjs, version-app.mjs, and the constraint pack', () => {
    const root = tmp()
    const result = ensurePocketDataAgentKit(root, {
      constraintPackPath: REPO_PACK,
      repoRoot: REPO_ROOT,
    })
    assert.equal(result.createApp, true)
    assert.equal(result.verifyApp, true)
    assert.equal(result.versionApp, true)
    assert.equal(result.agentsMd, true)
    assert.equal(result.constraintPack, true)
    assert.equal(result.officialApp, true)
    assert.equal(result.systemPrompt, true)
    assert.ok(existsSync(join(root, 'version-app.mjs')))
    const agents = readFileSync(join(root, 'AGENTS.md'), 'utf8')
    assert.match(agents, new RegExp(AGENT_KIT_MARKER))
    assert.match(agents, /create-app\.mjs/)
    assert.match(agents, /verify-app\.mjs/)
    assert.match(agents, /version-app\.mjs/)
    assert.match(agents, /versions\//)
    assert.match(agents, /filesDir/)
    assert.match(agents, /workspaces/)
    assert.match(agents, /meta\.json/)
    assert.match(agents, /quickActions/)
    assert.match(agents, /quickAction\.consume/)
    assert.match(agents, /requestedCapabilities/)
    assert.match(agents, /capability\.invoke/)
    assert.match(agents, /按题材/)
    assert.match(agents, /不是必做/)
    assert.match(agents, /list_capabilities/)
    assert.match(agents, /互联应用列表/)
    assert.match(agents, /packageKey/)
    assert.match(agents, /不要求.*quickActions/)
    assert.match(agents, /icon/)
    assert.match(agents, /不要假装调用 Studio/)
    assert.doesNotMatch(agents, /没有工具环，也没有预览门禁/)
    assert.doesNotMatch(agents, /不要调用 `check_preview`/)
    assert.doesNotMatch(agents, /名称\/图标在随造里改/)
    assert.doesNotMatch(agents, /"quickActions":\s*\[\s*\{\s*"id":\s*"play"/)
    assert.match(agents, /studio\/official\.app\.json/)
    assert.match(agents, /studio\/system-prompt\.md/)
    assert.match(agents, /studio\/agent-constraints\.sepzok\.json/)
    assert.doesNotMatch(agents, /就是 Studio|同一套工具/)
    const verifySrc = readFileSync(join(root, 'verify-app.mjs'), 'utf8')
    assert.match(verifySrc, new RegExp(VERIFY_APP_MARKER))
    assert.match(verifySrc, /sepzok-data-verify\.mjs/)
    assert.match(verifySrc, /register-ts-resolve/)
    const versionSrc = readFileSync(join(root, 'version-app.mjs'), 'utf8')
    assert.match(versionSrc, /sepzok-data-version\.mjs/)
    const official = JSON.parse(readFileSync(join(root, OFFICIAL_APP_PACK_REL), 'utf8'))
    assert.equal(official.format, 'sepzok-studio-harness')
    assert.equal(official.id, 'official.app')
    assert.equal(official.loop.requirePreview, true)
    assert.equal(official.desktop.verifyCli, 'verify-app.mjs')
    assert.equal(official.desktop.versionCli, 'version-app.mjs')
    assert.doesNotMatch(official.systemPrompt, /你是 Sepzok 的轻应用开发 Agent/)
    assert.match(official.systemPrompt, /system-prompt\.md/)
    const prompt = readFileSync(join(root, SYSTEM_PROMPT_REL), 'utf8')
    assert.match(prompt, /经典脚本内联/)
    assert.match(prompt, /localStorage/)
    assert.match(prompt, /preferredOrientation/)
    assert.match(prompt, /viewport-fit=cover/)
    assert.match(prompt, /verify-app\.mjs/)
    assert.match(prompt, /version-app\.mjs/)
    assert.match(prompt, /commit_app_version/)
    assert.match(prompt, /quickActions/)
    assert.match(prompt, /quickAction\.consume/)
    assert.match(prompt, /light-app-action-invoke/)
    assert.match(prompt, /requestedCapabilities/)
    assert.match(prompt, /不是必做/)
    assert.match(prompt, /互联应用列表|packageKey/)
    assert.match(prompt, /set_icon/)
    assert.doesNotMatch(prompt, /必须用写改工具落地/)
    assert.doesNotMatch(prompt, /准备 finish 前调用一次 check_preview/)
    assert.ok(existsSync(join(root, CONSTRAINT_PACK_REL)))
    const pack = JSON.parse(readFileSync(join(root, CONSTRAINT_PACK_REL), 'utf8'))
    assert.equal(pack.format, 'sepzok-agent-constraints')
    const stdout = execFileSync(
      process.execPath,
      [join(root, 'create-app.mjs'), '--name', 'Timer'],
      { encoding: 'utf8', cwd: root },
    )
    const out = JSON.parse(stdout)
    assert.equal(out.name, 'Timer')
    assert.ok(existsSync(join(out.filesDir, 'index.html')))
  })

  it('skips the pack and says so when there is no source', () => {
    const root = tmp()
    const emptyCwd = tmp()
    const result = ensurePocketDataAgentKit(root, {
      cwd: emptyCwd,
      constraintPackPath: join(emptyCwd, 'missing.json'),
      repoRoot: REPO_ROOT,
    })
    assert.equal(result.constraintPack, false)
    assert.equal(existsSync(join(root, CONSTRAINT_PACK_REL)), false)
    assert.equal(result.officialApp, true)
    assert.equal(result.systemPrompt, true)
    assert.equal(result.verifyApp, true)
    const agents = readFileSync(join(root, 'AGENTS.md'), 'utf8')
    assert.match(agents, /未镜像/)
    assert.match(agents, /verify-app\.mjs/)
    assert.ok(existsSync(join(root, OFFICIAL_APP_PACK_REL)))
    assert.ok(existsSync(join(root, SYSTEM_PROMPT_REL)))
  })

  it('does not overwrite a user AGENTS.md without the host marker', () => {
    const root = tmp()
    writeFileSync(join(root, 'AGENTS.md'), '# mine\n')
    ensurePocketDataAgentKit(root, {
      constraintPackPath: REPO_PACK,
      repoRoot: REPO_ROOT,
    })
    assert.equal(readFileSync(join(root, 'AGENTS.md'), 'utf8'), '# mine\n')
    assert.ok(existsSync(join(root, 'create-app.mjs')))
    assert.ok(existsSync(join(root, 'verify-app.mjs')))
  })

  it('overwrites a marked AGENTS.md', () => {
    const root = tmp()
    writeFileSync(join(root, 'AGENTS.md'), `${AGENT_KIT_MARKER}\nold\n`)
    ensurePocketDataAgentKit(root, {
      constraintPackPath: REPO_PACK,
      repoRoot: REPO_ROOT,
    })
    assert.match(readFileSync(join(root, 'AGENTS.md'), 'utf8'), /登记新应用/)
    assert.match(readFileSync(join(root, 'AGENTS.md'), 'utf8'), /verify-app/)
  })

  it('rewrites verify-app.mjs and version-app.mjs every seed', () => {
    const root = tmp()
    ensurePocketDataAgentKit(root, { repoRoot: '/old/repo' })
    assert.match(readFileSync(join(root, 'verify-app.mjs'), 'utf8'), /\/old\/repo/)
    assert.match(readFileSync(join(root, 'version-app.mjs'), 'utf8'), /\/old\/repo/)
    ensurePocketDataAgentKit(root, { repoRoot: '/new/repo' })
    assert.match(readFileSync(join(root, 'verify-app.mjs'), 'utf8'), /\/new\/repo/)
    assert.match(readFileSync(join(root, 'version-app.mjs'), 'utf8'), /\/new\/repo/)
    assert.doesNotMatch(readFileSync(join(root, 'verify-app.mjs'), 'utf8'), /\/old\/repo/)
    assert.doesNotMatch(readFileSync(join(root, 'version-app.mjs'), 'utf8'), /\/old\/repo/)
  })
})

describe('buildAgentsMd', () => {
  it('documents verify and version CLIs without claiming Studio tool parity', () => {
    const withPack = buildAgentsMd({ hasConstraintPack: true })
    const without = buildAgentsMd({ hasConstraintPack: false })
    for (const text of [withPack, without]) {
      assert.match(text, /verify-app\.mjs/)
      assert.match(text, /version-app\.mjs/)
      assert.match(text, /versions\//)
      assert.doesNotMatch(text, /没有工具环，也没有预览门禁/)
      assert.doesNotMatch(text, /同一套 harness|就是 Studio/)
    }
    assert.match(withPack, /studio\/agent-constraints/)
    assert.match(without, /未镜像/)
  })
})

describe('create-app.mjs is not an app', () => {
  it('does not add kit files to index.json', () => {
    const root = tmp()
    ensurePocketDataAgentKit(root, {
      constraintPackPath: REPO_PACK,
      repoRoot: REPO_ROOT,
    })
    mkdirSync(join(root, 'apps'), { recursive: true })
    assert.equal(existsSync(join(root, 'index.json')), false)
  })
})
