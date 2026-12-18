import { t } from './i18n.ts'

/** Product title: 随造 / Sepzok (host locale). */
export function sepzokProductTitle(): string {
  return t('product.name')
}

/** Root phone view switcher title (iframe host home + phone chrome). */
export function sepzokPhoneViewTitle(): string {
  return t('view.phone')
}

/** Root desktop view switcher title (iframe host DesktopCompositor). */
export function sepzokDesktopViewTitle(): string {
  return t('view.desktop')
}

/** Sepzok child folders: 我的 / 互联. */
export function scopeFolderTitle(
  scope: 'mine' | 'linked' | 'local' | 'cloud',
): string {
  if (scope === 'linked') return t('folder.linked')
  // local / cloud aliases → 我的 after fusion
  return t('folder.mine')
}

/** @deprecated use scopeFolderTitle('mine') */
export function mineCloudProductTitle(): string {
  return scopeFolderTitle('mine')
}

/** Folder scope list view title (我的 / 互联 app rails). */
export function sepzokScopeViewTitle(): string {
  return t('view.scope')
}
