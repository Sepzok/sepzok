export const SHOP_SELFHOST_ONLY_CODE = 'shop_selfhost_only'
export const SHOP_SELFHOST_ONLY_MESSAGE = '店招在已认领的 peer 上，请先登录线上服务'

export function isSelfhostCloudBackend(backendId: string): boolean {
  return backendId.startsWith('cloud-selfhost:')
}

export function isShopSelfhostOnlyError(err: {
  code?: unknown
  error?: unknown
}): boolean {
  return (
    err.code === SHOP_SELFHOST_ONLY_CODE || err.error === SHOP_SELFHOST_ONLY_CODE
  )
}
