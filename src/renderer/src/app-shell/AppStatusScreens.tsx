import type { JSX } from 'react'
import { X } from 'lucide-react'
import { createModuleCx } from '../lib/css-modules'
import appShellStyles from './AppShell.module.css'

const cx = createModuleCx(appShellStyles)

export function AppFatalScreen({ fatal }: { fatal: string }): JSX.Element {
  return (
    <div className={cx('fatal-screen')}>
      <div className={`card ${cx('fatal-card')}`}>
        <div className={cx('empty-icon')} style={{ margin: '0 auto 12px' }}>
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
    <div className={cx('loading-screen')} data-testid="loading-screen">
      <div className={cx('loading-card')}>
        <div className={cx('spinner')} />
        <div>正在载入本地课程与任务…</div>
      </div>
    </div>
  )
}
