export function channelCatalogAvailable() {
  return false
}

export async function loadChannelCatalog() {
  throw new Error('External channel catalogs are unavailable in this distribution.')
}
