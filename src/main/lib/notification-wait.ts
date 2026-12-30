import type { Notification } from 'electron'

export function showAndWaitForNotification(
  notification: Notification,
  signal?: AbortSignal
): Promise<Notification> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('系统通知等待已取消'))
      return
    }
    const settle = (error?: unknown): void => {
      clearTimeout(timer)
      notification.removeListener('show', onShow)
      notification.removeListener('failed', onFailed)
      signal?.removeEventListener('abort', onAbort)
      if (error === undefined) resolve(notification)
      else reject(error)
    }
    const onShow = (): void => settle()
    const onAbort = (): void => settle(new Error('系统通知等待已取消'))
    const onFailed = (_event: Electron.Event, error: string): void =>
      settle(new Error(error || '系统通知创建失败'))
    const timer = setTimeout(() => settle(new Error('系统通知未在预期时间内显示')), 4_000)
    notification.once('show', onShow)
    notification.once('failed', onFailed)
    signal?.addEventListener('abort', onAbort, { once: true })
    try {
      notification.show()
    } catch (error) {
      settle(error instanceof Error ? error : new Error(String(error)))
    }
  })
}
