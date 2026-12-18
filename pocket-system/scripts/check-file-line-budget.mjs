#!/usr/bin/env node
// Line-count ratchet for src/ and the Android main Kotlin tree. A non-generated, non-test file over 1500 lines
// must be listed below with its current line count. Listed files may shrink,
// never grow; unlisted files may not cross 1500.
import { readFileSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SOURCE_ROOTS } from './lib/source-roots.mjs'
import { expandTrackedPaths } from './lib/tracked-source.mjs'

export const LIMIT = 1500
/** Stricter ceiling for Studio capability packages and view/agent run code. */
export const STUDIO_LIMIT = 800
const ROOTS = [
  'src',
  'apps/mobile-shell/android/app/src/main/**/*.kt',
  'apps/mobile-shell/android/plugin-api',
  'packages/plugin-api',
  'packages/plugin-tools',
  'plugins',
]

function rootIsShared(root) {
  const plain = root.replace(/\/\*\*.*$/, '').replace(/\*.*$/, '')
  return SOURCE_ROOTS.some(
    (shared) => plain === shared || plain.startsWith(`${shared}/`) || shared.startsWith(`${plain}/`),
  )
}

function isStudioPath(rel) {
  return (
    rel === 'src/views/StudioView.tsx' ||
    rel.startsWith('src/views/studio/') ||
    rel.startsWith('src/light-app/') ||
    rel.startsWith('src/voxel-preview/') ||
    rel.startsWith('src/lib/studio/') ||
    rel.startsWith(
      'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/',
    )
  )
}

// path -> line count ceiling (lower it when a split lands; remove at <= LIMIT)
export const BUDGET = new Map([
  ['src/lib/agent/kernel/runToolLoop.ts', 1832],
  ['src/lib/officialTemplates/catalog.ts', 1624],
  ['src/lib/presets/actor2d-studio/main.js', 2336],
  ['src/lib/presets/webgl-scene-moba/main.js', 2164],
  ['src/lib/presets/webgl-shared/GLTFLoader.js', 3629],
  ['src/lib/presets/webgl-shared/characterKit.js', 2299],
  ['src/styles/in-use-home.css', 2765],
  ['src/views/LibraryView.tsx', 1763],
  ['apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt', 1775],
  ['plugins/node-nearby/android/src/main/kotlin/app/sepzok/runtime/lan/OpenAppReplicaCore.kt', 3344],
  ['plugins/nearby-transfer/android/src/main/kotlin/app/sepzok/runtime/lan/PackageTransferCore.kt', 2099],
  ['plugins/nearby-transfer/ios/PackageTransferCore.swift', 2035],
  ['plugins/node-nearby/ios/ReplicaHost.swift', 2170],
  ['plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmOnDeviceCore.kt', 1526],
])

/**
 * Studio paths over STUDIO_LIMIT must be listed. Ceiling only goes down;
 * remove the entry when the file is at or under STUDIO_LIMIT.
 */
export const STUDIO_BUDGET = new Map([])

const IGNORED = /\.test\.[cm]?[jt]sx?$|Test\.kt$|\.d\.[cm]?ts$|\.generated\./
const PACKED = /\.(gz|png|webp|jpg|jpeg|gif|jar|aar|so|zip|tflite|bin|onnx|webm|mp4|apk|dex|class)$/i
const PLUGIN_BUILD = /^plugins\/[^/]+\/android\/build\//

function countLines(text) {
  if (!text) return 0
  const n = text.split('\n').length
  return text.endsWith('\n') ? n - 1 : n
}

export function checkBudget(
  root,
  budget = BUDGET,
  limit = LIMIT,
  studioBudget = STUDIO_BUDGET,
  studioLimit = STUDIO_LIMIT,
) {
  for (const root of ROOTS) {
    if (!rootIsShared(root)) {
      throw new Error(`line budget root ${root} is outside the shared source roots`)
    }
  }
  const files = expandTrackedPaths(
    root,
    execFileSync('git', ['ls-files', '-z', '--', ...ROOTS], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    })
      .split('\0')
      .filter(Boolean),
  ).filter((f) => {
    if (IGNORED.test(f) || PACKED.test(f) || PLUGIN_BUILD.test(f)) return false
    try {
      return statSync(join(root, f)).isFile()
    } catch {
      return false
    }
  })
  const errors = []
  const hints = []
  const seen = new Set()
  const studioSeen = new Set()
  for (const rel of files) {
    const lines = countLines(readFileSync(join(root, rel), 'utf8'))
    const cap = budget.get(rel)
    if (cap === undefined) {
      if (lines > limit) {
        errors.push(`${rel}: ${lines} 行，超过 ${limit}；拆分，或经评审后写入名单`)
      }
    } else {
      seen.add(rel)
      if (lines > cap) {
        errors.push(`${rel}: ${lines} 行，超过名单上限 ${cap}；行数只许降不许升`)
      } else if (lines <= limit) {
        errors.push(`${rel}: 已降到 ${lines} 行，从名单里删除`)
      } else if (lines < cap) {
        hints.push(`${rel}: ${lines} 行，可把上限从 ${cap} 降到 ${lines}`)
      }
    }

    if (!isStudioPath(rel)) continue
    const studioCap = studioBudget.get(rel)
    if (studioCap === undefined) {
      if (lines > studioLimit) {
        errors.push(
          `${rel}: ${lines} 行，超过 Studio 上限 ${studioLimit}；拆分，或经评审后写入 Studio 名单`,
        )
      }
      continue
    }
    studioSeen.add(rel)
    if (lines > studioCap) {
      errors.push(
        `${rel}: ${lines} 行，超过 Studio 名单上限 ${studioCap}；行数只许降不许升`,
      )
    } else if (lines <= studioLimit) {
      errors.push(`${rel}: 已降到 ${lines} 行，从 Studio 名单里删除`)
    } else if (lines < studioCap) {
      hints.push(
        `${rel}: ${lines} 行，可把 Studio 上限从 ${studioCap} 降到 ${lines}`,
      )
    }
  }
  for (const rel of budget.keys()) {
    if (!seen.has(rel)) errors.push(`${rel}: 名单里的文件不存在或未被 git 跟踪`)
  }
  for (const rel of studioBudget.keys()) {
    if (!studioSeen.has(rel)) {
      errors.push(`${rel}: Studio 名单里的文件不存在或未被 git 跟踪`)
    }
  }
  return { errors, hints }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const { errors, hints } = checkBudget(root)
  for (const h of hints) console.log(`hint: ${h}`)
  if (errors.length) {
    for (const e of errors) console.error(`check-file-line-budget: ${e}`)
    process.exit(1)
  }
  console.log(
    `check-file-line-budget: ok (${BUDGET.size} listed, ${STUDIO_BUDGET.size} studio)`,
  )
}
