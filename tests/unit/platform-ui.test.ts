import { describe, expect, it } from 'vitest'
import {
  formatPlatformDisplay,
  formatShortcutLabel,
  isLinuxPlatform,
  isMacPlatform,
  modKeyLabel
} from '../../src/renderer/src/lib/platform'

describe('platform predicates', () => {
  it('detects macOS only for darwin', () => {
    expect(isMacPlatform('darwin')).toBe(true)
    expect(isMacPlatform('win32')).toBe(false)
    expect(isMacPlatform('linux')).toBe(false)
    expect(isMacPlatform(undefined)).toBe(false)
  })

  it('detects Linux only for linux', () => {
    expect(isLinuxPlatform('linux')).toBe(true)
    expect(isLinuxPlatform('darwin')).toBe(false)
    expect(isLinuxPlatform('win32')).toBe(false)
    expect(isLinuxPlatform(undefined)).toBe(false)
  })
})

describe('modKeyLabel', () => {
  it('returns ⌘ on macOS and Ctrl elsewhere', () => {
    expect(modKeyLabel('darwin')).toBe('⌘')
    expect(modKeyLabel('win32')).toBe('Ctrl')
    expect(modKeyLabel('linux')).toBe('Ctrl')
    expect(modKeyLabel(undefined)).toBe('Ctrl')
  })
})

describe('formatShortcutLabel', () => {
  it('replaces Ctrl with ⌘ only on macOS', () => {
    expect(formatShortcutLabel('Ctrl K', 'darwin')).toBe('⌘ K')
    expect(formatShortcutLabel('Ctrl + / Ctrl - / Ctrl 0', 'darwin')).toBe('⌘ + / ⌘ - / ⌘ 0')
  })

  it('keeps the original combo on Windows and Linux', () => {
    expect(formatShortcutLabel('Ctrl K', 'win32')).toBe('Ctrl K')
    expect(formatShortcutLabel('Ctrl K', 'linux')).toBe('Ctrl K')
    expect(formatShortcutLabel('Ctrl K')).toBe('Ctrl K')
  })

  it('leaves combos without Ctrl untouched', () => {
    expect(formatShortcutLabel('Enter', 'darwin')).toBe('Enter')
    expect(formatShortcutLabel('?', 'darwin')).toBe('?')
  })
})

describe('formatPlatformDisplay', () => {
  it('keeps win32 verbatim to preserve the Windows baseline', () => {
    expect(formatPlatformDisplay('win32')).toBe('win32')
    expect(formatPlatformDisplay('win32', 'x64')).toBe('win32')
  })

  it('renders a readable macOS label', () => {
    expect(formatPlatformDisplay('darwin', 'arm64')).toBe('macOS (arm64)')
    expect(formatPlatformDisplay('darwin')).toBe('macOS')
  })

  it('renders a readable Linux label', () => {
    expect(formatPlatformDisplay('linux', 'x64')).toBe('Linux (x64)')
    expect(formatPlatformDisplay('linux')).toBe('Linux')
  })

  it('returns unknown platforms verbatim', () => {
    expect(formatPlatformDisplay('freebsd', 'x64')).toBe('freebsd')
  })
})
