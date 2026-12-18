import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const script = path.join(root, 'scripts', 'ensure-host-task.mjs')

describe('ensure-host-task.mjs', () => {
  it('installs relative runner under SEPZOK_DATA_DIR', () => {
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sepzok-host-task-'))
    try {
      const r = spawnSync(process.execPath, [script], {
        encoding: 'utf8',
        cwd: root,
        env: {
          ...process.env,
          SEPZOK_DATA_DIR: dataRoot,
          // Force task upsert to fail fast without a live data server
          RECORD_STORE_URL: 'http://127.0.0.1:1',
        },
      })
      assert.equal(r.status, 0, r.stderr || r.stdout)
      const runner = path.join(dataRoot, '.sepzok-dsh-host', 'host-service.mjs')
      const config = path.join(dataRoot, '.sepzok-dsh-host', 'config.json')
      assert.ok(fs.existsSync(runner))
      assert.ok(fs.existsSync(config))
      const cfg = JSON.parse(fs.readFileSync(config, 'utf8'))
      assert.ok(cfg.repoRoot)
      assert.equal(cfg.dataRoot, dataRoot)
      assert.ok(!String(cfg.repoRoot).includes('\\0'))
    } finally {
      fs.rmSync(dataRoot, { recursive: true, force: true })
    }
  })
})
