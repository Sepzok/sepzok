import { Component, Fragment, type ErrorInfo, type ReactNode } from 'react'
import { abandonFailedLastSession } from '../lib/lastSession'
import { HostRetryScreen } from './HostRetryScreen'

/** Render throw after first paint. Retry remounts children; do not ask to force-quit. */
export class BootErrorBoundary extends Component<
  { children: ReactNode; fill?: boolean },
  { failed: boolean; resetKey: number }
> {
  state = { failed: false, resetKey: 0 }

  static getDerivedStateFromError(_error: Error): { failed: boolean } {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    const detail = [
      error?.name,
      error?.message,
      error?.stack,
      info.componentStack,
    ]
      .filter(Boolean)
      .join('\n')
    console.error(`[pocket] boot render ${detail}`)
    if (this.props.fill === true) abandonFailedLastSession()
  }

  private retry = (): void => {
    this.setState((prev) => ({ failed: false, resetKey: prev.resetKey + 1 }))
  }

  render() {
    if (this.state.failed) {
      return (
        <HostRetryScreen onRetry={this.retry} fill={this.props.fill === true} />
      )
    }
    return <Fragment key={this.state.resetKey}>{this.props.children}</Fragment>
  }
}
