import type { JSX } from 'react'
import { AlertTriangle, Bell, BellOff, RefreshCw } from 'lucide-react'
import { createModuleCx } from '../../lib/css-modules'
import { Button } from '../../ui/primitives'
import panelStyles from './CourseActivitiesPanel.module.css'

const cx = createModuleCx(panelStyles)

export interface CourseActivityBannersProps {
  error: string | null
  loading: boolean
  readOnly: boolean
  incompleteKeys: readonly string[]
  incompleteWarnings: readonly string[]
  scopedIgnoredKeys: readonly string[]
  courseNames: ReadonlyMap<string, string>
  onRefresh?: (() => void | Promise<void>) | undefined
  onToggleCourseIgnored?:
    | ((courseKey: string, ignored: boolean) => void | Promise<void>)
    | undefined
}

export function CourseActivityBanners({
  error,
  loading,
  readOnly,
  incompleteKeys,
  incompleteWarnings,
  scopedIgnoredKeys,
  courseNames,
  onRefresh,
  onToggleCourseIgnored
}: CourseActivityBannersProps): JSX.Element {
  return (
    <div className={cx('act-banners')}>
      {error ? (
        <div className={cx('act-banner', 'is-danger')} role="alert">
          <AlertTriangle size={15} className={cx('act-banner-icon')} aria-hidden="true" />
          <div className={cx('act-banner-copy')}>
            <strong>课堂活动读取失败</strong>
            <p>{error}</p>
          </div>
          {onRefresh ? (
            <div className={cx('act-banner-actions')}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void onRefresh()}
                disabled={loading || readOnly}
                title={readOnly ? '只读工作区不能写入活动扫描结果' : undefined}
              >
                <RefreshCw size={12} aria-hidden="true" />
                重试
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
      {incompleteKeys.length > 0 ? (
        <div className={cx('act-banner', 'is-warning')} role="status">
          <AlertTriangle size={15} className={cx('act-banner-icon')} aria-hidden="true" />
          <div className={cx('act-banner-copy')}>
            <strong>{incompleteKeys.length} 门课程扫描不完整，签到情况可能缺失</strong>
            <p>
              读取失败或部分失败不代表没有签到；请重试读取，或前往官方页面确认。
              {incompleteWarnings.length > 0 ? ` ${incompleteWarnings[0] ?? ''}` : ''}
              {incompleteWarnings.length > 1
                ? ` 另有 ${incompleteWarnings.length - 1} 条提示。`
                : ''}
            </p>
          </div>
          {onRefresh ? (
            <div className={cx('act-banner-actions')}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void onRefresh()}
                disabled={loading || readOnly}
                title={readOnly ? '只读工作区不能写入活动扫描结果' : undefined}
              >
                <RefreshCw size={12} aria-hidden="true" />
                重新读取
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
      {scopedIgnoredKeys.length > 0 ? (
        <div className={cx('act-banner', 'is-muted')} role="status">
          <BellOff size={15} className={cx('act-banner-icon')} aria-hidden="true" />
          <div className={cx('act-banner-copy')}>
            <strong>已忽略 {scopedIgnoredKeys.length} 门课程的活动提醒</strong>
            <p>这些课程不会出现在今日活动提醒中，但仍可在此查看只读扫描结果。</p>
          </div>
          <div className={cx('act-banner-actions')}>
            {scopedIgnoredKeys.slice(0, 3).map((key) => (
              <Button
                key={key}
                variant="ghost"
                size="sm"
                disabled={!onToggleCourseIgnored || readOnly}
                title={
                  readOnly
                    ? '只读工作区不能修改活动提醒设置'
                    : `恢复 ${courseNames.get(key) ?? key} 的活动提醒`
                }
                onClick={() => {
                  void onToggleCourseIgnored?.(key, false)
                }}
              >
                <Bell size={12} aria-hidden="true" />
                <span className={cx('act-banner-action-label')}>
                  恢复 {courseNames.get(key) ?? key}
                </span>
              </Button>
            ))}
            {scopedIgnoredKeys.length > 3 ? (
              <span className={cx('act-banner-note')}>
                另有 {scopedIgnoredKeys.length - 3} 门可在课程页恢复
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
