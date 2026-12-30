import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

interface ResolvePackagedExecutableOptions {
  root: string
  platform: NodeJS.Platform
  arch: string
  releaseDir: string
  explicitPath?: string | undefined
  exists: (path: string) => boolean
}

type ResolvePackagedExecutable = (options: ResolvePackagedExecutableOptions) => string

const { resolvePackagedExecutable } = createRequire(__filename)(
  '../../scripts/verify-packaged.cjs'
) as {
  resolvePackagedExecutable: ResolvePackagedExecutable
}

const root = resolve(__dirname, 'verify-packaged-fixture')
const releaseDir = join(root, 'release')

function darwinExecutable(dir: string): string {
  return join(releaseDir, dir, 'StudyNext.app', 'Contents', 'MacOS', 'StudyNext')
}

function linuxExecutable(dir: string, name: 'studynext' | 'StudyNext' = 'studynext'): string {
  return join(releaseDir, dir, name)
}

function resolveFor(
  platform: NodeJS.Platform,
  arch: string,
  exists: (path: string) => boolean,
  explicitPath?: string
): string {
  return resolvePackagedExecutable({
    root,
    platform,
    arch,
    releaseDir,
    explicitPath,
    exists
  })
}

describe('resolvePackagedExecutable', () => {
  it('resolves an explicit relative path against root without probing candidates', () => {
    let probed = false
    const result = resolvePackagedExecutable({
      root,
      platform: 'win32',
      arch: 'x64',
      releaseDir,
      explicitPath: 'custom/StudyNext.exe',
      exists: () => {
        probed = true
        return false
      }
    })

    expect(result).toBe(resolve(root, 'custom/StudyNext.exe'))
    expect(probed).toBe(false)
  })

  it('keeps an absolute explicit path', () => {
    const explicit = join(root, 'portable', 'StudyNext')

    expect(
      resolvePackagedExecutable({
        root,
        platform: 'darwin',
        arch: 'arm64',
        releaseDir,
        explicitPath: explicit,
        exists: () => false
      })
    ).toBe(explicit)
  })

  it('resolves the Windows unpacked executable', () => {
    expect(
      resolvePackagedExecutable({
        root,
        platform: 'win32',
        arch: 'x64',
        releaseDir,
        exists: () => false
      })
    ).toBe(join(releaseDir, 'win-unpacked', 'StudyNext.exe'))
  })

  it('checks macOS arm64 candidates in priority order and returns the first candidate as fallback', () => {
    const expected = [
      darwinExecutable('mac-arm64'),
      darwinExecutable('mac'),
      darwinExecutable('mac-universal')
    ]
    const checked: string[] = []
    const result = resolveFor('darwin', 'arm64', (candidate) => {
      checked.push(candidate)
      return false
    })

    expect(checked).toEqual(expected)
    expect(result).toBe(darwinExecutable('mac-arm64'))
  })

  it.each(['mac-arm64', 'mac', 'mac-universal'])(
    'returns the first existing macOS arm64 candidate (%s)',
    (availableDir) => {
      const available = darwinExecutable(availableDir)
      expect(resolveFor('darwin', 'arm64', (candidate) => candidate === available)).toBe(available)
    }
  )

  it('checks macOS x64 and other-arch candidates in priority order and returns the first as fallback', () => {
    const expected = [
      darwinExecutable('mac'),
      darwinExecutable('mac-x64'),
      darwinExecutable('mac-arm64'),
      darwinExecutable('mac-universal')
    ]
    for (const arch of ['x64', 'ia32']) {
      const checked: string[] = []
      const result = resolveFor('darwin', arch, (candidate) => {
        checked.push(candidate)
        return false
      })

      expect(checked).toEqual(expected)
      expect(result).toBe(darwinExecutable('mac'))
    }
  })

  it.each(['mac', 'mac-x64', 'mac-arm64', 'mac-universal'])(
    'returns the first existing macOS x64 candidate (%s)',
    (availableDir) => {
      const available = darwinExecutable(availableDir)
      expect(resolveFor('darwin', 'x64', (candidate) => candidate === available)).toBe(available)
    }
  )

  it('checks Linux x64 candidates in priority order and returns the first as fallback', () => {
    const expected = [
      linuxExecutable('linux-unpacked', 'studynext'),
      linuxExecutable('linux-unpacked', 'StudyNext'),
      linuxExecutable('linux-arm64-unpacked', 'studynext'),
      linuxExecutable('linux-arm64-unpacked', 'StudyNext')
    ]
    const checked: string[] = []
    const result = resolveFor('linux', 'x64', (candidate) => {
      checked.push(candidate)
      return false
    })

    expect(checked).toEqual(expected)
    expect(result).toBe(linuxExecutable('linux-unpacked', 'studynext'))
  })

  it.each([
    linuxExecutable('linux-unpacked', 'studynext'),
    linuxExecutable('linux-unpacked', 'StudyNext'),
    linuxExecutable('linux-arm64-unpacked', 'studynext'),
    linuxExecutable('linux-arm64-unpacked', 'StudyNext')
  ])('returns the first existing Linux x64 candidate (%s)', (available) => {
    expect(resolveFor('linux', 'x64', (candidate) => candidate === available)).toBe(available)
  })

  it('checks Linux arm64 candidates in priority order and returns the first as fallback', () => {
    const expected = [
      linuxExecutable('linux-arm64-unpacked', 'studynext'),
      linuxExecutable('linux-arm64-unpacked', 'StudyNext'),
      linuxExecutable('linux-unpacked', 'studynext'),
      linuxExecutable('linux-unpacked', 'StudyNext')
    ]
    const checked: string[] = []
    const result = resolveFor('linux', 'arm64', (candidate) => {
      checked.push(candidate)
      return false
    })

    expect(checked).toEqual(expected)
    expect(result).toBe(linuxExecutable('linux-arm64-unpacked', 'studynext'))
  })

  it.each([
    linuxExecutable('linux-arm64-unpacked', 'studynext'),
    linuxExecutable('linux-arm64-unpacked', 'StudyNext'),
    linuxExecutable('linux-unpacked', 'studynext'),
    linuxExecutable('linux-unpacked', 'StudyNext')
  ])('returns the first existing Linux arm64 candidate (%s)', (available) => {
    expect(resolveFor('linux', 'arm64', (candidate) => candidate === available)).toBe(available)
  })
})
