import { useLayoutEffect, useState, type RefObject } from 'react'
import type { PaletteResultItem } from '@shared/command-search'

export interface PaletteHighlight {
  top: number
  height: number
  ready: boolean
}

export function usePaletteHighlight({
  open,
  activeIndex,
  items,
  searchResult,
  listRef
}: {
  open: boolean
  activeIndex: number
  items: readonly PaletteResultItem[]
  searchResult: unknown
  listRef: RefObject<HTMLDivElement | null>
}): PaletteHighlight {
  const [highlight, setHighlight] = useState<PaletteHighlight>({
    top: 0,
    height: 0,
    ready: false
  })

  useLayoutEffect(() => {
    if (!open) return
    const list = listRef.current
    if (!list) return
    const activeSelector = `[data-index="${activeIndex}"]`
    const measure = (): void => {
      const active = list.querySelector<HTMLElement>(activeSelector)
      if (!active) {
        setHighlight((prev) => (prev.ready ? { ...prev, ready: false } : prev))
        return
      }
      const top = active.offsetTop
      const height = active.offsetHeight
      setHighlight((prev) =>
        prev.ready && prev.top === top && prev.height === height
          ? prev
          : { top, height, ready: true }
      )
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    const active = list.querySelector<HTMLElement>(activeSelector)
    if (active) observer.observe(active)
    return () => observer.disconnect()
  }, [activeIndex, items, listRef, open, searchResult])

  return highlight
}
