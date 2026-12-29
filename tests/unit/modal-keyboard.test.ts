import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  handleCommandPaletteShortcut,
  hasOpenModal,
  isUnclaimedEscape,
  registerModal,
  registerModalEscapeRegion
} from '../../src/renderer/src/components/modal-focus'

function keydown(key: string, modifiers: { ctrlKey?: boolean; metaKey?: boolean } = {}) {
  return Object.assign(new Event('keydown', { cancelable: true }), { key, ...modifiers })
}

describe('临时界面的键盘优先级', () => {
  const listeners = new EventTarget()
  const findPopup = vi.fn()
  const cleanups: Array<() => void> = []

  beforeEach(() => {
    vi.stubGlobal('document', {
      addEventListener: listeners.addEventListener.bind(listeners),
      removeEventListener: listeners.removeEventListener.bind(listeners),
      getElementById: () => null,
      querySelectorAll: () => [],
      querySelector: findPopup,
      activeElement: null
    })
    vi.stubGlobal('HTMLElement', class {})
    vi.stubGlobal('requestAnimationFrame', () => 1)
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    findPopup.mockReturnValue(null)
  })

  afterEach(() => {
    cleanups.reverse().forEach((dispose) => dispose())
    cleanups.length = 0
    vi.unstubAllGlobals()
  })

  function openModal(id: string, popup?: HTMLElement) {
    const element = { contains: (node: HTMLElement) => node === popup } as HTMLElement
    const onClose = vi.fn()
    cleanups.push(registerModal({ id, element, onClose, closeOnEscape: () => true }))
    return onClose
  }

  it.each([{ ctrlKey: true }, { metaKey: true }])('弹窗内禁用命令面板快捷键 %o', (modifiers) => {
    const toggle = vi.fn()
    expect(handleCommandPaletteShortcut(keydown('K', modifiers) as KeyboardEvent, toggle)).toBe(
      true
    )
    expect(toggle).toHaveBeenCalledOnce()
    openModal('details')
    const blocked = keydown('K', modifiers)
    expect(handleCommandPaletteShortcut(blocked as KeyboardEvent, toggle)).toBe(true)
    expect(blocked.defaultPrevented).toBe(true)
    expect(toggle).toHaveBeenCalledOnce()
  })

  it('先关闭笔记导入菜单并恢复其触发器焦点，再允许 Escape 关闭弹窗', () => {
    const popup = {} as HTMLElement
    const closeModal = openModal('workbench', popup)
    const restoreFocus = vi.fn()
    const dispose = registerModalEscapeRegion(popup, () => {
      restoreFocus()
      dispose()
    })
    cleanups.push(dispose)

    const escape = keydown('Escape')
    listeners.dispatchEvent(escape)
    expect(escape.defaultPrevented).toBe(true)
    expect(restoreFocus).toHaveBeenCalledOnce()
    expect(closeModal).not.toHaveBeenCalled()
    expect(hasOpenModal()).toBe(true)

    listeners.dispatchEvent(keydown('Escape'))
    expect(closeModal).toHaveBeenCalledOnce()
  })

  it('上层弹窗优先于下层弹窗里的导入菜单', () => {
    const popup = {} as HTMLElement
    const closeLower = openModal('workbench', popup)
    const closeMenu = vi.fn()
    cleanups.push(registerModalEscapeRegion(popup, closeMenu))
    const closeUpper = openModal('confirm')
    listeners.dispatchEvent(keydown('Escape'))
    expect(closeUpper).toHaveBeenCalledOnce()
    expect(closeLower).not.toHaveBeenCalled()
    expect(closeMenu).not.toHaveBeenCalled()
  })

  it('仅在没有弹窗或下拉菜单占用 Escape 时退出专注模式', () => {
    const escape = keydown('Escape') as KeyboardEvent
    expect(isUnclaimedEscape(escape)).toBe(true)
    findPopup.mockReturnValue({})
    expect(isUnclaimedEscape(escape)).toBe(false)
    findPopup.mockReturnValue(null)
    const claimed = keydown('Escape') as KeyboardEvent
    claimed.preventDefault()
    expect(isUnclaimedEscape(claimed)).toBe(false)
    openModal('delete-note')
    expect(isUnclaimedEscape(escape)).toBe(false)
  })

  it('nested data-modal-backdrop modals manage inert and restore fallback focus', () => {
    const createModal = (): HTMLElement =>
      ({
        contains: () => false
      }) as unknown as HTMLElement
    const createBackdrop = (modal: HTMLElement): HTMLElement => {
      const attributes = new Set<string>()
      return {
        contains: (node: unknown) => node === modal,
        hasAttribute: (name: string) => attributes.has(name),
        setAttribute: (name: string) => {
          attributes.add(name)
        },
        removeAttribute: (name: string) => {
          attributes.delete(name)
        }
      } as unknown as HTMLElement
    }

    const lowerModal = createModal()
    const upperModal = createModal()
    const lowerBackdrop = createBackdrop(lowerModal)
    const upperBackdrop = createBackdrop(upperModal)
    const backdrops = [lowerBackdrop, upperBackdrop]
    const querySelectorAll = vi.fn((selector: string) =>
      selector.includes('[data-modal-backdrop="true"]') ? backdrops : []
    )
    const navItem = {
      hidden: false,
      isConnected: true,
      getAttribute: () => null,
      closest: () => null,
      getClientRects: () => [{}],
      focus: () => undefined
    } as unknown as HTMLElement
    Object.assign(navItem, {
      focus: () => {
        Object.assign(document, { activeElement: navItem })
      }
    })
    const querySelector = vi.fn((selector: string) =>
      selector === '[data-testid="nav-item"], .nav-item' ? navItem : null
    )
    Object.assign(document, {
      activeElement: null,
      querySelectorAll,
      querySelector
    })

    const frames: Array<{ id: number; callback: () => void }> = []
    let nextFrameId = 1
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
      const id = nextFrameId
      nextFrameId += 1
      frames.push({ id, callback })
      return id
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      const index = frames.findIndex((frame) => frame.id === id)
      if (index >= 0) frames.splice(index, 1)
    })

    const track = (dispose: () => void): (() => void) => {
      let active = true
      const once = () => {
        if (!active) return
        active = false
        dispose()
      }
      cleanups.push(once)
      return once
    }
    const closeLower = track(
      registerModal({
        id: 'lower-modal',
        element: lowerModal,
        onClose: () => undefined,
        closeOnEscape: () => true
      })
    )
    const closeUpper = track(
      registerModal({
        id: 'upper-modal',
        element: upperModal,
        onClose: () => undefined,
        closeOnEscape: () => true
      })
    )

    expect(querySelectorAll).toHaveBeenCalledWith(
      '[data-modal-backdrop="true"], [data-testid="modal-backdrop"], .modal-backdrop, .login-dialog-backdrop'
    )
    expect(lowerBackdrop.hasAttribute('inert')).toBe(true)
    expect(upperBackdrop.hasAttribute('inert')).toBe(false)

    closeUpper()
    expect(lowerBackdrop.hasAttribute('inert')).toBe(false)
    expect(upperBackdrop.hasAttribute('inert')).toBe(false)

    closeLower()
    for (const frame of frames.splice(0)) frame.callback()

    expect(querySelector).toHaveBeenCalledWith('[data-testid="nav-item"], .nav-item')
    expect(document.activeElement).toBe(navItem)
  })
})
