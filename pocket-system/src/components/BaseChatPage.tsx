import type { CSSProperties, ReactNode } from 'react'

/**
 * Shared conversation shell for daily chat, project, and light-app create.
 * No light-app branching — companion chrome and attachment stack sit outside.
 */
export function BaseChatPage({
  testId,
  className,
  style,
  head,
  companion,
  toolbar,
  children,
  foot,
  'aria-label': ariaLabel,
  'aria-hidden': ariaHidden,
  dataSvScope,
  dataSvCwd,
  dataAppId,
  dataCreatePage,
  dataCreateExecuting,
}: {
  testId: string
  className?: string
  style?: CSSProperties
  head?: ReactNode
  /** Optional AgentCompanionChrome (empty when leave / no commands). */
  companion?: ReactNode
  /** Extra row under head (e.g. create Run|Chat). */
  toolbar?: ReactNode
  children?: ReactNode
  foot?: ReactNode
  'aria-label'?: string
  'aria-hidden'?: boolean | 'true' | 'false'
  dataSvScope?: string
  dataSvCwd?: string
  dataAppId?: string
  dataCreatePage?: string
  dataCreateExecuting?: string
}) {
  return (
    <div
      className={['base-chat-page', className].filter(Boolean).join(' ')}
      style={style}
      data-testid={testId}
      data-base-chat-page="1"
      data-sv-scope={dataSvScope}
      data-sv-cwd={dataSvCwd}
      data-app-id={dataAppId}
      data-create-page={dataCreatePage}
      data-create-executing={dataCreateExecuting}
      aria-label={ariaLabel}
      aria-hidden={ariaHidden}
    >
      {head}
      {toolbar}
      {companion}
      <div className="base-chat-page-body" data-testid="base-chat-page-body">
        {children}
      </div>
      {foot ? (
        <div className="base-chat-page-foot" data-testid="base-chat-page-foot">
          {foot}
        </div>
      ) : null}
    </div>
  )
}
