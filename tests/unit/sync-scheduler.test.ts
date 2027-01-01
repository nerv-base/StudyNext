import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTO_SYNC_RESUME_MIN_MINUTES, DEFAULT_SETTINGS } from '../../src/shared/constants'
import {
  chaoxingRetryCourseOptionsSchema,
  chaoxingSyncModeSchema,
  settingsPatchSchema
} from '../../src/shared/validation'

type VisibilityListener = (event: { type: string }) => void

interface SyncSchedulerOptions {
  enabled: boolean
  intervalMinutes: number
  getLastSyncAt: () => string | null
  canRun: () => boolean
  run: (reason: 'startup' | 'interval' | 'resume') => Promise<boolean>
}

interface SyncSchedulerModule {
  useSyncScheduler: (options: SyncSchedulerOptions) => void
}

const syncSchedulerModulePath = '../../src/renderer/src/hooks/useSyncScheduler'

class FakeElement {
  readonly nodeType = 1
  readonly namespaceURI = 'http://www.w3.org/1999/xhtml'
  readonly childNodes: FakeElement[] = []
  readonly style: Record<string, string> = {}
  parentNode: FakeElement | FakeDocument | null = null
  nextSibling: FakeElement | null = null
  previousSibling: FakeElement | null = null
  nodeValue: string | null = null
  textContent = ''
  private readonly attributes = new Map<string, string>()

  constructor(
    readonly ownerDocument: FakeDocument,
    readonly nodeName: string
  ) {}

  get tagName(): string {
    return this.nodeName
  }

  get firstChild(): FakeElement | null {
    return this.childNodes[0] ?? null
  }

  appendChild(child: FakeElement): FakeElement {
    return this.insertBefore(child, null)
  }

  insertBefore(child: FakeElement, reference: FakeElement | null): FakeElement {
    if (child.parentNode instanceof FakeElement) child.parentNode.removeChild(child)
    const index = reference ? this.childNodes.indexOf(reference) : -1
    if (index === -1) this.childNodes.push(child)
    else this.childNodes.splice(index, 0, child)
    child.parentNode = this
    this.updateSiblings()
    return child
  }

  removeChild(child: FakeElement): FakeElement {
    const index = this.childNodes.indexOf(child)
    if (index >= 0) this.childNodes.splice(index, 1)
    child.parentNode = null
    child.previousSibling = null
    child.nextSibling = null
    this.updateSiblings()
    return child
  }

  setAttribute(name: string, value: string): void {
    const text = String(value)
    this.attributes.set(name, text)
    const target = this as unknown as Record<string, unknown>
    target[name] = text
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name)
    delete (this as unknown as Record<string, unknown>)[name]
  }

  addEventListener(): void {}

  removeEventListener(): void {}

  contains(node: unknown): boolean {
    return node === this || this.childNodes.some((child) => child.contains(node))
  }

  getBoundingClientRect(): {
    x: number
    y: number
    top: number
    left: number
    right: number
    bottom: number
    width: number
    height: number
  } {
    return { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }
  }

  private updateSiblings(): void {
    this.childNodes.forEach((child, index) => {
      child.previousSibling = this.childNodes[index - 1] ?? null
      child.nextSibling = this.childNodes[index + 1] ?? null
    })
  }
}

class FakeDocument {
  readonly nodeType = 9
  readonly nodeName = '#document'
  readonly ownerDocument: FakeDocument = this
  readonly defaultView: unknown = globalThis
  readonly documentElement = new FakeElement(this, 'HTML')
  readonly body = new FakeElement(this, 'BODY')
  readonly head = new FakeElement(this, 'HEAD')
  visibilityState: 'hidden' | 'visible' = 'hidden'
  private readonly listeners = new Map<string, Set<VisibilityListener>>()

  createElement(name: string): FakeElement {
    return new FakeElement(this, name.toUpperCase())
  }

  createElementNS(_namespace: string | null, name: string): FakeElement {
    return this.createElement(name)
  }

  createTextNode(text: string): FakeElement {
    const node = new FakeElement(this, '#text')
    node.nodeValue = text
    node.textContent = text
    return node
  }

  addEventListener(type: string, listener: unknown): void {
    if (typeof listener !== 'function') return
    const callbacks = this.listeners.get(type) ?? new Set<VisibilityListener>()
    callbacks.add(listener as VisibilityListener)
    this.listeners.set(type, callbacks)
  }

  removeEventListener(type: string, listener: unknown): void {
    if (typeof listener !== 'function') return
    this.listeners.get(type)?.delete(listener as VisibilityListener)
  }

  setVisibility(state: 'hidden' | 'visible'): void {
    if (this.visibilityState === state) return
    this.visibilityState = state
    for (const listener of this.listeners.get('visibilitychange') ?? []) {
      listener({ type: 'visibilitychange' })
    }
  }
}

interface RenderedScheduler {
  unmount: () => Promise<void>
}

let fakeDocument: FakeDocument
const mounted: RenderedScheduler[] = []

function installFakeDom(): FakeDocument {
  const document = new FakeDocument()
  vi.stubGlobal('document', document)
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('HTMLIFrameElement', class HTMLIFrameElement {})
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  return document
}

async function renderScheduler(options: SyncSchedulerOptions): Promise<RenderedScheduler> {
  const { useSyncScheduler } = await vi.importActual<SyncSchedulerModule>(syncSchedulerModulePath)
  const { createRoot } = await import('react-dom/client')
  const container = document.createElement('div')
  const root = createRoot(container)
  function Harness(): null {
    useSyncScheduler(options)
    return null
  }
  await act(async () => {
    root.render(createElement(Harness))
  })
  const rendered = {
    unmount: async () => {
      await act(async () => {
        root.unmount()
      })
    }
  }
  mounted.push(rendered)
  return rendered
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-22T10:00:00.000Z'))
  fakeDocument = installFakeDom()
})

afterEach(async () => {
  for (const rendered of mounted.splice(0).reverse()) {
    await rendered.unmount()
  }
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('shared sync contracts', () => {
  it('defaults auto refresh to 15 minutes with a 10-minute resume threshold', () => {
    expect(DEFAULT_SETTINGS.autoRefreshMinutes).toBe(15)
    expect(AUTO_SYNC_RESUME_MIN_MINUTES).toBe(10)
  })

  it.each(['auto', 'smart', 'deep'] as const)('accepts Chaoxing sync mode %s', (mode) => {
    expect(chaoxingSyncModeSchema.parse(mode)).toBe(mode)
  })

  it.each(['manual', 'AUTO', '', null, 1])('rejects invalid Chaoxing sync mode %j', (mode) => {
    expect(chaoxingSyncModeSchema.safeParse(mode).success).toBe(false)
  })

  it('accepts valid Chaoxing retry-course options', () => {
    expect(chaoxingRetryCourseOptionsSchema.parse({})).toEqual({})
    expect(
      chaoxingRetryCourseOptionsSchema.parse({
        scanResources: true,
        silent: false,
        onlyIfStaleMs: 24 * 60 * 60 * 1000
      })
    ).toEqual({
      scanResources: true,
      silent: false,
      onlyIfStaleMs: 24 * 60 * 60 * 1000
    })
  })

  it.each([
    { scanResources: 'yes' },
    { silent: 1 },
    { onlyIfStaleMs: -1 },
    { onlyIfStaleMs: 1.5 },
    { onlyIfStaleMs: 24 * 60 * 60 * 1000 + 1 },
    { scanResources: true, extra: true }
  ])('rejects invalid or extended Chaoxing retry-course options %j', (options) => {
    expect(chaoxingRetryCourseOptionsSchema.safeParse(options).success).toBe(false)
  })

  it.each([0, 3, 5, 10, 15, 30, 60])(
    'accepts autoRefreshMinutes %i in the settings patch',
    (autoRefreshMinutes) => {
      expect(settingsPatchSchema.parse({ autoRefreshMinutes })).toEqual({ autoRefreshMinutes })
    }
  )

  it.each([-1, 61, 1.5])('rejects invalid autoRefreshMinutes %j', (autoRefreshMinutes) => {
    expect(settingsPatchSchema.safeParse({ autoRefreshMinutes }).success).toBe(false)
  })
})

describe('useSyncScheduler resume refresh', () => {
  it('waits 10 minutes before resuming with a 15-minute interval', async () => {
    const lastSyncAt = new Date(Date.now()).toISOString()
    const run = vi.fn(async () => true)
    await renderScheduler({
      enabled: true,
      intervalMinutes: 15,
      getLastSyncAt: () => lastSyncAt,
      canRun: () => true,
      run
    })

    await act(async () => {
      vi.advanceTimersByTime(5 * 60_000)
      fakeDocument.setVisibility('visible')
    })
    expect(run).not.toHaveBeenCalled()

    await act(async () => {
      fakeDocument.setVisibility('hidden')
      vi.advanceTimersByTime((AUTO_SYNC_RESUME_MIN_MINUTES - 5) * 60_000)
      fakeDocument.setVisibility('visible')
    })
    expect(run).toHaveBeenCalledExactlyOnceWith('resume')
  })
})
