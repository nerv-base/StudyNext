import { useEffect, useState, type JSX } from 'react'
import { BellRing, Clock3, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { BrandMark } from '../BrandMark'
import rest from './QuickStartScenesRest.module.css'
import styles from './QuickStartScenesBase.module.css'
const s: Record<string, string> = { ...styles, ...rest }

const cx = (...parts: (string | false | null | undefined)[]): string =>
  parts
    .filter((part): part is string => typeof part === 'string' && part.length > 0)
    .flatMap((part) => part.split(/\s+/))
    .map((token) => {
      const key = token
        .replace(/^qs-/, '')
        .replace(/--/g, '-')
        .replace(/-([a-z])/g, (_, char: string) => char.toUpperCase())
      return s[key]
    })
    .filter((name): name is string => typeof name === 'string' && name.length > 0)
    .join(' ')

export interface HomeworkShieldSceneProps {
  phase: number
  onInteract: () => void
}

const SCORES: readonly { course: string; score: string }[] = [
  { course: '高等数学Ⅰ', score: '93' },
  { course: '数据结构与算法', score: '88' }
]

const FOCUS: readonly string[] = ['focus', 'grades', 'toast', 'safe']

/**
 * 场景 4 · 微缩作业与成绩
 * 左：焦点优先作业卡（倒计时轻微呼吸脉动）+ 语义状态行（钴蓝实心点「未提交」/ 琥珀时钟
 * 「待审核」）+ 底部绿色安全确认条（phase 3 描边点亮）；右上：官方成绩单，phase 1 自动
 * 触发（或点眼睛按钮手动切换）玻璃扫光幕布 + blur(7px) 柔和磨砂遮罩；右下：Windows 11
 * 原生磨砂通知卡，phase 2 从右下角以弹簧曲线滑入浮起（独立槽位，绝不遮挡正文）。
 */
export function HomeworkShieldScene({ phase, onInteract }: HomeworkShieldSceneProps): JSX.Element {
  const [maskManual, setMaskManual] = useState<boolean | null>(null)
  const [toastManual, setToastManual] = useState<boolean | null>(null)
  const [sweepKey, setSweepKey] = useState(0)

  useEffect(() => {
    setMaskManual(null)
    setToastManual(null)
  }, [phase])

  const masked = maskManual ?? phase >= 1
  const toastOn = toastManual ?? phase >= 2
  const focus = FOCUS[phase] ?? 'focus'
  const blk = (name: string): string => (name === focus ? 'qs-blk is-focus' : 'qs-blk is-dim')
  const maskCls = masked ? cx('qs-mask is-masked') : cx('qs-mask')

  const toggleMask = (): void => {
    onInteract()
    setMaskManual(!masked)
    setSweepKey((value) => value + 1)
  }

  return (
    <div className={cx('qs-mini qs-scene-homework')} data-phase={phase}>
      <div className={cx('qs-hw')}>
        <section
          className={cx(`${blk('focus')} qs-card qs-col qs-pane qs-hw-focus`)}
          data-qs-demo={phase === 0 ? 'current' : undefined}
        >
          <div className={cx('qs-row qs-ddl')}>
            <span className={cx('qs-ddl-badge')} aria-hidden="true">
              <Clock3 size={15} />
            </span>
            <span className={cx('qs-col qs-ddl-copy')}>
              <span className={cx('qs-muted')}>下一步优先 · 数据结构与算法</span>
              <strong>实验三最短路径</strong>
            </span>
            <span className={cx('qs-row qs-ddl-when')}>
              <b className={cx('qs-ddl-left')}>剩 6 小时</b>
              <em>12月17日 23:59</em>
            </span>
          </div>

          <div className={cx('qs-col qs-task-rows')}>
            <span className={cx('qs-task-row')}>
              <i className={cx('qs-dot')} aria-hidden="true" />
              <span>德法作业4</span>
              <em className={cx('qs-auto')}>未提交</em>
            </span>
            <span className={cx('qs-task-row')}>
              <Clock3 size={12} className={cx('qs-clock')} aria-hidden="true" />
              <span>程序设计基础 · 平时作业</span>
              <em className={cx('qs-auto')}>待审核</em>
            </span>
          </div>

          <p
            className={cx(`${blk('safe')} qs-safe`)}
            data-qs-demo={phase === 3 ? 'current' : undefined}
          >
            <ShieldCheck size={13} aria-hidden="true" />
            草稿暂存官方页 · 最终人工确认提交
          </p>
        </section>

        <section className={cx(`${blk('grades')} qs-card qs-col qs-pane qs-hw-grades`)}>
          <i key={sweepKey} className={cx('qs-sweep')} aria-hidden="true" />
          <div className={cx('qs-row')}>
            <span className={cx('qs-muted')}>教务官方成绩单</span>
            <button
              type="button"
              aria-pressed={masked}
              data-qs-demo={phase === 1 ? 'current' : undefined}
              className={cx('qs-btn qs-auto')}
              onClick={toggleMask}
            >
              {masked ? (
                <>
                  <EyeOff size={12} aria-hidden="true" />
                  已遮罩
                </>
              ) : (
                <>
                  <Eye size={12} aria-hidden="true" />
                  隐私遮罩
                </>
              )}
            </button>
          </div>
          <div className={cx('qs-row qs-gpa')}>
            <span>加权 GPA</span>
            <b className={cx(maskCls)}>4.20</b>
            <span className={cx('qs-gpa-scale')} aria-hidden="true">
              <i style={{ width: '84%' }} />
            </span>
          </div>
          <div className={cx('qs-scores')}>
            {SCORES.map((row) => (
              <span key={row.course}>
                <em>{row.course}</em>
                <b className={cx(maskCls)}>{row.score}</b>
              </span>
            ))}
          </div>
        </section>

        <div
          className={cx(`${blk('toast')} qs-toast-slot`)}
          data-qs-demo={phase === 2 ? 'current' : undefined}
        >
          <div
            className={cx(toastOn ? 'qs-card qs-col qs-toast is-on' : 'qs-card qs-col qs-toast')}
          >
            <span className={cx('qs-row qs-toast-head')}>
              <BrandMark size={14} />
              StudyNext
              <em className={cx('qs-auto')}>刚刚</em>
            </span>
            <strong className={cx('qs-inline')}>
              <BellRing size={11} aria-hidden="true" />
              离屏 DDL 提醒
            </strong>
            <span>《数据结构实验三》3 小时后截止</span>
          </div>
        </div>
      </div>
    </div>
  )
}
