export interface SliderRect {
  left: number
  top: number
  width: number
  height: number
}

/** 测量分段器内当前激活按钮的位置，驱动共享滑动指示器（纯装饰，aria-hidden）。 */
export function measureActiveThumb(root: HTMLElement): SliderRect | null {
  const active = root.querySelector<HTMLElement>(
    'button[aria-selected=true], button[aria-pressed=true], button.active'
  )
  if (!active) return null
  const width = active.offsetWidth
  const height = active.offsetHeight
  const maxLeft = Math.max(0, root.clientWidth - width)
  const maxTop = Math.max(0, root.clientHeight - height)
  return {
    left: Math.min(Math.max(0, active.offsetLeft - root.scrollLeft), maxLeft),
    top: Math.min(Math.max(0, active.offsetTop - root.scrollTop), maxTop),
    width,
    height
  }
}

export function sameRect(current: SliderRect | null, next: SliderRect | null): boolean {
  if (current === next) return true
  if (!current || !next) return false
  return (
    current.left === next.left &&
    current.top === next.top &&
    current.width === next.width &&
    current.height === next.height
  )
}
