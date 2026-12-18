#!/usr/bin/env node
/**
 * Install portable host runner under the Sepzok data root and register
 * relative-path sv.task on space sepzok:light-apps.
 *
 *   node apps/dsh-desktop/scripts/ensure-host-task.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveDshDesktopDataRoot } from '../src/shared/dataRoot.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const pluginRoot = path.resolve(__dirname, '..')
const repoRoot = path.resolve(pluginRoot, '../..')
const SPACE_ID = 'sepzok:light-apps'
const TASK_ID = 'sepzok-vite-host'
const REL_DIR = '.sepzok-dsh-host'
const DATA_URL = (
  process.env.RECORD_STORE_URL ||
  `http://127.0.0.1:${process.env.RECORD_STORE_PORT || '4531'}`
).replace(/\/$/, '')

const TASK_BODY = {
  id: TASK_ID,
  title: 'Sepzok 本机宿主',
  sequence: 10,
  startCommand: ['node', 'host-service.mjs', 'start'],
  stopCommand: ['node', 'host-service.mjs', 'stop'],
  cwd: REL_DIR,
  healthUrl: 'http://127.0.0.1:5173/__sepzok_dsh/ok',
  note: '桌面/手机视图；相对空间数据目录 .sepzok-dsh-host',
}

function installRunner(dataRoot) {
  const destDir = path.join(dataRoot, REL_DIR)
  fs.mkdirSync(destDir, { recursive: true })
  const src = path.join(__dirname, 'host-service.mjs')
  const dest = path.join(destDir, 'host-service.mjs')
  fs.copyFileSync(src, dest)
  fs.writeFileSync(
    path.join(destDir, 'config.json'),
    `${JSON.stringify(
      {
        repoRoot,
        dataRoot,
      },
      null,
      2,
    )}\n`,
    'utf8',
  )
  return destDir
}

async function installSepzokModule() {
  const headers = {
    'content-type': 'application/json',
    'x-user-id': 'admin',
    'x-user-groups': 'base.group_system,base.group_user',
    'x-space-id': SPACE_ID,
  }
  const res = await fetch(`${DATA_URL}/v1/modules/sepzok/install`, {
    method: 'POST',
    headers,
    body: '{}',
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`install seprzok module failed: ${res.status} ${text}`)
  }
}

async function upsertTask() {
  const headers = {
    'content-type': 'application/json',
    'x-user-id': 'admin',
    'x-user-groups': 'base.group_system,base.group_user',
    'x-space-id': SPACE_ID,
  }
  await fetch(`${DATA_URL}/v1/spaces/ensure`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-user-id': 'admin',
      'x-user-groups': 'base.group_system,base.group_user',
    },
    body: JSON.stringify({
      id: SPACE_ID,
      title: '运行空间',
      path: resolveDshDesktopDataRoot(null),
    }),
  })
  await installSepzokModule()

  const get = await fetch(`${DATA_URL}/v1/tasks/${encodeURIComponent(TASK_ID)}`, {
    headers,
  })
  if (get.status === 200) {
    const patch = await fetch(`${DATA_URL}/v1/tasks/${encodeURIComponent(TASK_ID)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        title: TASK_BODY.title,
        sequence: TASK_BODY.sequence,
        startCommand: TASK_BODY.startCommand,
        stopCommand: TASK_BODY.stopCommand,
        cwd: TASK_BODY.cwd,
        healthUrl: TASK_BODY.healthUrl,
        note: TASK_BODY.note,
      }),
    })
    if (!patch.ok) {
      throw new Error(`PATCH task failed: ${patch.status} ${await patch.text()}`)
    }
    return 'updated'
  }
  const create = await fetch(`${DATA_URL}/v1/tasks`, {
    method: 'POST',
    headers,
    body: JSON.stringify(TASK_BODY),
  })
  if (!create.ok) {
    throw new Error(`POST task failed: ${create.status} ${await create.text()}`)
  }
  return 'created'
}

async function main() {
  const dataRoot = resolveDshDesktopDataRoot(null)
  const destDir = installRunner(dataRoot)
  console.log(`[ensure-host-task] runner → ${destDir}`)
  try {
    const how = await upsertTask()
    console.log(`[ensure-host-task] task ${TASK_ID} ${how} (cwd=${REL_DIR})`)
  } catch (err) {
    console.warn(
      `[ensure-host-task] 任务登记跳过（session-data 未就绪？）：${
        err instanceof Error ? err.message : String(err)
      }`,
    )
    console.warn(
      `[ensure-host-task] 文件已装好；session-data 起来后重跑：npm --prefix apps/dsh-desktop run ensure-host-task`,
    )
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
