import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const hostService = path.join(root, 'scripts', 'host-service.mjs')
const repoRoot = path.resolve(root, '../..')

describe('host-service data root', () => {
  it('portable config wins over poisoned SEPZOK_DATA_DIR', () => {
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sepzok-host-cfg-'))
    const destDir = path.join(dataRoot, '.sepzok-dsh-host')
    try {
      fs.mkdirSync(destDir, { recursive: true })
      fs.copyFileSync(hostService, path.join(destDir, 'host-service.mjs'))
      fs.writeFileSync(
        path.join(destDir, 'config.json'),
        `${JSON.stringify({ repoRoot, dataRoot }, null, 2)}\n`,
        'utf8',
      )
      const r = spawnSync(
        process.execPath,
        [path.join(destDir, 'host-service.mjs'), 'status'],
        {
          encoding: 'utf8',
          cwd: destDir,
          env: {
            ...process.env,
            SEPZOK_DATA_DIR: path.join(
              os.homedir(),
              'Library',
              'Application Support',
            ),
          },
        },
      )
      const line = (r.stdout || '').trim().split('\n').pop() || ''
      const j = JSON.parse(line)
      assert.equal(j.dataRoot, dataRoot)
    } finally {
      fs.rmSync(dataRoot, { recursive: true, force: true })
    }
  })
})
