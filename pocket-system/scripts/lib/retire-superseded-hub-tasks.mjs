/**
 * After the ops gateway owns all hub menus, delete leftover per-console sv.task
 * rows so rail / webpage start cannot bind the wrong (legacy) port.
 */
export const SUPERSEDED_HUB_TASK_IDS = Object.freeze([
  'dev-worktree-hub',
  'dev-feedback-hub',
  'dev-release-hub',
  'dev-device-hub',
  'dev-plugin-arch-hub',
  'local-paths-hub',
])

function dataBase(env = process.env) {
  return String(env.RECORD_STORE_URL || 'http://127.0.0.1:4531').replace(/\/$/, '')
}

/**
 * @param {string} spaceId
 * @param {string} taskId
 * @param {NodeJS.ProcessEnv} [env]
 */
async function deleteTask(spaceId, taskId, env = process.env) {
  const res = await fetch(
    `${dataBase(env)}/v1/tasks/${encodeURIComponent(taskId)}`,
    {
      method: 'DELETE',
      headers: {
        'x-space-id': spaceId,
        'x-user-id': 'admin',
        'x-user-groups': 'base.group_system,base.group_user',
      },
    },
  )
  if (res.status === 404) return { id: taskId, how: 'absent' }
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`delete task ${taskId}: ${res.status} ${text}`)
  }
  return { id: taskId, how: 'deleted' }
}

/**
 * @param {{ spaceId: string, env?: NodeJS.ProcessEnv, ids?: string[] }} opts
 */
export async function retireSupersededHubTasks(opts) {
  const env = opts.env || process.env
  const ids = opts.ids || SUPERSEDED_HUB_TASK_IDS
  /** @type {{ id: string, how: string }[]} */
  const results = []
  for (const id of ids) {
    results.push(await deleteTask(opts.spaceId, id, env))
  }
  return results
}
