import type { JSX } from 'react'
import { X } from 'lucide-react'

export function AppFatalScreen({ fatal }: { fatal: string }): JSX.Element {
  return (
    <div className="fatal-screen">
      <div className="card fatal-card">
        <div className="empty-icon" style={{ margin: '0 auto 12px' }}>
          <X />
        </div>
        <h1>应用初始化失败</h1>
        <p>{fatal}</p>
        <button type="button" className="btn primary" onClick={() => window.location.reload()}>
          重新加载界面
        </button>
      </div>
    </div>
  )
}

export function AppLoadingScreen(): JSX.Element {
  return (
    <div className="loading-screen">
      <div className="loading-card">
        <div className="spinner" />
        <div>正在载入本地课程与任务…</div>
      </div>
    </div>
  )
}
