import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

interface PruneResult {
  kept: string[]
  removed: string[]
}

interface AfterPackContext {
  appOutDir: string
  electronPlatformName?: string
  packager?: {
    appInfo?: {
      productFilename?: string
    }
  }
}

const pruneLocales = createRequire(__filename)('../../scripts/prune-locales.cjs') as ((
  context: AfterPackContext
) => Promise<PruneResult>) & {
  pruneLocalesDir: (localesDir: string, keep?: string[]) => PruneResult
  pruneDarwinLprojDirs: (appBundlePath: string) => PruneResult
}

let dir: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'studynext-locales-'))
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

function makeLocaleDirs(base: string, names: string[]): void {
  mkdirSync(base, { recursive: true })
  for (const name of names) mkdirSync(join(base, name), { recursive: true })
}

function symlinkType(): 'junction' | 'dir' {
  return process.platform === 'win32' ? 'junction' : 'dir'
}

function macBundlePaths(productFilename = 'StudyNext'): {
  appOutDir: string
  appBundlePath: string
  frameworkResources: string
  appResources: string
} {
  const appOutDir = join(dir, 'mac-arm64')
  const appBundlePath = join(appOutDir, `${productFilename}.app`)
  return {
    appOutDir,
    appBundlePath,
    frameworkResources: join(
      appBundlePath,
      'Contents',
      'Frameworks',
      'Electron Framework.framework',
      'Versions',
      'A',
      'Resources'
    ),
    appResources: join(appBundlePath, 'Contents', 'Resources')
  }
}

describe('pruneLocalesDir', () => {
  function writeLocales(names: string[]): void {
    for (const name of names) writeFileSync(join(dir, name), name)
  }

  it('keeps only zh-CN.pak and en-US.pak and removes other locale packs', () => {
    writeLocales(['zh-CN.pak', 'en-US.pak', 'fr.pak', 'ja.pak', 'de.pak'])

    expect(pruneLocales.pruneLocalesDir(dir)).toEqual({
      kept: ['en-US.pak', 'zh-CN.pak'],
      removed: ['de.pak', 'fr.pak', 'ja.pak']
    })
    expect(readdirSync(dir).sort()).toEqual(['en-US.pak', 'zh-CN.pak'])
  })

  it('matches locale names case-insensitively and ignores non-.pak entries', () => {
    writeLocales(['ZH-cn.PAK', 'en-us.pak', 'fr.pak', 'README.txt'])
    mkdirSync(join(dir, 'nested'))
    writeFileSync(join(dir, 'nested', 'ja.pak'), 'ja')

    expect(pruneLocales.pruneLocalesDir(dir)).toEqual({
      kept: ['ZH-cn.PAK', 'en-us.pak'],
      removed: ['fr.pak']
    })
    expect(readdirSync(dir).sort()).toEqual(['README.txt', 'ZH-cn.PAK', 'en-us.pak', 'nested'])
    expect(readdirSync(join(dir, 'nested'))).toEqual(['ja.pak'])
  })

  it('returns an empty result when the locales directory is missing', () => {
    expect(pruneLocales.pruneLocalesDir(join(dir, 'missing'))).toEqual({ kept: [], removed: [] })
  })

  it.each(['zh-CN.pak', 'en-US.pak'])(
    'throws when %s is missing from a non-empty .pak dir',
    (missing) => {
      const names = ['zh-CN.pak', 'en-US.pak', 'fr.pak'].filter((name) => name !== missing)
      writeLocales(names)

      expect(() => pruneLocales.pruneLocalesDir(dir)).toThrow(missing)
      expect(readdirSync(dir).sort()).toEqual([...names].sort())
    }
  )

  it('prunes the locales directory under appOutDir via the afterPack hook', async () => {
    const appOutDir = join(dir, 'win-unpacked')
    const localesDir = join(appOutDir, 'locales')
    mkdirSync(localesDir, { recursive: true })
    for (const name of ['zh-CN.pak', 'en-US.pak', 'fr.pak']) {
      writeFileSync(join(localesDir, name), name)
    }

    await expect(pruneLocales({ appOutDir })).resolves.toEqual({
      kept: ['en-US.pak', 'zh-CN.pak'],
      removed: ['fr.pak']
    })
    expect(readdirSync(localesDir).sort()).toEqual(['en-US.pak', 'zh-CN.pak'])
  })
})

describe('pruneDarwinLprojDirs', () => {
  it('prunes non-whitelisted .lproj dirs in both macOS resource directories and keeps en/zh/Base variants', () => {
    const bundle = macBundlePaths()
    makeLocaleDirs(bundle.frameworkResources, [
      'en.lproj',
      'zh_CN.lproj',
      'Base.lproj',
      'fr.lproj',
      'de.lproj'
    ])
    writeFileSync(join(bundle.frameworkResources, 'fr.lproj', 'marker.txt'), 'marker')
    makeLocaleDirs(bundle.appResources, [
      'en_US.lproj',
      'zh-Hans.lproj',
      'ja.lproj',
      'not-a-locale'
    ])
    writeFileSync(join(bundle.appResources, 'app.asar'), 'asar')

    expect(pruneLocales.pruneDarwinLprojDirs(bundle.appBundlePath)).toEqual({
      kept: ['Base.lproj', 'en.lproj', 'en_US.lproj', 'zh-Hans.lproj', 'zh_CN.lproj'],
      removed: ['de.lproj', 'fr.lproj', 'ja.lproj']
    })
    expect(readdirSync(bundle.frameworkResources).sort()).toEqual([
      'Base.lproj',
      'en.lproj',
      'zh_CN.lproj'
    ])
    expect(readdirSync(bundle.appResources).sort()).toEqual([
      'app.asar',
      'en_US.lproj',
      'not-a-locale',
      'zh-Hans.lproj'
    ])
  })

  it('matches whitelist entries and the .lproj suffix case-insensitively', () => {
    const bundle = macBundlePaths()
    makeLocaleDirs(bundle.frameworkResources, ['EN.LPROJ', 'ZH_CN.LPROJ', 'BASE.LPROJ', 'FR.LPROJ'])
    makeLocaleDirs(bundle.appResources, ['zh-hans.LPROJ', 'en_us.LPROJ', 'DE.lproj'])

    expect(pruneLocales.pruneDarwinLprojDirs(bundle.appBundlePath)).toEqual({
      kept: ['BASE.LPROJ', 'EN.LPROJ', 'ZH_CN.LPROJ', 'en_us.LPROJ', 'zh-hans.LPROJ'],
      removed: ['DE.lproj', 'FR.LPROJ']
    })
    expect(readdirSync(bundle.frameworkResources).sort()).toEqual([
      'BASE.LPROJ',
      'EN.LPROJ',
      'ZH_CN.LPROJ'
    ])
    expect(readdirSync(bundle.appResources).sort()).toEqual(['en_us.LPROJ', 'zh-hans.LPROJ'])
  })

  it('throws and refuses to prune when Electron Framework Resources has no English locale', () => {
    const bundle = macBundlePaths()
    makeLocaleDirs(bundle.frameworkResources, ['zh_CN.lproj', 'fr.lproj'])

    expect(() => pruneLocales.pruneDarwinLprojDirs(bundle.appBundlePath)).toThrow(/en\.lproj/)
    expect(readdirSync(bundle.frameworkResources).sort()).toEqual(['fr.lproj', 'zh_CN.lproj'])
  })

  it('throws and refuses to prune when Electron Framework Resources has no Simplified Chinese locale', () => {
    const bundle = macBundlePaths()
    makeLocaleDirs(bundle.frameworkResources, ['en.lproj', 'fr.lproj'])

    expect(() => pruneLocales.pruneDarwinLprojDirs(bundle.appBundlePath)).toThrow(/zh_CN\.lproj/)
    expect(readdirSync(bundle.frameworkResources).sort()).toEqual(['en.lproj', 'fr.lproj'])
  })

  it('throws when Electron Framework Resources contains only .lproj dirs without en/zh', () => {
    const bundle = macBundlePaths()
    makeLocaleDirs(bundle.frameworkResources, ['Base.lproj', 'fr.lproj'])

    expect(() => pruneLocales.pruneDarwinLprojDirs(bundle.appBundlePath)).toThrow(/en\.lproj/)
    expect(readdirSync(bundle.frameworkResources).sort()).toEqual(['Base.lproj', 'fr.lproj'])
  })

  it('throws when app Resources originally contained English but no Simplified Chinese .lproj', () => {
    const bundle = macBundlePaths()
    makeLocaleDirs(bundle.appResources, ['en.lproj', 'fr.lproj'])

    expect(() => pruneLocales.pruneDarwinLprojDirs(bundle.appBundlePath)).toThrow(/zh_CN\.lproj/)
    expect(readdirSync(bundle.appResources).sort()).toEqual(['en.lproj', 'fr.lproj'])
  })

  it('validates all target directories before deleting any .lproj directory', () => {
    const bundle = macBundlePaths()
    makeLocaleDirs(bundle.frameworkResources, ['en.lproj', 'zh_CN.lproj', 'fr.lproj'])
    makeLocaleDirs(bundle.appResources, ['en.lproj', 'de.lproj'])

    expect(() => pruneLocales.pruneDarwinLprojDirs(bundle.appBundlePath)).toThrow(/zh_CN\.lproj/)
    expect(readdirSync(bundle.frameworkResources).sort()).toEqual([
      'en.lproj',
      'fr.lproj',
      'zh_CN.lproj'
    ])
    expect(readdirSync(bundle.appResources).sort()).toEqual(['de.lproj', 'en.lproj'])
  })

  it('prunes app Resources that never contained en/zh .lproj directories', () => {
    const bundle = macBundlePaths()
    makeLocaleDirs(bundle.appResources, ['Base.lproj', 'fr.lproj'])

    expect(pruneLocales.pruneDarwinLprojDirs(bundle.appBundlePath)).toEqual({
      kept: ['Base.lproj'],
      removed: ['fr.lproj']
    })
  })

  it('skips a target resources directory that is a symlink', () => {
    const bundle = macBundlePaths()
    const externalResources = join(dir, 'external-resources')
    makeLocaleDirs(externalResources, ['en.lproj', 'zh_CN.lproj', 'fr.lproj'])
    mkdirSync(join(bundle.appBundlePath, 'Contents'), { recursive: true })
    symlinkSync(externalResources, bundle.appResources, symlinkType())

    expect(pruneLocales.pruneDarwinLprojDirs(bundle.appBundlePath)).toEqual({
      kept: [],
      removed: []
    })
    expect(readdirSync(externalResources).sort()).toEqual(['en.lproj', 'fr.lproj', 'zh_CN.lproj'])
    expect(lstatSync(bundle.appResources, { throwIfNoEntry: false })?.isSymbolicLink()).toBe(true)
  })

  it('skips symlinked .lproj entries without deleting their targets', () => {
    const bundle = macBundlePaths()
    makeLocaleDirs(bundle.frameworkResources, ['en.lproj', 'zh_CN.lproj'])
    const externalLocale = join(dir, 'external-fr.lproj')
    makeLocaleDirs(externalLocale, [])
    writeFileSync(join(externalLocale, 'keep.txt'), 'keep')
    symlinkSync(externalLocale, join(bundle.frameworkResources, 'fr.lproj'), symlinkType())

    expect(pruneLocales.pruneDarwinLprojDirs(bundle.appBundlePath)).toEqual({
      kept: ['en.lproj', 'zh_CN.lproj'],
      removed: []
    })
    expect(
      lstatSync(join(bundle.frameworkResources, 'fr.lproj'), {
        throwIfNoEntry: false
      })?.isSymbolicLink()
    ).toBe(true)
    expect(readdirSync(externalLocale)).toEqual(['keep.txt'])
  })

  it('does not count a symlinked required locale toward the safety check', () => {
    const bundle = macBundlePaths()
    makeLocaleDirs(bundle.frameworkResources, ['zh_CN.lproj'])
    const externalEnglish = join(dir, 'external-en.lproj')
    makeLocaleDirs(externalEnglish, [])
    symlinkSync(externalEnglish, join(bundle.frameworkResources, 'en.lproj'), symlinkType())

    expect(() => pruneLocales.pruneDarwinLprojDirs(bundle.appBundlePath)).toThrow(/en\.lproj/)
    expect(readdirSync(bundle.frameworkResources).sort()).toEqual(['en.lproj', 'zh_CN.lproj'])
    expect(
      lstatSync(join(bundle.frameworkResources, 'en.lproj'), {
        throwIfNoEntry: false
      })?.isSymbolicLink()
    ).toBe(true)
  })

  it('returns an empty result for missing bundles or directories without .lproj entries', () => {
    expect(pruneLocales.pruneDarwinLprojDirs(join(dir, 'Missing.app'))).toEqual({
      kept: [],
      removed: []
    })

    const bundle = macBundlePaths()
    mkdirSync(bundle.frameworkResources, { recursive: true })
    writeFileSync(join(bundle.frameworkResources, 'Info.plist'), 'plist')
    mkdirSync(bundle.appResources, { recursive: true })
    writeFileSync(join(bundle.appResources, 'app.asar'), 'asar')

    expect(pruneLocales.pruneDarwinLprojDirs(bundle.appBundlePath)).toEqual({
      kept: [],
      removed: []
    })
    expect(readdirSync(bundle.frameworkResources)).toEqual(['Info.plist'])
    expect(readdirSync(bundle.appResources)).toEqual(['app.asar'])
  })
})

describe('afterPack', () => {
  it.each(['win32', 'linux'])(
    'prunes .pak locales for %s contexts',
    async (electronPlatformName) => {
      const appOutDir = join(dir, electronPlatformName)
      const localesDir = join(appOutDir, 'locales')
      mkdirSync(localesDir, { recursive: true })
      for (const name of ['zh-CN.pak', 'en-US.pak', 'fr.pak']) {
        writeFileSync(join(localesDir, name), name)
      }

      await expect(pruneLocales({ appOutDir, electronPlatformName })).resolves.toEqual({
        kept: ['en-US.pak', 'zh-CN.pak'],
        removed: ['fr.pak']
      })
      expect(readdirSync(localesDir).sort()).toEqual(['en-US.pak', 'zh-CN.pak'])
    }
  )

  it('prunes macOS .lproj directories for darwin contexts', async () => {
    const bundle = macBundlePaths()
    makeLocaleDirs(bundle.frameworkResources, ['en.lproj', 'zh_CN.lproj', 'fr.lproj'])
    makeLocaleDirs(bundle.appResources, ['en_US.lproj', 'zh-Hans.lproj', 'de.lproj'])

    await expect(
      pruneLocales({
        appOutDir: bundle.appOutDir,
        electronPlatformName: 'darwin',
        packager: { appInfo: { productFilename: 'StudyNext' } }
      })
    ).resolves.toEqual({
      kept: ['en.lproj', 'en_US.lproj', 'zh-Hans.lproj', 'zh_CN.lproj'],
      removed: ['de.lproj', 'fr.lproj']
    })
    expect(readdirSync(bundle.frameworkResources).sort()).toEqual(['en.lproj', 'zh_CN.lproj'])
    expect(readdirSync(bundle.appResources).sort()).toEqual(['en_US.lproj', 'zh-Hans.lproj'])
  })

  it('uses productFilename for darwin bundles and falls back to StudyNext.app', async () => {
    const custom = macBundlePaths('CustomStudy')
    makeLocaleDirs(custom.frameworkResources, ['en.lproj', 'zh_CN.lproj', 'ja.lproj'])

    await expect(
      pruneLocales({
        appOutDir: custom.appOutDir,
        electronPlatformName: 'darwin',
        packager: { appInfo: { productFilename: 'CustomStudy' } }
      })
    ).resolves.toEqual({
      kept: ['en.lproj', 'zh_CN.lproj'],
      removed: ['ja.lproj']
    })

    const fallback = macBundlePaths('StudyNext')
    makeLocaleDirs(fallback.frameworkResources, ['en.lproj', 'zh_CN.lproj', 'ko.lproj'])

    await expect(
      pruneLocales({
        appOutDir: fallback.appOutDir,
        electronPlatformName: 'darwin',
        packager: {}
      })
    ).resolves.toEqual({
      kept: ['en.lproj', 'zh_CN.lproj'],
      removed: ['ko.lproj']
    })
  })
})
