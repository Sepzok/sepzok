import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { formatBaseline } from '../packages/plugin-tools/guards/ratchet.mjs'
import {
  countNodeBoundary,
  isNodeOwnedPath,
  runNodeBoundaryCheck,
} from './check-node-boundary.mjs'

const CORE_IMPORT = "import x from 'plugins/node-mine/web/index.ts'\n"

test('a core import of a node path counts once', () => {
  assert.equal(countNodeBoundary('src/App.tsx', CORE_IMPORT), 1)
  assert.equal(countNodeBoundary('plugins/node-mine/web/index.ts', CORE_IMPORT), null)
  assert.equal(isNodeOwnedPath('plugins/node-mine/web/leaf.ts'), true)
  assert.equal(isNodeOwnedPath('src/lib/mineDevices/leaf.ts'), false)
  assert.equal(isNodeOwnedPath('src/App.tsx'), false)
})

test('relative imports count and comments do not', () => {
  assert.equal(
    countNodeBoundary(
      'src/components/RunnerFrame.tsx',
      "import { loadMineDevicesStore } from '../../plugins/node-mine/web/store.ts'\n",
    ),
    1,
  )
  assert.equal(
    countNodeBoundary(
      'plugins/speech-capture/web/recordWav.ts',
      "import { registerLocalHostSlotProbe } from '../../../plugins/node-mesh/web/capabilityKernel/meshState.ts'\n",
    ),
    1,
  )
  assert.equal(
    countNodeBoundary(
      'src/lib/environment/address.ts',
      "import { pick } from '../../../plugins/node-mesh/web/capabilityPick.ts'\n",
    ),
    1,
  )
  assert.equal(
    countNodeBoundary('src/lib/environment/address.ts', "import { id } from './types.ts'\n"),
    0,
  )
  assert.equal(countNodeBoundary('src/App.tsx', `// ${CORE_IMPORT}`), 0)
  assert.equal(
    countNodeBoundary('src/App.tsx', `/*\n${CORE_IMPORT}*/\nconst n = 1\n`),
    0,
  )
  const two = "import a from 'plugins/node-mine/web/a.ts'\nimport b from 'plugins/node-base/web/b.ts'\n"
  assert.equal(countNodeBoundary('src/App.tsx', two), 2)
  assert.equal(countNodeBoundary('src/App.tsx', "import x from 'src/lib/pairing/index.ts'\n"), 0)
  assert.equal(countNodeBoundary('src/lib/home/rows.ts', "import x from '../pairing/index.ts'\n"), 0)
})

test('kotlin and swift tokens count only in core files', () => {
  const kotlin = 'import app.sepzok.runtime.lan.LanCore\n'
  assert.equal(
    countNodeBoundary(
      'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt',
      kotlin,
    ),
    1,
  )
  assert.equal(
    countNodeBoundary(
      'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/lan/LanCore.kt',
      kotlin,
    ),
    null,
  )
  assert.equal(
    countNodeBoundary(
      'apps/ios-shell/Sepzok/SceneDelegate.swift',
      'let displayLan = DisplayLanCore()\n',
    ),
    1,
  )
  assert.equal(
    countNodeBoundary(
      'apps/ios-shell/Sepzok/SceneDelegate.swift',
      'let displayLanguage = "plain"\n',
    ),
    0,
  )
  assert.equal(
    countNodeBoundary('apps/ios-shell/Sepzok/SceneDelegate.swift', '// DisplayLanCore\n'),
    0,
  )
  assert.equal(isNodeOwnedPath('apps/ios-shell/Sepzok/Replica/OpenAppReplicaRpc.swift'), true)
  assert.equal(isNodeOwnedPath('apps/ios-shell/Sepzok/Lan/PackageTransferCore.swift'), true)
  assert.equal(isNodeOwnedPath('apps/ios-shell/Sepzok/Display/DisplayLanCore.swift'), true)
  assert.equal(isNodeOwnedPath('src/components/HomeDeviceMenu.tsx'), true)
  assert.equal(isNodeOwnedPath('src/components/HomeDeviceMenu.semantics.test.ts'), true)
  assert.equal(isNodeOwnedPath('src/components/RunnerFrame.tsx'), false)
  assert.equal(isNodeOwnedPath('plugins/node-mesh/web/capabilityPick.test.ts'), true)
  assert.equal(isNodeOwnedPath('plugins/node-mesh/web/catalog.test.ts'), true)
  assert.equal(isNodeOwnedPath('plugins/node-nearby/web/nativeBridge.ts'), true)
  assert.equal(isNodeOwnedPath('plugins/node-nearby/test/openAppReplica.test.ts'), true)
  assert.equal(isNodeOwnedPath('src/lib/openApp/replica.test.ts'), false)
  assert.equal(isNodeOwnedPath('src/lib/openApp/replica/nativeBridge.ts'), false)
  assert.equal(isNodeOwnedPath('src/lib/environment/address.ts'), false)
})

function withTree(write, fn) {
  const root = mkdtempSync(join(tmpdir(), 'node-boundary-'))
  mkdirSync(join(root, 'plugins/cast-display/web/displayCast'), { recursive: true })
  mkdirSync(join(root, 'docs/plugin-contract'), { recursive: true })
  mkdirSync(join(root, 'src'), { recursive: true })
  write(root)
  const baselinePath = join(root, 'docs/plugin-contract/node-boundary.json')
  const logs = []
  const errors = []
  try {
    return fn({
      root,
      baselinePath,
      logs,
      errors,
      run(lower = false) {
        return runNodeBoundaryCheck({
          root,
          baselinePath,
          lower,
          log: (line) => logs.push(line),
          error: (line) => errors.push(line),
        })
      },
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('a synthetic core import above the baseline fails and does not rewrite it', () => {
  withTree((root) => {
    writeFileSync(join(root, 'src/App.tsx'), CORE_IMPORT)
    writeFileSync(join(root, 'plugins/cast-display/web/displayCast/index.ts'), CORE_IMPORT)
    writeFileSync(join(root, 'docs/plugin-contract/node-boundary.json'), '{}\n')
  }, ({ baselinePath, errors, run }) => {
    const before = readFileSync(baselinePath, 'utf8')
    assert.equal(run(false), 1)
    assert.match(errors.join('\n'), /src\/App\.tsx 1 > baseline 0/)
    assert.match(errors.join('\n'), /node-mine/)
    assert.equal(errors.join('\n').includes('node-boundary plugins/cast-display'), false)
    assert.equal(readFileSync(baselinePath, 'utf8'), before)
    errors.length = 0
    assert.equal(run(true), 1)
    assert.match(errors.join('\n'), /src\/App\.tsx 1 > 0/)
    assert.equal(readFileSync(baselinePath, 'utf8'), before)
  })
})

test('a missing baseline is zero tolerance and is not written', () => {
  withTree((root) => {
    writeFileSync(join(root, 'src/App.tsx'), CORE_IMPORT)
    writeFileSync(join(root, 'plugins/cast-display/web/displayCast/index.ts'), CORE_IMPORT)
  }, ({ baselinePath, errors, run }) => {
    assert.equal(run(false), 1)
    assert.match(errors.join('\n'), /src\/App\.tsx 1 > baseline 0/)
    assert.equal(existsSync(baselinePath), false)
    errors.length = 0
    assert.equal(run(true), 1)
    assert.equal(existsSync(baselinePath), false)
  })
})

test('a missing baseline with a clean tree stays missing', () => {
  withTree(() => {}, ({ baselinePath, logs, run }) => {
    assert.equal(run(false), 0)
    assert.match(logs.join('\n'), /node-boundary ok: 0 files, 0 mentions/)
    assert.equal(existsSync(baselinePath), false)
  })
})

test('a lower count exits 0 and --lower rewrites only when nothing rose', () => {
  withTree((root) => {
    writeFileSync(join(root, 'src/App.tsx'), CORE_IMPORT)
    writeFileSync(
      join(root, 'docs/plugin-contract/node-boundary.json'),
      formatBaseline({ 'src/App.tsx': 2 }),
    )
  }, ({ baselinePath, logs, run }) => {
    assert.equal(run(false), 0)
    assert.match(logs.join('\n'), /node scripts\/check-node-boundary\.mjs --lower/)
    assert.match(logs.join('\n'), /src\/App\.tsx 1 < 基线 2/)
    logs.length = 0
    assert.equal(run(true), 0)
    assert.equal(readFileSync(baselinePath, 'utf8'), formatBaseline({ 'src/App.tsx': 1 }))
  })
})
