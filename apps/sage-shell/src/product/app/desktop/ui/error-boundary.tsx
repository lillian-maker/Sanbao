import { Component, type ErrorInfo, type ReactNode } from 'react'

export interface DesktopErrorBoundaryProps {
  readonly children: ReactNode
}

interface DesktopErrorBoundaryState {
  readonly error: Error | null
}

/** Wave 1 P0: root-level React error boundary preventing white-screen crashes. */
export class DesktopErrorBoundary extends Component<DesktopErrorBoundaryProps, DesktopErrorBoundaryState> {
  override state: DesktopErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): DesktopErrorBoundaryState {
    return { error }
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error is surfaced through the fallback UI without exposing raw stacks in the headline.
  }

  private readonly reset = (): void => {
    this.setState({ error: null })
  }

  private readonly reload = (): void => {
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload()
    }
  }

  override render(): ReactNode {
    if (this.state.error === null) return this.props.children
    const detail = this.state.error.message.trim() === '' ? 'renderer-runtime-exception' : this.state.error.message
    return <section className="sg-error-boundary" role="alert" aria-label="界面恢复提示">
      <h1>界面遇到意外中断</h1>
      <p>当前窗口的渲染发生异常。你的本地数据与会话记录未受影响，可尝试恢复视图或重新加载窗口。</p>
      <div className="sg-error-boundary-actions">
        <button type="button" className="primary-button" onClick={this.reset}>恢复当前视图</button>
        <button type="button" className="text-button" onClick={this.reload}>重新加载窗口</button>
      </div>
      <details className="sage-tech-detail" data-tech-detail="true">
        <summary>查看技术详情</summary>
        <span>{detail}</span>
      </details>
    </section>
  }
}
