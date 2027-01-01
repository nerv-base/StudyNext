import { afterEach, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { gzipSync } from 'node:zlib'
import { blake2b } from '@noble/hashes/blake2.js'

const integrity = createRequire(__filename)('../../scripts/release-integrity.cjs') as {
  createReleaseManifest: (releaseDir: string, version: string, now?: Date) => ReleaseManifest
  createPlatformFragment: (input: {
    releaseDir: string
    version: string
    platform: 'win32' | 'darwin' | 'linux'
    now?: Date
  }) => PlatformFragment
  mergeReleaseManifests: (fragments: unknown[], version: string, now?: Date) => ReleaseManifest
  formatSha256Sums: (manifest: unknown) => string
  validateManifest: (manifest: unknown, version: string) => string[]
  verifyPlatformRelease: (input: {
    releaseDir: string
    version: string
    platform: 'win32' | 'darwin' | 'linux'
    manifest: unknown
  }) => PlatformVerificationResult
  verifyReleaseArtifacts: (input: {
    releaseDir: string
    version: string
    manifest: unknown
    requireManifest?: boolean
  }) => {
    ok: boolean
    checks: Array<{ label: string; ok: boolean; detail: string }>
    actual: {
      mcpBundle: ActualFile | null
      reminderCompanion: ActualFile | null
    }
  }
}

const { buildReleaseNotes } = createRequire(__filename)(
  '../../scripts/generate-release-notes.cjs'
) as {
  buildReleaseNotes: (input: {
    tag: string
    version: string
    manifest: unknown
    macSigned?: boolean
  }) => string
}

const { load: loadYaml } = createRequire(__filename)('js-yaml') as {
  load: (source: string) => unknown
}

interface ActualFile {
  path: string
  size: number
  sha256: string
}

type ManifestFile = Omit<ActualFile, 'path'> & { file: string }

interface ReleaseManifest {
  schemaVersion: number
  version: string
  generatedAt: string
  installer: ManifestFile
  blockmap: ManifestFile
  extraResources?: { mcpBundle: ManifestFile; reminderCompanion: ManifestFile }
  artifacts?: Record<string, ManifestFile>
}

interface PlatformFragment {
  schemaVersion: number
  version: string
  platform: 'win32' | 'darwin' | 'linux'
  generatedAt: string
  installer?: ManifestFile
  blockmap?: ManifestFile
  extraResources?: { mcpBundle: ManifestFile; reminderCompanion: ManifestFile }
  artifacts?: Record<string, ManifestFile>
}

interface PlatformVerificationResult {
  ok: boolean
  checks: Array<{ label: string; ok: boolean; detail: string }>
  actual: {
    mcpBundle: ActualFile | null
    reminderCompanion?: ActualFile | null
    artifacts?: Record<string, ActualFile | null>
    appAsar?: ActualFile | null
    [key: string]: unknown
  }
}

interface WorkflowStep {
  name?: string
  id?: string
  uses?: string
  run?: string
  shell?: string
  if?: string
  env?: Record<string, string>
  with?: Record<string, unknown>
  'working-directory'?: string
}

interface WorkflowJob {
  name?: string
  'runs-on'?: string
  outputs?: Record<string, string>
  needs?: string | string[]
  strategy?: {
    'fail-fast'?: boolean
    matrix?: { os?: string[] }
  }
  steps?: WorkflowStep[]
}

interface Workflow {
  name?: string
  on?: Record<string, unknown>
  permissions?: Record<string, string>
  jobs?: Record<string, WorkflowJob>
}

const VERSION = '0.5.0'
const MCP_FILE = 'resources/mcp/studynext-mcp.cjs'
const REMINDER_FILE = 'resources/companion/studynext-reminder.exe'
const FIXED_TIME = new Date('2026-01-02T03:04:05.000Z')
const CORE_E2E_SPECS = [
  'tests/e2e/app.spec.ts',
  'tests/e2e/overdue-archive.spec.ts',
  'tests/e2e/checkpoint4b-fix.spec.ts',
  'tests/e2e/ux-improvements.spec.ts',
  'tests/e2e/unipus-portal.spec.ts',
  'tests/e2e/account-workspace.spec.ts',
  'tests/e2e/legacy-readonly.spec.ts',
  'tests/e2e/jwxt-readonly.spec.ts',
  'tests/e2e/external-connectors.spec.ts'
]
const roots: string[] = []

function makeBlockmap(...blocks: Buffer[]): Buffer {
  const checksums = blocks.map((block) =>
    Buffer.from(blake2b(block, { dkLen: 18 })).toString('base64')
  )
  return gzipSync(
    Buffer.from(
      JSON.stringify({
        version: '2',
        files: [{ name: 'file', offset: 0, checksums, sizes: blocks.map((block) => block.length) }]
      })
    )
  )
}

function makeReleaseDir(): string {
  const root = mkdtempSync(join(tmpdir(), 'studynext-release-'))
  roots.push(root)
  mkdirSync(join(root, 'win-unpacked', 'resources', 'mcp'), { recursive: true })
  mkdirSync(join(root, 'win-unpacked', 'resources', 'companion'), { recursive: true })
  const installer = Buffer.from('MZ' + 'installer')
  writeFileSync(join(root, `StudyNext-Setup-${VERSION}.exe`), installer)
  writeFileSync(join(root, `StudyNext-Setup-${VERSION}.exe.blockmap`), makeBlockmap(installer))
  writeFileSync(join(root, 'win-unpacked', 'StudyNext.exe'), Buffer.from('MZ' + 'unpacked'))
  writeFileSync(join(root, 'win-unpacked', 'resources', 'app.asar'), Buffer.from('asar'))
  writeFileSync(join(root, 'win-unpacked', MCP_FILE), 'module.exports = {}')
  writeFileSync(join(root, 'win-unpacked', REMINDER_FILE), 'MZreminder')
  return root
}

function makeMacReleaseDir(appDir: 'mac-arm64' | 'mac' = 'mac-arm64'): string {
  const root = mkdtempSync(join(tmpdir(), 'studynext-release-mac-'))
  roots.push(root)
  writeFileSync(join(root, `StudyNext-${VERSION}-arm64.dmg`), Buffer.from('arm64-dmg'))
  writeFileSync(join(root, `StudyNext-${VERSION}-x64.dmg`), Buffer.from('x64-dmg'))
  const resources = join(root, appDir, 'StudyNext.app', 'Contents', 'Resources')
  mkdirSync(join(resources, 'mcp'), { recursive: true })
  writeFileSync(join(resources, 'app.asar'), Buffer.from('mac-asar'))
  writeFileSync(join(resources, 'mcp', 'studynext-mcp.cjs'), 'module.exports = {}')
  writeFileSync(join(resources, 'trayTemplate.png'), Buffer.from('png'))
  return root
}

function makeLinuxReleaseDir(): string {
  const root = mkdtempSync(join(tmpdir(), 'studynext-release-linux-'))
  roots.push(root)
  writeFileSync(join(root, `StudyNext-${VERSION}-x86_64.AppImage`), Buffer.from('appimage'))
  writeFileSync(join(root, `StudyNext-${VERSION}-amd64.deb`), Buffer.from('deb'))
  const resources = join(root, 'linux-unpacked', 'resources')
  mkdirSync(join(resources, 'mcp'), { recursive: true })
  writeFileSync(join(resources, 'app.asar'), Buffer.from('linux-asar'))
  writeFileSync(join(resources, 'mcp', 'studynext-mcp.cjs'), 'module.exports = {}')
  return root
}

function sha256Upper(contents: Buffer | string): string {
  return createHash('sha256').update(contents).digest('hex').toUpperCase()
}

function makeFragments() {
  const winRoot = makeReleaseDir()
  const macRoot = makeMacReleaseDir()
  const linuxRoot = makeLinuxReleaseDir()
  return {
    winRoot,
    macRoot,
    linuxRoot,
    win32: integrity.createPlatformFragment({
      releaseDir: winRoot,
      version: VERSION,
      platform: 'win32',
      now: FIXED_TIME
    }),
    darwin: integrity.createPlatformFragment({
      releaseDir: macRoot,
      version: VERSION,
      platform: 'darwin',
      now: FIXED_TIME
    }),
    linux: integrity.createPlatformFragment({
      releaseDir: linuxRoot,
      version: VERSION,
      platform: 'linux',
      now: FIXED_TIME
    })
  }
}

function check(root: string, manifest: unknown) {
  return integrity.verifyReleaseArtifacts({ releaseDir: root, version: VERSION, manifest })
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

it('hardens packaged Electron fuses while retaining packaged smoke test and file support', () => {
  const config = readFileSync(join(__dirname, '../../electron-builder.yml'), 'utf8')
  const fuses = /^electronFuses:\r?\n((?:[ \t]+[^\r\n]*\r?\n)+)/m.exec(config)?.[1]
  expect(fuses).toMatch(/^[ \t]+runAsNode: false\r?$/m)
  expect(fuses).toMatch(/^[ \t]+enableCookieEncryption: true\r?$/m)
  expect(fuses).toMatch(/^[ \t]+enableNodeOptionsEnvironmentVariable: false\r?$/m)
  expect(fuses).toMatch(/^[ \t]+onlyLoadAppFromAsar: true\r?$/m)
  expect(fuses).not.toMatch(/^[ \t]+enableNodeCliInspectArguments: false\r?$/m)
  expect(fuses).not.toMatch(/^[ \t]+grantFileProtocolExtraPrivileges: false\r?$/m)
})

describe('release-integrity build manifest', () => {
  it('accepts a complete release with a matching build-time manifest', () => {
    const root = makeReleaseDir()
    const manifest = integrity.createReleaseManifest(root, VERSION)
    const result = check(root, manifest)
    expect(result.ok).toBe(true)
    for (const [key, file] of [
      ['mcpBundle', MCP_FILE],
      ['reminderCompanion', REMINDER_FILE]
    ] as const) {
      const path = join(root, 'win-unpacked', file)
      const contents = readFileSync(path)
      const size = contents.length
      const sha256 = createHash('sha256').update(contents).digest('hex').toUpperCase()
      expect(manifest.extraResources?.[key]).toEqual({ file, size, sha256 })
      expect(result.actual[key]).toEqual({ path, size, sha256 })
    }
  })

  const resourceCases = [
    { file: MCP_FILE, label: 'mcp bundle' },
    { file: REMINDER_FILE, label: 'reminder companion' }
  ]

  it.each(resourceCases)('rejects a missing $label', ({ file, label }) => {
    const root = makeReleaseDir()
    const manifest = integrity.createReleaseManifest(root, VERSION)
    const path = join(root, 'win-unpacked', file)
    rmSync(path)
    const result = check(root, manifest)
    expect(result.ok).toBe(false)
    expect(result.checks).toContainEqual({ label: `${label} exists`, ok: false, detail: path })
  })

  it.each(resourceCases)('rejects an empty $label', ({ file, label }) => {
    const root = makeReleaseDir()
    const manifest = integrity.createReleaseManifest(root, VERSION)
    const path = join(root, 'win-unpacked', file)
    writeFileSync(path, '')
    const result = check(root, manifest)
    expect(result.ok).toBe(false)
    expect(result.checks).toContainEqual({ label: `${label} exists`, ok: false, detail: path })
  })

  it('rejects a reminder companion without an MZ header even if its hash matches', () => {
    const root = makeReleaseDir()
    const path = join(root, 'win-unpacked', REMINDER_FILE)
    writeFileSync(path, 'not-MZ')
    const manifest = integrity.createReleaseManifest(root, VERSION)
    const result = check(root, manifest)
    expect(result.ok).toBe(false)
    expect(result.checks).toContainEqual({
      label: 'reminder companion has MZ header',
      ok: false,
      detail: path
    })
  })

  it.each(resourceCases)('detects tampering with the $label', ({ file, label }) => {
    const root = makeReleaseDir()
    const manifest = integrity.createReleaseManifest(root, VERSION)
    const path = join(root, 'win-unpacked', file)
    const contents = readFileSync(path)
    writeFileSync(path, Buffer.concat([contents.subarray(0, -1), Buffer.from('!')]))
    const result = check(root, manifest)
    expect(result.ok).toBe(false)
    expect(result.checks).toContainEqual(
      expect.objectContaining({ label: `${label} size matches build manifest`, ok: true })
    )
    expect(result.checks).toContainEqual(
      expect.objectContaining({ label: `${label} sha256 matches build manifest`, ok: false })
    )

    writeFileSync(path, contents.subarray(0, -1))
    expect(check(root, manifest).checks).toContainEqual(
      expect.objectContaining({ label: `${label} size matches build manifest`, ok: false })
    )
  })

  it('accepts a legacy manifest but still checks that both packaged resources are usable', () => {
    const root = makeReleaseDir()
    const manifest = integrity.createReleaseManifest(root, VERSION)
    delete manifest.extraResources
    expect(check(root, manifest).ok).toBe(true)

    const mcpPath = join(root, 'win-unpacked', MCP_FILE)
    const reminderPath = join(root, 'win-unpacked', REMINDER_FILE)
    rmSync(mcpPath)
    writeFileSync(reminderPath, 'not-MZ')
    const result = check(root, manifest)
    expect(result.ok).toBe(false)
    expect(result.checks).toContainEqual({ label: 'mcp bundle exists', ok: false, detail: mcpPath })
    expect(result.checks).toContainEqual({
      label: 'reminder companion has MZ header',
      ok: false,
      detail: reminderPath
    })
  })

  it.each([
    { field: 'file', value: 'studynext-mcp.cjs' },
    { field: 'size', value: 0 },
    { field: 'size', value: 1.5 },
    { field: 'sha256', value: 'a'.repeat(64) },
    { field: 'sha256', value: 'A'.repeat(63) }
  ])('rejects malformed extra resource metadata ($field = $value)', ({ field, value }) => {
    const root = makeReleaseDir()
    const manifest = integrity.createReleaseManifest(root, VERSION)
    const result = check(root, {
      ...manifest,
      extraResources: {
        ...manifest.extraResources,
        mcpBundle: { ...manifest.extraResources?.mcpBundle, [field]: value }
      }
    })
    expect(result.ok).toBe(false)
    expect(result.checks).toContainEqual(
      expect.objectContaining({
        label: 'release manifest is valid',
        ok: false,
        detail: expect.stringContaining(`manifest.extraResources.mcpBundle.${field}`)
      })
    )
  })

  it.each([null, {}])('rejects incomplete extraResources metadata (%j)', (extraResources) => {
    const root = makeReleaseDir()
    const manifest = integrity.createReleaseManifest(root, VERSION)
    const result = check(root, { ...manifest, extraResources })
    expect(result.ok).toBe(false)
    expect(result.checks).toContainEqual(
      expect.objectContaining({
        label: 'release manifest is valid',
        ok: false,
        detail: expect.stringContaining('manifest.extraResources')
      })
    )
  })

  it.each(['', 'M'])('rejects a short MZ header (%j)', (header) => {
    const root = makeReleaseDir()
    writeFileSync(join(root, `StudyNext-Setup-${VERSION}.exe`), header)
    expect(check(root, null).checks).toContainEqual(
      expect.objectContaining({ label: 'installer has MZ header', ok: false })
    )
  })

  it('hashes consecutive blocks across read-chunk boundaries', () => {
    const root = makeReleaseDir()
    const blocks = [Buffer.from('MZ'), Buffer.alloc(1024 * 1024 + 13, 0x41), Buffer.from('tail')]
    const installer = Buffer.concat(blocks)
    writeFileSync(join(root, `StudyNext-Setup-${VERSION}.exe`), installer)
    writeFileSync(join(root, `StudyNext-Setup-${VERSION}.exe.blockmap`), makeBlockmap(...blocks))
    const manifest = integrity.createReleaseManifest(root, VERSION)
    expect(manifest.installer.sha256).toBe(
      createHash('sha256').update(installer).digest('hex').toUpperCase()
    )
    expect(check(root, manifest).ok).toBe(true)
  })

  it('rejects a release without a manifest', () => {
    const root = makeReleaseDir()
    const result = check(root, null)
    expect(result.ok).toBe(false)
    expect(result.checks.some((item) => item.label === 'release manifest exists' && !item.ok)).toBe(
      true
    )
  })

  it('rejects a truncated installer even when the manifest was generated before truncation', () => {
    const root = makeReleaseDir()
    const manifest = integrity.createReleaseManifest(root, VERSION)
    writeFileSync(join(root, `StudyNext-Setup-${VERSION}.exe`), Buffer.from('MZ'))
    const result = check(root, manifest)
    expect(result.ok).toBe(false)
    expect(
      result.checks.some(
        (item) => item.label === 'installer size matches build manifest' && !item.ok
      )
    ).toBe(true)
  })

  it('rejects a manifest with the wrong installer size or sha256', () => {
    const root = makeReleaseDir()
    const manifest = integrity.createReleaseManifest(root, VERSION)
    manifest.installer.size += 1
    expect(check(root, manifest).ok).toBe(false)

    const manifest2 = integrity.createReleaseManifest(root, VERSION)
    manifest2.installer.sha256 = '0'.repeat(64)
    expect(check(root, manifest2).ok).toBe(false)
  })

  it('rejects a mismatched blockmap and malformed checksum fields', () => {
    const root = makeReleaseDir()
    const manifest = integrity.createReleaseManifest(root, VERSION)
    const malformed = integrity.createReleaseManifest(root, VERSION)
    writeFileSync(
      join(root, `StudyNext-Setup-${VERSION}.exe.blockmap`),
      Buffer.from('different-blockmap')
    )
    expect(check(root, manifest).ok).toBe(false)

    malformed.blockmap.sha256 = 'not-a-sha256'
    expect(check(root, malformed).ok).toBe(false)
  })

  it('rejects malformed or non-covering blockmaps before generating a manifest', () => {
    const root = makeReleaseDir()
    const installerPath = join(root, `StudyNext-Setup-${VERSION}.exe`)
    const blockmapPath = join(root, `StudyNext-Setup-${VERSION}.exe.blockmap`)

    writeFileSync(blockmapPath, Buffer.from('not-gzip'))
    expect(() => integrity.createReleaseManifest(root, VERSION)).toThrow(/blockmap 校验失败/)

    const installer = Buffer.from('MZ' + 'another-installer')
    writeFileSync(installerPath, installer)
    writeFileSync(blockmapPath, makeBlockmap(Buffer.from('MZ' + 'wrong-installer')))
    expect(() => integrity.createReleaseManifest(root, VERSION)).toThrow(/blockmap 校验失败/)

    writeFileSync(blockmapPath, makeBlockmap(installer))
    writeFileSync(installerPath, Buffer.from('MZ'))
    expect(() => integrity.createReleaseManifest(root, VERSION)).toThrow(/blockmap 校验失败/)
  })
})

describe('release-integrity platform artifacts', () => {
  it('writes win32-x64 artifact metadata while accepting legacy manifests without artifacts', () => {
    const root = makeReleaseDir()
    const manifest = integrity.createReleaseManifest(root, VERSION, FIXED_TIME)
    const installer = readFileSync(join(root, `StudyNext-Setup-${VERSION}.exe`))

    expect(manifest.generatedAt).toBe(FIXED_TIME.toISOString())
    expect(manifest.artifacts?.['win32-x64']).toEqual({
      file: `StudyNext-Setup-${VERSION}.exe`,
      size: installer.length,
      sha256: sha256Upper(installer)
    })

    const legacy = { ...manifest }
    delete legacy.artifacts
    expect(integrity.validateManifest(legacy, VERSION)).toEqual([])
    expect(
      integrity.verifyReleaseArtifacts({ releaseDir: root, version: VERSION, manifest: legacy }).ok
    ).toBe(true)
  })

  it.each([
    { field: 'file', value: `StudyNext-Setup-${VERSION}.msi` },
    { field: 'size', value: 0 },
    { field: 'size', value: 1.5 },
    { field: 'sha256', value: 'a'.repeat(64) },
    { field: 'sha256', value: 'A'.repeat(63) }
  ])('rejects malformed artifact metadata ($field = $value)', ({ field, value }) => {
    const root = makeReleaseDir()
    const manifest = integrity.createReleaseManifest(root, VERSION)
    const current = manifest.artifacts?.['win32-x64']
    if (!current) throw new Error('Missing win32-x64 artifact fixture')
    const errors = integrity.validateManifest(
      {
        ...manifest,
        artifacts: {
          'win32-x64': { ...current, [field]: value }
        }
      },
      VERSION
    )
    expect(
      errors.some((message) => message.includes(`manifest.artifacts.win32-x64.${field}`))
    ).toBe(true)
  })

  it('rejects unsupported artifact keys', () => {
    const root = makeReleaseDir()
    const manifest = integrity.createReleaseManifest(root, VERSION)
    const errors = integrity.validateManifest(
      {
        ...manifest,
        artifacts: {
          ...manifest.artifacts,
          'web-x64': manifest.installer
        }
      },
      VERSION
    )
    expect(errors.some((message) => message.includes('manifest.artifacts.web-x64'))).toBe(true)
  })
})

describe('createPlatformFragment', () => {
  it('builds a win32 fragment compatible with createReleaseManifest', () => {
    const root = makeReleaseDir()
    const fragment = integrity.createPlatformFragment({
      releaseDir: root,
      version: VERSION,
      platform: 'win32',
      now: FIXED_TIME
    })
    const manifest = integrity.createReleaseManifest(root, VERSION, FIXED_TIME)

    expect(fragment).toEqual({ ...manifest, platform: 'win32' })
    expect(fragment.artifacts?.['win32-x64']).toEqual(manifest.artifacts?.['win32-x64'])
  })

  it.each(['mac-arm64', 'mac'] as const)(
    'builds a darwin fragment from the %s unpacked app',
    (appDir) => {
      const root = makeMacReleaseDir(appDir)
      const fragment = integrity.createPlatformFragment({
        releaseDir: root,
        version: VERSION,
        platform: 'darwin',
        now: FIXED_TIME
      })

      expect(fragment).toEqual({
        schemaVersion: 1,
        version: VERSION,
        platform: 'darwin',
        generatedAt: FIXED_TIME.toISOString(),
        artifacts: {
          'darwin-arm64': {
            file: `StudyNext-${VERSION}-arm64.dmg`,
            size: Buffer.byteLength('arm64-dmg'),
            sha256: sha256Upper('arm64-dmg')
          },
          'darwin-x64': {
            file: `StudyNext-${VERSION}-x64.dmg`,
            size: Buffer.byteLength('x64-dmg'),
            sha256: sha256Upper('x64-dmg')
          }
        }
      })
    }
  )

  it('builds a linux fragment with both package formats', () => {
    const root = makeLinuxReleaseDir()
    const fragment = integrity.createPlatformFragment({
      releaseDir: root,
      version: VERSION,
      platform: 'linux',
      now: FIXED_TIME
    })

    expect(fragment).toEqual({
      schemaVersion: 1,
      version: VERSION,
      platform: 'linux',
      generatedAt: FIXED_TIME.toISOString(),
      artifacts: {
        'linux-x64-appimage': {
          file: `StudyNext-${VERSION}-x86_64.AppImage`,
          size: Buffer.byteLength('appimage'),
          sha256: sha256Upper('appimage')
        },
        'linux-x64-deb': {
          file: `StudyNext-${VERSION}-amd64.deb`,
          size: Buffer.byteLength('deb'),
          sha256: sha256Upper('deb')
        }
      }
    })
  })

  it('rejects empty installers and missing unpacked resources', () => {
    const emptyMacRoot = makeMacReleaseDir()
    writeFileSync(join(emptyMacRoot, `StudyNext-${VERSION}-arm64.dmg`), '')
    expect(() =>
      integrity.createPlatformFragment({
        releaseDir: emptyMacRoot,
        version: VERSION,
        platform: 'darwin'
      })
    ).toThrow()

    const missingTrayRoot = makeMacReleaseDir('mac')
    rmSync(
      join(missingTrayRoot, 'mac', 'StudyNext.app', 'Contents', 'Resources', 'trayTemplate.png')
    )
    expect(() =>
      integrity.createPlatformFragment({
        releaseDir: missingTrayRoot,
        version: VERSION,
        platform: 'darwin'
      })
    ).toThrow()

    const missingMcpRoot = makeLinuxReleaseDir()
    rmSync(join(missingMcpRoot, 'linux-unpacked', 'resources', 'mcp', 'studynext-mcp.cjs'))
    expect(() =>
      integrity.createPlatformFragment({
        releaseDir: missingMcpRoot,
        version: VERSION,
        platform: 'linux'
      })
    ).toThrow()

    const missingDebRoot = makeLinuxReleaseDir()
    rmSync(join(missingDebRoot, `StudyNext-${VERSION}-amd64.deb`))
    expect(() =>
      integrity.createPlatformFragment({
        releaseDir: missingDebRoot,
        version: VERSION,
        platform: 'linux'
      })
    ).toThrow()
  })
})

describe('mergeReleaseManifests and formatSha256Sums', () => {
  it('requires win32 and preserves top-level fields with sorted complete artifacts', () => {
    const { winRoot, win32, darwin, linux } = makeFragments()
    const merged = integrity.mergeReleaseManifests([linux, win32, darwin], VERSION, FIXED_TIME)
    const artifacts = merged.artifacts ?? {}

    expect(merged.schemaVersion).toBe(1)
    expect(merged.version).toBe(VERSION)
    expect(merged.generatedAt).toBe(FIXED_TIME.toISOString())
    expect(merged.installer).toEqual(win32.installer)
    expect(merged.blockmap).toEqual(win32.blockmap)
    expect(merged.extraResources).toEqual(win32.extraResources)
    expect(Object.keys(artifacts)).toEqual([
      'darwin-arm64',
      'darwin-x64',
      'linux-x64-appimage',
      'linux-x64-deb',
      'win32-x64'
    ])
    expect(artifacts['darwin-arm64']?.file).toBe(`StudyNext-${VERSION}-arm64.dmg`)
    expect(artifacts['darwin-x64']?.file).toBe(`StudyNext-${VERSION}-x64.dmg`)
    expect(artifacts['linux-x64-appimage']?.file).toBe(`StudyNext-${VERSION}-x86_64.AppImage`)
    expect(artifacts['linux-x64-deb']?.file).toBe(`StudyNext-${VERSION}-amd64.deb`)
    expect(artifacts['win32-x64']?.file).toBe(`StudyNext-Setup-${VERSION}.exe`)
    expect(integrity.validateManifest(merged, VERSION)).toEqual([])
    expect(
      integrity.verifyReleaseArtifacts({ releaseDir: winRoot, version: VERSION, manifest: merged })
        .ok
    ).toBe(true)
  })

  it('rejects fragments without win32 or with a mismatched version', () => {
    const { win32, darwin, linux } = makeFragments()

    expect(() => integrity.mergeReleaseManifests([darwin, linux], VERSION, FIXED_TIME)).toThrow(
      /win32/
    )
    expect(() =>
      integrity.mergeReleaseManifests(
        [win32, darwin, { ...linux, version: '9.9.9' }],
        VERSION,
        FIXED_TIME
      )
    ).toThrow()
  })

  it('formats SHA256SUMS in stable key order with two spaces and a trailing newline', () => {
    const { win32, darwin, linux } = makeFragments()
    const merged = integrity.mergeReleaseManifests([win32, darwin, linux], VERSION, FIXED_TIME)
    const artifacts = merged.artifacts ?? {}
    const reversed = {
      ...merged,
      artifacts: Object.fromEntries(Object.entries(artifacts).reverse())
    }
    const sums = integrity.formatSha256Sums(merged)

    expect(sums).toBe(integrity.formatSha256Sums(reversed))
    expect(sums.endsWith('\n')).toBe(true)
    expect(sums.trimEnd().split('\n')).toEqual(
      Object.keys(artifacts).map((key) => {
        const item = artifacts[key]
        return `${item?.sha256}  ${item?.file}`
      })
    )
  })

  it('falls back to installer metadata for legacy Windows manifests', () => {
    const root = makeReleaseDir()
    const manifest = integrity.createReleaseManifest(root, VERSION, FIXED_TIME)
    const legacy = { ...manifest }
    delete legacy.artifacts

    expect(integrity.formatSha256Sums(legacy)).toBe(
      `${manifest.installer.sha256}  ${manifest.installer.file}\n`
    )
  })
})

describe('verifyPlatformRelease', () => {
  it('delegates win32 verification to verifyReleaseArtifacts', () => {
    const { winRoot, win32 } = makeFragments()
    const result = integrity.verifyPlatformRelease({
      releaseDir: winRoot,
      version: VERSION,
      platform: 'win32',
      manifest: win32
    })

    expect(result.ok).toBe(true)
    expect(result.checks).toContainEqual(
      expect.objectContaining({ label: 'installer exists', ok: true })
    )
  })

  it('accepts complete darwin and linux releases and rejects tampered hashes', () => {
    const { macRoot, linuxRoot, darwin, linux } = makeFragments()
    expect(
      integrity.verifyPlatformRelease({
        releaseDir: macRoot,
        version: VERSION,
        platform: 'darwin',
        manifest: darwin
      }).ok
    ).toBe(true)
    expect(
      integrity.verifyPlatformRelease({
        releaseDir: linuxRoot,
        version: VERSION,
        platform: 'linux',
        manifest: linux
      }).ok
    ).toBe(true)

    const badDarwin = structuredClone(darwin)
    const darwinArm = badDarwin.artifacts?.['darwin-arm64']
    if (darwinArm) darwinArm.sha256 = '0'.repeat(64)
    const darwinResult = integrity.verifyPlatformRelease({
      releaseDir: macRoot,
      version: VERSION,
      platform: 'darwin',
      manifest: badDarwin
    })
    expect(darwinResult.ok).toBe(false)
    expect(darwinResult.checks).toContainEqual(
      expect.objectContaining({
        label: `StudyNext-${VERSION}-arm64.dmg sha256 matches build manifest`,
        ok: false
      })
    )

    const badLinux = structuredClone(linux)
    const linuxDeb = badLinux.artifacts?.['linux-x64-deb']
    if (linuxDeb) linuxDeb.sha256 = '0'.repeat(64)
    const linuxResult = integrity.verifyPlatformRelease({
      releaseDir: linuxRoot,
      version: VERSION,
      platform: 'linux',
      manifest: badLinux
    })
    expect(linuxResult.ok).toBe(false)
    expect(linuxResult.checks).toContainEqual(
      expect.objectContaining({
        label: `StudyNext-${VERSION}-amd64.deb sha256 matches build manifest`,
        ok: false
      })
    )
  })

  it('rejects missing installers, tampered content, and missing unpacked resources', () => {
    const { macRoot, linuxRoot, darwin, linux } = makeFragments()
    const armDmgPath = join(macRoot, `StudyNext-${VERSION}-arm64.dmg`)
    writeFileSync(armDmgPath, Buffer.from('arm64-dmX'))
    const tamperedContent = integrity.verifyPlatformRelease({
      releaseDir: macRoot,
      version: VERSION,
      platform: 'darwin',
      manifest: darwin
    })
    expect(tamperedContent.ok).toBe(false)
    expect(tamperedContent.checks).toContainEqual(
      expect.objectContaining({
        label: `StudyNext-${VERSION}-arm64.dmg sha256 matches build manifest`,
        ok: false
      })
    )

    rmSync(join(macRoot, `StudyNext-${VERSION}-x64.dmg`))
    const missingMacInstaller = integrity.verifyPlatformRelease({
      releaseDir: macRoot,
      version: VERSION,
      platform: 'darwin',
      manifest: darwin
    })
    expect(missingMacInstaller.ok).toBe(false)
    expect(missingMacInstaller.checks).toContainEqual(
      expect.objectContaining({
        label: `StudyNext-${VERSION}-x64.dmg exists`,
        ok: false
      })
    )

    const missingMacResourceRoot = makeMacReleaseDir()
    const missingMacResource = integrity.createPlatformFragment({
      releaseDir: missingMacResourceRoot,
      version: VERSION,
      platform: 'darwin'
    })
    rmSync(
      join(
        missingMacResourceRoot,
        'mac-arm64',
        'StudyNext.app',
        'Contents',
        'Resources',
        'app.asar'
      )
    )
    expect(
      integrity.verifyPlatformRelease({
        releaseDir: missingMacResourceRoot,
        version: VERSION,
        platform: 'darwin',
        manifest: missingMacResource
      }).ok
    ).toBe(false)

    rmSync(join(linuxRoot, `StudyNext-${VERSION}-amd64.deb`))
    const missingLinuxInstaller = integrity.verifyPlatformRelease({
      releaseDir: linuxRoot,
      version: VERSION,
      platform: 'linux',
      manifest: linux
    })
    expect(missingLinuxInstaller.ok).toBe(false)
    expect(missingLinuxInstaller.checks).toContainEqual(
      expect.objectContaining({
        label: `StudyNext-${VERSION}-amd64.deb exists`,
        ok: false
      })
    )

    const missingLinuxResourceRoot = makeLinuxReleaseDir()
    const missingLinuxResource = integrity.createPlatformFragment({
      releaseDir: missingLinuxResourceRoot,
      version: VERSION,
      platform: 'linux'
    })
    rmSync(
      join(missingLinuxResourceRoot, 'linux-unpacked', 'resources', 'mcp', 'studynext-mcp.cjs')
    )
    expect(
      integrity.verifyPlatformRelease({
        releaseDir: missingLinuxResourceRoot,
        version: VERSION,
        platform: 'linux',
        manifest: missingLinuxResource
      }).ok
    ).toBe(false)
  })
})

describe('buildReleaseNotes', () => {
  const tag = `v${VERSION}`

  it('renders unsigned three-platform downloads, first-run tips, hashes, and migration notes', () => {
    const { win32, darwin, linux } = makeFragments()
    const merged = integrity.mergeReleaseManifests([win32, darwin, linux], VERSION, FIXED_TIME)
    const artifacts = merged.artifacts ?? {}
    const notes = buildReleaseNotes({ tag, version: VERSION, manifest: merged })

    expect(notes).toContain('## 下载与安装')
    for (const label of [
      'Windows 10/11 x64',
      'macOS Apple Silicon M 系列',
      '`arm64`',
      'macOS Intel',
      '`x64`',
      'Linux 通用',
      '`AppImage`',
      'Linux Debian/Ubuntu',
      '`.deb`'
    ]) {
      expect(notes).toContain(label)
    }
    for (const item of Object.values(artifacts)) {
      expect(notes).toContain(
        `https://github.com/nerv-base/StudyNext/releases/download/${tag}/${item.file}`
      )
      expect(notes).toContain(`${item.sha256}  ${item.file}`)
    }
    expect(notes).toContain('SmartScreen')
    expect(notes).toContain('系统设置 → 隐私与安全性 → 仍要打开')
    expect(notes).toContain('xattr -cr /Applications/StudyNext.app')
    expect(notes).toContain('v0.8.2 及更早')
    expect(notes).toContain('旧仓库')
    expect(notes).toContain('覆盖升级')
    expect(notes).not.toContain('已通过苹果签名公证')
  })

  it('notes Apple signing and notarization when --mac-signed is enabled', () => {
    const { win32, darwin, linux } = makeFragments()
    const merged = integrity.mergeReleaseManifests([win32, darwin, linux], VERSION, FIXED_TIME)
    const notes = buildReleaseNotes({
      tag,
      version: VERSION,
      manifest: merged,
      macSigned: true
    })

    expect(notes).toContain('已通过苹果签名公证')
    expect(notes).not.toContain('xattr -cr /Applications/StudyNext.app')
    expect(notes).toContain(
      `https://github.com/nerv-base/StudyNext/releases/download/${tag}/StudyNext-${VERSION}-arm64.dmg`
    )
  })

  it('remains compatible with Windows-only legacy manifests', () => {
    const { winRoot } = makeFragments()
    const manifest = integrity.createReleaseManifest(winRoot, VERSION, FIXED_TIME)
    const legacy = { ...manifest }
    delete legacy.artifacts
    const notes = buildReleaseNotes({ tag, version: VERSION, manifest: legacy })

    expect(notes).toContain(
      `**[下载 Windows 10 / 11 x64 安装包](https://github.com/nerv-base/StudyNext/releases/download/${tag}/StudyNext-Setup-${VERSION}.exe)**`
    )
    expect(notes).toContain(`${manifest.installer.sha256}  ${manifest.installer.file}`)
    expect(notes).toContain('SmartScreen')
    expect(notes).toContain('v0.8.2 及更早')
    expect(notes).not.toContain(`StudyNext-${VERSION}-arm64.dmg`)
    expect(notes).not.toContain('xattr -cr /Applications/StudyNext.app')
  })

  it('throws when neither artifacts nor installer sha256 are available', () => {
    expect(() =>
      buildReleaseNotes({
        tag,
        version: VERSION,
        manifest: { schemaVersion: 1, version: VERSION }
      })
    ).toThrow('Missing installer.sha256')
  })
})

function loadWorkflow(relativePath: string): { source: string; workflow: Workflow } {
  const source = readFileSync(join(__dirname, relativePath), 'utf8')
  return { source, workflow: loadYaml(source) as Workflow }
}

function getJob(workflow: Workflow, id: string): WorkflowJob {
  const job = workflow.jobs?.[id]
  if (!job) throw new Error(`Missing workflow job: ${id}`)
  return job
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function runCommands(job: WorkflowJob): string[] {
  return (job.steps ?? []).flatMap((step) =>
    (step.run ?? '')
      .split(/\r?\n/)
      .map((line) => normalizeWhitespace(line))
      .filter(Boolean)
  )
}

function findStep(job: WorkflowJob, predicate: (step: WorkflowStep) => boolean): WorkflowStep {
  const step = (job.steps ?? []).find(predicate)
  if (!step) throw new Error('Expected workflow step was not found')
  return step
}

function uploadPaths(job: WorkflowJob): string[] {
  return (job.steps ?? [])
    .filter((step) => step.uses === 'actions/upload-artifact@v4')
    .flatMap((step) =>
      String(step.with?.path ?? '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
    )
}

function expectE2eStep(step: WorkflowStep, expectXvfb: boolean) {
  expect(step.env?.STUDYNEXT_TEST_BACKGROUND).toBe('1')
  const specs = [...(step.run ?? '').matchAll(/tests\/e2e\/[A-Za-z0-9_-]+\.spec\.ts/g)].map(
    (match) => match[0]
  )
  expect(specs).toHaveLength(CORE_E2E_SPECS.length)
  expect([...specs].sort()).toEqual([...CORE_E2E_SPECS].sort())
  if (expectXvfb) {
    expect(step.run).toContain('xvfb-run --auto-servernum --server-args="-screen 0 1440x900x24"')
  } else {
    expect(step.run).not.toContain('xvfb-run')
  }
}

describe('GitHub Actions workflows', () => {
  it.each(['../../.github/workflows/ci.yml', '../../.github/workflows/release.yml'])(
    'parses %s as valid YAML',
    (relativePath) => {
      const source = readFileSync(join(__dirname, relativePath), 'utf8')
      expect(() => loadYaml(source)).not.toThrow()
    }
  )

  it('ci.yml runs Node 22 and Go across a three-platform fail-fast matrix with shared and OS-specific gates', () => {
    const { workflow } = loadWorkflow('../../.github/workflows/ci.yml')
    expect(workflow.name).toBe('CI')
    expect(Object.hasOwn(workflow.on ?? {}, 'push')).toBe(true)
    expect(Object.hasOwn(workflow.on ?? {}, 'pull_request')).toBe(true)

    const verify = getJob(workflow, 'verify')
    expect(verify['runs-on']).toBe('${{ matrix.os }}')
    expect(verify.strategy?.['fail-fast']).toBe(false)
    expect(verify.strategy?.matrix?.os).toEqual(['windows-latest', 'macos-latest', 'ubuntu-latest'])

    const nodeStep = findStep(verify, (step) => step.uses === 'actions/setup-node@v4')
    expect(String(nodeStep.with?.['node-version'])).toBe('22')
    const goStep = findStep(verify, (step) => step.uses === 'actions/setup-go@v5')
    expect(goStep.with?.['go-version-file']).toBe('companion/reminder-go/go.mod')

    const clearEnvStep = findStep(verify, (step) =>
      (step.run ?? '').includes('ELECTRON_RUN_AS_NODE')
    )
    expect(clearEnvStep.shell).toBe('bash')
    expect(clearEnvStep.run).toContain('GITHUB_ENV')

    const commands = runCommands(verify)
    for (const command of [
      'npm ci',
      'npm run check:arch',
      'npm run typecheck',
      'npm test -- --maxWorkers=2',
      'npm run build',
      'node out/mcp/studynext-mcp.cjs --list-tools'
    ]) {
      expect(commands).toContain(command)
    }
    const goTest = findStep(verify, (step) => (step.run ?? '').includes('go test -v ./...'))
    expect(goTest['working-directory']).toBe('companion/reminder-go')

    for (const command of ['npm run build:companion', 'npm run format:check', 'npm run lint']) {
      const step = findStep(
        verify,
        (candidate) => normalizeWhitespace(candidate.run ?? '') === command
      )
      expect(step.if).toContain('windows-latest')
    }

    const e2eSteps = (verify.steps ?? []).filter((step) =>
      (step.run ?? '').includes('npx playwright test')
    )
    expect(e2eSteps).toHaveLength(3)
    const windowsE2e = e2eSteps.find((step) => step.if?.includes('windows-latest'))
    const macE2e = e2eSteps.find((step) => step.if?.includes('macos-latest'))
    const linuxE2e = e2eSteps.find((step) => step.if?.includes('ubuntu-latest'))
    expect(windowsE2e).toBeDefined()
    expect(macE2e).toBeDefined()
    expect(linuxE2e).toBeDefined()
    if (windowsE2e) expectE2eStep(windowsE2e, false)
    if (macE2e) expectE2eStep(macE2e, false)
    if (linuxE2e) expectE2eStep(linuxE2e, true)

    const macBuild = findStep(
      verify,
      (step) => normalizeWhitespace(step.run ?? '') === 'npm run build:mac:dir'
    )
    expect(macBuild.if).toContain('macos-latest')
    expect(macBuild.env?.CSC_IDENTITY_AUTO_DISCOVERY).toBe('false')

    const macPackaged = findStep(
      verify,
      (step) => normalizeWhitespace(step.run ?? '') === 'node scripts/verify-packaged.cjs'
    )
    expect(macPackaged.if).toContain('macos-latest')
    expect(macPackaged.env?.STUDYNEXT_TEST_BACKGROUND).toBe('1')

    const linuxBuild = findStep(
      verify,
      (step) => normalizeWhitespace(step.run ?? '') === 'npm run build:linux:dir'
    )
    expect(linuxBuild.if).toContain('ubuntu-latest')

    const linuxPackaged = findStep(
      verify,
      (step) =>
        (step.run ?? '').includes('xvfb-run') &&
        (step.run ?? '').includes('node scripts/verify-packaged.cjs')
    )
    expect(linuxPackaged.if).toContain('ubuntu-latest')
    expect(linuxPackaged.env?.STUDYNEXT_TEST_BACKGROUND).toBe('1')

    const uploads = (verify.steps ?? []).filter(
      (step) => step.uses === 'actions/upload-artifact@v4'
    )
    const macUpload = uploads.find((step) =>
      String(step.with?.path).includes('test-results/packaged-darwin.png')
    )
    expect(macUpload?.if).toContain('always()')
    expect(macUpload?.if).toContain('macos-latest')
    const linuxUpload = uploads.find((step) =>
      String(step.with?.path).includes('test-results/packaged-linux.png')
    )
    expect(linuxUpload?.if).toContain('always()')
    expect(linuxUpload?.if).toContain('ubuntu-latest')
  })

  it('release.yml builds Windows, macOS, and Linux in parallel and publishes one merged release', () => {
    const { workflow } = loadWorkflow('../../.github/workflows/release.yml')
    expect(workflow.name).toBe('Release')
    expect(workflow.permissions?.contents).toBe('write')
    expect(workflow.on?.push).toEqual({ tags: ['v*'] })
    expect(Object.hasOwn(workflow.on ?? {}, 'workflow_dispatch')).toBe(true)

    const win = getJob(workflow, 'build-win')
    const mac = getJob(workflow, 'build-mac')
    const linux = getJob(workflow, 'build-linux')
    const publish = getJob(workflow, 'publish-release')
    expect(win['runs-on']).toBe('windows-latest')
    expect(mac['runs-on']).toBe('macos-latest')
    expect(linux['runs-on']).toBe('ubuntu-latest')
    expect(publish['runs-on']).toBe('ubuntu-latest')
    expect(publish.needs).toEqual(['build-win', 'build-mac', 'build-linux'])

    for (const job of [win, mac, linux]) {
      const tagStep = findStep(job, (step) =>
        (step.run ?? '').includes('node scripts/verify-release-tag.cjs')
      )
      expect(tagStep.env?.RELEASE_TAG).toBe('${{ github.ref_name }}')
    }

    const winCommands = runCommands(win)
    for (const command of [
      'go test -v ./...',
      'npm run build:companion',
      'npm run format:check',
      'npm run lint',
      'npm run check:arch',
      'npm run typecheck',
      'npm test -- --maxWorkers=2',
      'npm run build',
      'node out/mcp/studynext-mcp.cjs --list-tools',
      'npm run build:win',
      'npm run verify:release',
      'node scripts/generate-release-manifest.cjs --platform win32 --out release/manifest-win32.json'
    ]) {
      expect(winCommands).toContain(command)
    }
    const winE2e = findStep(win, (step) => (step.run ?? '').includes('npx playwright test'))
    expectE2eStep(winE2e, false)
    expect(uploadPaths(win)).toEqual(
      expect.arrayContaining([
        'release/*.exe',
        'release/*.exe.blockmap',
        'release/manifest-win32.json'
      ])
    )

    const macCommands = runCommands(mac)
    for (const command of [
      'npm test -- --maxWorkers=2',
      'npm run build',
      'npm run build:mac',
      'STUDYNEXT_TEST_BACKGROUND=1 node scripts/verify-packaged.cjs',
      'node scripts/generate-release-manifest.cjs --platform darwin --out release/manifest-darwin.json',
      'node scripts/verify-release.cjs --platform darwin --manifest release/manifest-darwin.json'
    ]) {
      expect(macCommands).toContain(command)
    }
    const macE2e = findStep(mac, (step) => (step.run ?? '').includes('npx playwright test'))
    expectE2eStep(macE2e, false)
    const macPackaging = findStep(mac, (step) => (step.run ?? '').includes('npm run build:mac'))
    expect(macPackaging.id).toBe('package-mac')
    expect(mac.outputs?.mac_signed).toBe('${{ steps.package-mac.outputs.mac_signed }}')
    expect(macPackaging.shell).toBe('bash')
    for (const [envName, secretName] of [
      ['MACOS_CERTIFICATE', 'MACOS_CERTIFICATE'],
      ['MACOS_CERTIFICATE_PASSWORD', 'MACOS_CERTIFICATE_PASSWORD'],
      ['ORG_APPLE_API_KEY', 'APPLE_API_KEY'],
      ['ORG_APPLE_API_KEY_ID', 'APPLE_API_KEY_ID'],
      ['ORG_APPLE_API_ISSUER', 'APPLE_API_ISSUER'],
      ['ORG_APPLE_TEAM_ID', 'APPLE_TEAM_ID']
    ] as const) {
      expect(macPackaging.env?.[envName]).toBe(`\${{ secrets.${secretName} }}`)
    }
    for (const snippet of [
      'trap \'rm -f "$CERT_FILE" "$API_KEY_FILE"\' EXIT',
      'export CSC_LINK="$CERT_FILE"',
      'export CSC_KEY_PASSWORD="$MACOS_CERTIFICATE_PASSWORD"',
      'export CSC_IDENTITY_AUTO_DISCOVERY=false',
      'codesign --verify --deep --strict',
      'xcrun notarytool submit',
      'xcrun stapler staple',
      'xcrun stapler validate'
    ]) {
      expect(macPackaging.run).toContain(snippet)
    }
    expect(uploadPaths(mac)).toEqual(
      expect.arrayContaining(['release/*.dmg', 'release/manifest-darwin.json'])
    )

    const linuxCommands = runCommands(linux)
    for (const command of [
      'npm test -- --maxWorkers=2',
      'npm run build',
      'npm run build:linux',
      'node scripts/generate-release-manifest.cjs --platform linux --out release/manifest-linux.json',
      'node scripts/verify-release.cjs --platform linux --manifest release/manifest-linux.json'
    ]) {
      expect(linuxCommands).toContain(command)
    }
    const linuxE2e = findStep(linux, (step) => (step.run ?? '').includes('npx playwright test'))
    expectE2eStep(linuxE2e, true)
    const linuxPackaged = findStep(linux, (step) =>
      (step.run ?? '').includes('node scripts/verify-packaged.cjs')
    )
    expect(linuxPackaged.run).toContain(
      'xvfb-run --auto-servernum --server-args="-screen 0 1440x900x24"'
    )
    expect(uploadPaths(linux)).toEqual(
      expect.arrayContaining(['release/*.AppImage', 'release/*.deb', 'release/manifest-linux.json'])
    )

    const downloadStep = findStep(publish, (step) => step.uses === 'actions/download-artifact@v4')
    expect(downloadStep.with?.path).toBe('dist-release')
    expect(downloadStep.with?.['merge-multiple']).toBe(true)

    const mergeStep = findStep(publish, (step) => (step.run ?? '').includes('--merge dist-release'))
    expect(normalizeWhitespace(mergeStep.run ?? '')).toContain(
      'node scripts/generate-release-manifest.cjs --merge dist-release --out dist-release/release-manifest.json --checksums dist-release/SHA256SUMS.txt'
    )

    const notesStep = findStep(publish, (step) =>
      (step.run ?? '').includes('scripts/generate-release-notes.cjs')
    )
    expect(notesStep.shell).toBe('bash')
    expect(notesStep.env?.RELEASE_TAG).toBe('${{ github.ref_name }}')
    expect(notesStep.env?.MAC_SIGNED).toBe('${{ needs.build-mac.outputs.mac_signed }}')
    expect(notesStep.run).toContain('if [ "${MAC_SIGNED:-}" = "true" ]')
    expect(notesStep.run).toContain('extra_args+=(--mac-signed)')
    expect(normalizeWhitespace(notesStep.run ?? '')).toContain(
      'node scripts/generate-release-notes.cjs "$RELEASE_TAG" "$RUNNER_TEMP/release-notes.md" dist-release --manifest dist-release/release-manifest.json "${extra_args[@]}"'
    )

    const metadataUpload = findStep(publish, (step) => step.uses === 'actions/upload-artifact@v4')
    expect(uploadPaths(publish)).toEqual(
      expect.arrayContaining([
        'dist-release/release-manifest.json',
        'dist-release/SHA256SUMS.txt',
        'dist-release/release-notes.md'
      ])
    )
    expect(metadataUpload).toBeDefined()

    const publishStep = findStep(publish, (step) => (step.run ?? '').includes('gh release create'))
    expect(publishStep.if).toBe("startsWith(github.ref, 'refs/tags/v')")
    expect(publishStep.env?.GH_TOKEN).toBe('${{ secrets.GITHUB_TOKEN }}')
    expect(publishStep.env?.RELEASE_TAG).toBe('${{ github.ref_name }}')
    const publishRun = normalizeWhitespace(publishStep.run ?? '')
    for (const part of [
      'if gh release view "$RELEASE_TAG" >/dev/null 2>&1; then',
      'gh release upload "$RELEASE_TAG"',
      '--clobber',
      'gh release edit "$RELEASE_TAG"',
      'gh release create "$RELEASE_TAG"',
      'dist-release/*.exe',
      'dist-release/*.blockmap',
      'dist-release/*.dmg',
      'dist-release/*.AppImage',
      'dist-release/*.deb',
      'dist-release/release-manifest.json',
      'dist-release/SHA256SUMS.txt',
      '--title "StudyNext $RELEASE_TAG"',
      '--notes-file "$RUNNER_TEMP/release-notes.md"',
      '--latest'
    ]) {
      expect(publishRun).toContain(part)
    }
  })
})
