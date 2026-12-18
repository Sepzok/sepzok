#!/usr/bin/env node
/**
 * Register the workspace bridge as sv.task.
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveSpaceId } from '../dev-device-hub/resolve-space-id.mjs'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const WORKSPACE_BRIDGE_TASK_ID = 'workspace-bridge'
const PORT = 38474

export function workspaceBridgeTaskBody() {
  return {
    id: WORKSPACE_BRIDGE_TASK_ID,
    title: '工作台桥',
    sequence: 31,
    startCommand: ['node', 'scripts/dev-workspace-bridge/service.mjs', 'start'],
    stopCommand: ['node', 'scripts/dev-workspace-bridge/service.mjs', 'stop'],
    healthUrl: `http://127.0.0.1:${PORT}/health`,
    note: '编程工作台桥（38474），随 DSH 网页进程监听',
    menuIds: ['sepzok.menu_workspace'],
  }
}

function dataBase(env = process.env) {
  return String(env.RECORD_STORE_URL || 'http://127.0.0.1:4531').replace(/\/$/, '')
}

async function data(spaceId, method, path, body, env = process.env) {
  const res = await fetch(`${dataBase(env)}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-space-id': spaceId,
      'x-user-id': 'admin',
      'x-user-groups': 'base.group_system,base.group_user',
    },
    body: body == null ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = { raw: text }
  }
  return { ok: res.ok, status: res.status, json }
}

export async function ensureWorkspaceBridgeTask(opts) {
  const env = opts.env || process.env
  const spaceId = opts.spaceId
  const body = workspaceBridgeTaskBody()
  const get = await data(spaceId, 'GET', `/v1/tasks/${encodeURIComponent(body.id)}`, undefined, env)
  if (get.status === 200) {
    const patch = await data(
      spaceId,
      'PATCH',
      `/v1/tasks/${encodeURIComponent(body.id)}`,
      {
        title: body.title,
        sequence: body.sequence,
        startCommand: body.startCommand,
        stopCommand: body.stopCommand,
        healthUrl: body.healthUrl,
        note: body.note,
        menuIds: body.menuIds,
      },
      env,
    )
    if (!patch.ok) throw new Error(`PATCH ${body.id}: ${patch.status}`)
    return { spaceId, how: 'updated', task: body }
  }
  const create = await data(spaceId, 'POST', '/v1/tasks', body, env)
  if (!create.ok) throw new Error(`POST ${body.id}: ${create.status} ${JSON.stringify(create.json)}`)
  return { spaceId, how: 'created', task: body }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const spaceId = resolveSpaceId(REPO_ROOT, process.env)
  const result = await ensureWorkspaceBridgeTask({ spaceId })
  console.log(`workspace-bridge task ${result.how} → ${result.spaceId}`)
}
