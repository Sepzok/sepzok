/**
 * Menu / group chat ownership: one session-data chat entry under the menu.
 * The bridge does not keep a second bindKey map on disk.
 */

const DATA_BASE = String(
  process.env.RECORD_STORE_URL || 'http://127.0.0.1:4531',
)
  .trim()
  .replace(/\/+$/, '')

/**
 * @param {string} bindKey
 */
export function isMenuBindKey(bindKey) {
  const key = String(bindKey || '')
  return key.startsWith('sv:menu:') || key.startsWith('sv:group:')
}

/**
 * @param {string} bindKey
 * @param {{ id?: string, actionId?: string | null }[]} [menus]
 */
export function menuIdFromBindKey(bindKey, menus = []) {
  const key = String(bindKey || '')
  if (key.startsWith('sv:group:')) {
    const match = /^sv:group:[^:]+:(.+)$/.exec(key)
    return match ? match[1] : ''
  }
  if (key.startsWith('sv:menu:')) {
    const actionId = key.slice('sv:menu:'.length)
    const menu = (menus || []).find((row) => String(row?.actionId || '') === actionId)
    return menu ? String(menu.id || '') : ''
  }
  return ''
}

/**
 * @param {{ fetchImpl?: typeof fetch, dataBase?: string }} [opts]
 */
export function createMenuChatOwner(opts = {}) {
  const fetchImpl = opts.fetchImpl || fetch
  const dataBase = String(opts.dataBase || DATA_BASE).replace(/\/+$/, '')

  /**
   * @param {string} spaceId
   * @param {string} pathname
   * @param {RequestInit} [init]
   */
  async function data(spaceId, pathname, init) {
    const res = await fetchImpl(`${dataBase}${pathname}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        'x-space-id': spaceId,
        'x-user-id': 'admin',
        'x-user-groups': 'base.group_system,base.group_user',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers || {}),
      },
    })
    const text = await res.text()
    let body = {}
    try {
      body = text ? JSON.parse(text) : {}
    } catch {
      body = { error: text }
    }
    if (!res.ok) {
      throw new Error(String(body.error || body.message || `data_${res.status}`))
    }
    return body
  }

  return {
    /**
     * @param {string} spaceId
     * @param {string} bindKey
     * @returns {Promise<string[]>}
     */
    async listSessionIds(spaceId, bindKey) {
      if (!isMenuBindKey(bindKey)) return []
      const menus = bindKey.startsWith('sv:menu:')
        ? (await data(spaceId, '/v1/menus')).menus || []
        : []
      const menuId = menuIdFromBindKey(bindKey, menus)
      if (!menuId) return []
      const listed = await data(spaceId, '/v1/entry-placements')
      return (listed.placements || [])
        .filter((row) => row && row.kind === 'chat' && row.menuId === menuId && row.ref)
        .map((row) => String(row.ref))
    },

    /**
     * Register after the first real message. Blank ensure does not call this.
     * @param {string} spaceId
     * @param {string} bindKey
     * @param {string} sessionId
     */
    async register(spaceId, bindKey, sessionId) {
      const id = String(sessionId || '').trim()
      if (!id || !isMenuBindKey(bindKey)) return false
      const menus = bindKey.startsWith('sv:menu:')
        ? (await data(spaceId, '/v1/menus')).menus || []
        : []
      const menuId = menuIdFromBindKey(bindKey, menus)
      if (!menuId) throw new Error('menu_not_found')
      await data(spaceId, '/v1/entry-placements', {
        method: 'PUT',
        body: JSON.stringify({ kind: 'chat', ref: id, menuId }),
      })
      return true
    },
  }
}
