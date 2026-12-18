export const PAGE_THEME_PROTECT_PATH = 'page.theme.json'

export function isProtectedPageThemePath(path: string): boolean {
  return path === PAGE_THEME_PROTECT_PATH
}

export function protectedPageThemeWriteError(action: 'write' | 'edit' | 'delete'): string {
  if (action === 'delete') return '不能删除 page.theme.json。样式由宿主写入。'
  return '不能改 page.theme.json。样式由宿主写入。'
}
