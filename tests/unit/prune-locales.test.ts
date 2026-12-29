import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

interface PruneResult {
  kept: string[]
  removed: string[]
}

const pruneLocales = createRequire(__filename)('../../scripts/prune-locales.cjs') as ((context: {
  appOutDir: string
}) => Promise<PruneResult>) & {
  pruneLocalesDir: (localesDir: string, keep?: string[]) => PruneResult
}

describe('pruneLocalesDir', () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'studynext-locales-'))
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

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
