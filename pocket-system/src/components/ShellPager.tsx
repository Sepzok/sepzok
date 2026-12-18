import { type ReactNode } from 'react'

/** 首页宿主页面轨道。 */
export function ShellPager({ children }: { children: ReactNode }) {
  return <div className="shell-pager">{children}</div>
}
