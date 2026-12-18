import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

const PARTS = [
  '../InUseHomeView.tsx',
  'InUseHomeViewBody.tsx',
  'InUseHomeLocalLauncher.tsx',
  'InUseHomeBottomChrome.tsx',
  'useInUseHomeAppGrid.ts',
  'useInUseHomeOpenViaHandoff.ts',
  'useInUseHomePhoneNav.ts',
  'useInUseHomePeerLifecycle.ts',
  'useInUseHomeDeviceDock.ts',
]

/** 首页实现源文件合集（契约测试读源码时用）。 */
export function readInUseHomeViewSource() {
  return PARTS.map((rel) => readFileSync(join(here, rel), 'utf8')).join('\n\n')
}