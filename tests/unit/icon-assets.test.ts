import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { crc32, inflateSync } from 'node:zlib'
import type { Configuration } from 'app-builder-lib'
import { getConfig } from 'app-builder-lib/out/util/config/load'
import { describe, expect, it } from 'vitest'

const root = resolve(__dirname, '../..')
const windowsIcon = 'build/icon.ico'
const resourcesWindowsIcon = 'resources/icon.ico'
const canonicalIcon = 'resources/icon.png'
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex')

function readAsset(path: string): Buffer {
  return readFileSync(join(root, path))
}

function readPngDimensions(png: Buffer): [number, number] {
  expect(png.subarray(0, 8)).toEqual(pngSignature)
  expect(png.readUInt32BE(8)).toBe(13)
  expect(png.toString('ascii', 12, 16)).toBe('IHDR')
  return [png.readUInt32BE(16), png.readUInt32BE(20)]
}

function paethPredictor(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft
  const da = Math.abs(estimate - left)
  const db = Math.abs(estimate - up)
  const dc = Math.abs(estimate - upLeft)
  if (da <= db && da <= dc) return left
  if (db <= dc) return up
  return upLeft
}

function decodeRgbaPng(png: Buffer, width: number, height: number): Buffer {
  const imageData: Buffer[] = []
  let lastChunk = ''
  let offset = pngSignature.length
  while (offset < png.length && lastChunk !== 'IEND') {
    const length = png.readUInt32BE(offset)
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    const type = png.toString('ascii', offset + 4, dataStart)
    if (type === 'IDAT') imageData.push(png.subarray(dataStart, dataEnd))
    lastChunk = type
    offset = dataEnd + 4
  }
  const raw = inflateSync(Buffer.concat(imageData))
  const bpp = 4
  const stride = width * bpp
  const pixels = Buffer.alloc(stride * height)
  for (let row = 0; row < height; row++) {
    const filter = raw.readUInt8(row * (stride + 1))
    const source = raw.subarray(row * (stride + 1) + 1, (row + 1) * (stride + 1))
    const target = pixels.subarray(row * stride, (row + 1) * stride)
    const previous = row > 0 ? pixels.subarray((row - 1) * stride, row * stride) : null
    for (let x = 0; x < stride; x++) {
      const left = x >= bpp ? target.readUInt8(x - bpp) : 0
      const up = previous ? previous.readUInt8(x) : 0
      const upLeft = previous && x >= bpp ? previous.readUInt8(x - bpp) : 0
      let predictor = 0
      if (filter === 1) predictor = left
      else if (filter === 2) predictor = up
      else if (filter === 3) predictor = (left + up) >> 1
      else if (filter === 4) predictor = paethPredictor(left, up, upLeft)
      target.writeUInt8((source.readUInt8(x) + predictor) & 0xff, x)
    }
  }
  return pixels
}

function verifyRgbaPng(png: Buffer, width: number, height: number): void {
  // Expect 8-bit RGBA with standard compression, filtering, and no interlacing.
  expect(png.subarray(24, 29)).toEqual(Buffer.from([8, 6, 0, 0, 0]))

  const imageData: Buffer[] = []
  let lastChunk = ''
  let offset = pngSignature.length
  while (offset < png.length && lastChunk !== 'IEND') {
    const length = png.readUInt32BE(offset)
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    expect(dataEnd + 4).toBeLessThanOrEqual(png.length)
    expect(crc32(png.subarray(offset + 4, dataEnd))).toBe(png.readUInt32BE(dataEnd))
    lastChunk = png.toString('ascii', offset + 4, dataStart)
    if (lastChunk === 'IDAT') imageData.push(png.subarray(dataStart, dataEnd))
    if (lastChunk === 'IEND') expect(length).toBe(0)
    offset = dataEnd + 4
  }
  expect(lastChunk).toBe('IEND')
  expect(offset).toBe(png.length)
  const rowLength = 1 + 4 * width
  const pixels = inflateSync(Buffer.concat(imageData))
  expect(pixels.length).toBe(rowLength * height)
  for (let row = 0; row < height; row++) {
    expect(pixels.readUInt8(row * rowLength)).toBeLessThanOrEqual(4)
  }
}

interface IcoFrame {
  width: number
  length: number
  offset: number
  planes: number
  bitCount: number
}

function verifyDibFrame(ico: Buffer, frame: IcoFrame): void {
  const payload = ico.subarray(frame.offset, frame.offset + frame.length)
  expect(payload.readUInt32LE(0)).toBe(40)
  expect(payload.readInt32LE(4)).toBe(frame.width)
  expect(payload.readInt32LE(8)).toBe(frame.width * 2)
  expect(payload.readUInt16LE(12)).toBe(1)
  expect(payload.readUInt16LE(14)).toBe(32)
  expect(payload.readUInt32LE(16)).toBe(0)
  const xorBytes = frame.width * frame.width * 4
  const maskStride = Math.ceil(frame.width / 32) * 4
  const maskBytes = maskStride * frame.width
  expect(payload.readUInt32LE(20)).toBe(xorBytes + maskBytes)
  expect(frame.length).toBe(40 + xorBytes + maskBytes)

  // Bottom-up row order: the transparent top-left corner lives in the final AND-mask row.
  const maskOffset = 40 + xorBytes
  expect(payload.readUInt8(maskOffset + (frame.width - 1) * maskStride) & 0x80).toBe(0x80)
  const center = frame.width >> 1
  const pixelOffset = 40 + (frame.width - 1 - center) * frame.width * 4 + center * 4
  expect(payload.readUInt8(pixelOffset + 3)).toBe(255)
  const centerMaskOffset = maskOffset + (frame.width - 1 - center) * maskStride + (center >> 3)
  expect(payload.readUInt8(centerMaskOffset) & (0x80 >> (center & 7))).toBe(0)
}

describe('StudyNext icon assets', () => {
  it('ships the canonical icon, its build copies, and the 32px tray icon', () => {
    for (const path of [
      canonicalIcon,
      'resources/tray.png',
      'build/icon.png',
      windowsIcon,
      resourcesWindowsIcon
    ]) {
      expect(existsSync(join(root, path)), path).toBe(true)
    }
    expect(existsSync(join(root, 'build/studynext-shortcut.ico'))).toBe(false)
    expect(readAsset('build/icon.png').equals(readAsset(canonicalIcon))).toBe(true)
    expect(readAsset(windowsIcon).equals(readAsset(resourcesWindowsIcon))).toBe(true)
    expect(readPngDimensions(readAsset('resources/tray.png'))).toEqual([32, 32])
  })

  it('encodes 16-128 px as 32-bit DIB frames and 256 px as a full PNG frame', () => {
    const ico = readAsset(windowsIcon)
    expect(ico.subarray(0, 4)).toEqual(Buffer.from([0, 0, 1, 0]))
    const frameCount = ico.readUInt16LE(4)
    const directoryEnd = 6 + frameCount * 16
    expect(directoryEnd).toBeLessThan(ico.length)
    const frames = Array.from({ length: frameCount }, (_, index) => {
      const entry = 6 + index * 16
      const width = ico.readUInt8(entry) || 256
      const height = ico.readUInt8(entry + 1) || 256
      const planes = ico.readUInt16LE(entry + 4)
      const bitCount = ico.readUInt16LE(entry + 6)
      const length = ico.readUInt32LE(entry + 8)
      const offset = ico.readUInt32LE(entry + 12)
      expect(height).toBe(width)
      expect(planes).toBe(1)
      expect(bitCount).toBe(32)
      expect(length).toBeGreaterThan(0)
      expect(offset).toBeGreaterThanOrEqual(directoryEnd)
      expect(offset + length).toBeLessThanOrEqual(ico.length)
      return { width, length, offset, planes, bitCount }
    })
    expect(frames.map(({ width }) => width).sort((a, b) => a - b)).toEqual([
      16, 24, 32, 48, 64, 128, 256
    ])
    for (const frame of frames) {
      if (frame.width < 256) verifyDibFrame(ico, frame)
    }

    const fullSize = frames.find(({ width }) => width === 256)
    if (!fullSize) throw new Error('Missing full-size ICO frame')
    const png = ico.subarray(fullSize.offset, fullSize.offset + fullSize.length)
    const [width, height] = readPngDimensions(png)
    expect([width, height]).toEqual([256, 256])
    expect([width, height]).toEqual(readPngDimensions(readAsset(canonicalIcon)))
    expect(png.equals(readAsset(canonicalIcon))).toBe(true)
    verifyRgbaPng(png, width, height)
  })

  it.skipIf(process.platform !== 'win32')(
    'loads build/icon.ico with .NET System.Drawing.Icon',
    () => {
      const quote = (value: string) => `'${value.replaceAll("'", "''")}'`
      const script = [
        "$ErrorActionPreference = 'Stop'",
        'Add-Type -AssemblyName System.Drawing',
        `$icon = [System.Drawing.Icon]::new(${quote(join(root, windowsIcon))})`,
        'try { Write-Output ("{0}x{1}" -f $icon.Width, $icon.Height) } finally { $icon.Dispose() }'
      ].join('\n')
      const encoded = Buffer.from(script, 'utf16le').toString('base64')
      const result = spawnSync(
        'powershell.exe',
        ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
        { encoding: 'utf8', timeout: 30000 }
      )
      expect(result.status, result.stderr || result.stdout).toBe(0)
      expect(result.stdout.trim()).toMatch(/^\d+x\d+$/)
    }
  )

  it('uses the same ICO for the executable, installer, uninstaller, and installer header', async () => {
    const config = await getConfig<Configuration>(
      {
        projectDir: root,
        configFilename: 'electron-builder',
        packageKey: 'build',
        packageMetadata: null
      },
      'electron-builder.yml'
    )
    expect(config?.result.win?.icon).toBe(windowsIcon)
    expect(config?.result.nsis).toMatchObject({
      installerIcon: windowsIcon,
      uninstallerIcon: windowsIcon,
      installerHeaderIcon: windowsIcon
    })
    expect(readAsset('electron-builder.yml').toString('utf8')).toMatch(
      /from: resources\/icon\.ico\r?\n\s+to: icon\.ico/
    )
  })

  it('ships a valid ICNS container with 16-1024 px PNG blocks', () => {
    const icns = readAsset('build/icon.icns')
    expect(icns.toString('ascii', 0, 4)).toBe('icns')
    expect(icns.readUInt32BE(4)).toBe(icns.length)
    const expected: Array<[string, number]> = [
      ['icp4', 16],
      ['icp5', 32],
      ['icp6', 64],
      ['ic07', 128],
      ['ic08', 256],
      ['ic09', 512],
      ['ic10', 1024]
    ]
    const chunks: Array<{ type: string; png: Buffer }> = []
    let offset = 8
    while (offset < icns.length) {
      expect(offset + 8).toBeLessThanOrEqual(icns.length)
      const type = icns.toString('ascii', offset, offset + 4)
      const length = icns.readUInt32BE(offset + 4)
      expect(length).toBeGreaterThan(8)
      const end = offset + length
      expect(end).toBeLessThanOrEqual(icns.length)
      chunks.push({ type, png: icns.subarray(offset + 8, end) })
      offset = end
    }
    expect(offset).toBe(icns.length)
    expect(chunks.map(({ type }) => type)).toEqual(expected.map(([type]) => type))
    expect(chunks.map(({ png }) => readPngDimensions(png))).toEqual(
      expected.map(([, size]) => [size, size])
    )
    for (const { png } of chunks) {
      const [width, height] = readPngDimensions(png)
      verifyRgbaPng(png, width, height)
    }
  })

  it('ships 8-bit RGBA Linux PNG icons from 16 to 512 px', () => {
    for (const size of [16, 32, 48, 64, 128, 256, 512]) {
      const path = `build/icons/${size}x${size}.png`
      expect(existsSync(join(root, path)), path).toBe(true)
      const png = readAsset(path)
      expect(readPngDimensions(png), path).toEqual([size, size])
      verifyRgbaPng(png, size, size)
    }
  })

  it('ships pure-black macOS tray templates with antialiased alpha', () => {
    for (const [path, size] of [
      ['resources/trayTemplate.png', 22],
      ['resources/trayTemplate@2x.png', 44]
    ] as const) {
      expect(existsSync(join(root, path)), path).toBe(true)
      const png = readAsset(path)
      expect(readPngDimensions(png), path).toEqual([size, size])
      verifyRgbaPng(png, size, size)
      const pixels = decodeRgbaPng(png, size, size)
      let transparent = 0
      let opaque = 0
      let antialiased = 0
      for (let offset = 0; offset < pixels.length; offset += 4) {
        expect(pixels.readUInt8(offset), `${path} red`).toBe(0)
        expect(pixels.readUInt8(offset + 1), `${path} green`).toBe(0)
        expect(pixels.readUInt8(offset + 2), `${path} blue`).toBe(0)
        const alpha = pixels.readUInt8(offset + 3)
        if (alpha === 0) transparent += 1
        else if (alpha === 255) opaque += 1
        else antialiased += 1
      }
      expect(transparent, `${path} transparent pixels`).toBeGreaterThan(0)
      expect(opaque, `${path} opaque pixels`).toBeGreaterThan(0)
      expect(antialiased, `${path} antialiased pixels`).toBeGreaterThan(0)
      const center = ((size >> 1) * size + (size >> 1)) * 4
      expect(pixels.readUInt8(center + 3), `${path} center`).toBe(255)
      expect(pixels.readUInt8(3), `${path} top-left`).toBe(0)
    }
  })

  it('ships hardened runtime macOS entitlements', () => {
    const path = 'build/entitlements.mac.plist'
    expect(existsSync(join(root, path)), path).toBe(true)
    const plist = readAsset(path).toString('utf8')
    expect(plist).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?>\r?\n/)
    expect(plist).toContain('<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"')
    expect(plist).toContain('<plist version="1.0">')
    expect(plist).toContain('</plist>')
    for (const key of [
      'com.apple.security.cs.allow-jit',
      'com.apple.security.cs.allow-unsigned-executable-memory',
      'com.apple.security.cs.disable-library-validation'
    ]) {
      expect(plist, key).toMatch(new RegExp(`<key>${key.replaceAll('.', '\\.')}</key>\\s*<true/>`))
    }
    expect(plist).not.toContain('<false/>')
  })

  it('configures macOS, Linux, and protocol packaging metadata', async () => {
    const config = await getConfig<Configuration>(
      {
        projectDir: root,
        configFilename: 'electron-builder',
        packageKey: 'build',
        packageMetadata: null
      },
      'electron-builder.yml'
    )
    const result = config?.result
    expect(result?.protocols).toEqual([{ name: 'StudyNext', schemes: ['studynext'] }])
    expect(result?.extraResources).toEqual([
      { from: 'out/mcp/studynext-mcp.cjs', to: 'mcp/studynext-mcp.cjs' },
      { from: 'resources/tray.png', to: 'tray.png' },
      { from: 'resources/icon.png', to: 'icon.png' }
    ])
    expect(result?.win?.extraResources).toEqual([
      { from: 'resources/icon.ico', to: 'icon.ico' },
      {
        from: 'companion/reminder-go/dist/studynext-reminder.exe',
        to: 'companion/studynext-reminder.exe'
      }
    ])
    expect(result?.mac).toMatchObject({
      icon: 'build/icon.icns',
      category: 'public.app-category.education',
      hardenedRuntime: true,
      gatekeeperAssess: false,
      entitlements: 'build/entitlements.mac.plist',
      entitlementsInherit: 'build/entitlements.mac.plist',
      extraResources: [
        { from: 'resources/trayTemplate.png', to: 'trayTemplate.png' },
        { from: 'resources/trayTemplate@2x.png', to: 'trayTemplate@2x.png' }
      ],
      target: [{ target: 'dmg', arch: ['arm64', 'x64'] }]
    })
    expect(result?.dmg?.artifactName).toBe('StudyNext-${version}-${arch}.dmg')
    expect(result?.linux).toMatchObject({
      icon: 'build/icons',
      category: 'Education',
      executableName: 'studynext',
      desktop: {
        entry: {
          Name: 'StudyNext',
          Comment: '本地优先的多平台桌面学习工作台',
          StartupWMClass: 'StudyNext',
          MimeType: 'x-scheme-handler/studynext;'
        }
      },
      target: [
        { target: 'AppImage', arch: ['x64'] },
        { target: 'deb', arch: ['x64'] }
      ]
    })
    expect(result?.appImage?.artifactName).toBe('StudyNext-${version}-x86_64.AppImage')
    expect(result?.deb?.artifactName).toBe('StudyNext-${version}-amd64.deb')
  })

  it('uses resolveAppWindowIcon in all four BrowserWindow sources', () => {
    const sources = [
      'src/main/index.ts',
      'src/main/portal/unipus-portal.ts',
      'src/main/portal/jwxt-portal.ts',
      'src/main/integrations/external/portal.ts'
    ]
    for (const path of sources) {
      const source = readAsset(path).toString('utf8')
      expect(source, path).toContain('import { resolveAppWindowIcon } from')
      expect(source, path).toContain('resolveAppWindowIcon()')
    }
    const appIcon = readAsset('src/main/lib/app-icon.ts').toString('utf8')
    expect(appIcon.trimEnd().split(/\r?\n/).length).toBeLessThanOrEqual(50)
  })

  it('skips setAppUserModelId during isolated test runs', () => {
    const main = readAsset('src/main/index.ts').toString('utf8')
    expect(main).toMatch(
      /if \(process\.platform === ['"]win32['"] && !isIsolatedRuntime\(\)\)\s+app\.setAppUserModelId\(/
    )
    expect(main).toContain('app.setAppUserModelId(app.isPackaged ? APP_ID : `${APP_ID}.dev`)')
  })

  it.each(['customInstall', 'customUnInstall'])('refreshes the Windows shell in %s', (macro) => {
    const installer = readAsset('build/installer.nsh').toString('utf8')
    const body = installer.match(
      new RegExp(`^!macro ${macro}\\r?\\n([\\s\\S]*?)^!macroend\\b`, 'm')
    )?.[1]
    expect(body?.trimEnd()).toMatch(
      /System::Call 'shell32::SHChangeNotify\(i 0x8000000, i 0, p 0, p 0\)'$/
    )
  })

  it('keeps the legacy drawing code out of the generator', () => {
    const generator = readAsset('scripts/generate-icons.py').toString('utf8')
    expect(generator).not.toMatch(/graduation cap|open book/i)
  })

  it('renders the obsidian squircle silhouette and dark titanium base', () => {
    const pixels = decodeRgbaPng(readAsset(canonicalIcon), 256, 256)
    const sample = (x: number, y: number): [number, number, number, number] => {
      const offset = (y * 256 + x) * 4
      return [
        pixels.readUInt8(offset),
        pixels.readUInt8(offset + 1),
        pixels.readUInt8(offset + 2),
        pixels.readUInt8(offset + 3)
      ]
    }
    const corners: Array<[number, number]> = [
      [0, 0],
      [255, 0],
      [0, 255],
      [255, 255]
    ]
    for (const [x, y] of corners) {
      expect(sample(x, y)[3], `corner ${x},${y}`).toBe(0)
    }
    expect(sample(128, 128)[3]).toBe(255)
    const bottom = sample(128, 240)
    expect(bottom[3]).toBe(255)
    expect(bottom[0] + bottom[1] + bottom[2]).toBeLessThan(160)
  })

  it('refreshes shell icon caches and pinned taskbar shortcuts during desktop sync', () => {
    const sync = readAsset('scripts/sync-desktop.cjs').toString('utf8')
    expect(sync).toContain('SHChangeNotify')
    expect(sync).toContain('User Pinned\\TaskBar\\StudyNext.lnk')
    expect(sync).toContain("Get-ChildItem -LiteralPath $taskbarDir -Filter '*.lnk' -File -Force")
    expect(sync).toContain("Start-Process -FilePath $ie4uinit -ArgumentList '-ClearIconCache'")
    expect(sync).toContain("Start-Process -FilePath $ie4uinit -ArgumentList '-show'")
    expect(sync.indexOf("'-ClearIconCache'")).toBeLessThan(sync.indexOf("'-show'"))
    expect(sync.indexOf("'-show'")).toBeLessThan(
      sync.indexOf('[StudyNext.ShellNotify]::SHChangeNotify')
    )
    expect(sync).toContain('ie4uinit.exe')
  })

  it('writes AppUserModel.ID, registers AppUserModelId, and removes hijacking Electron shortcuts', () => {
    const sync = readAsset('scripts/sync-desktop.cjs').toString('utf8')
    expect(sync).toContain('9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3')
    expect(sync).toContain('PropVariantClear')
    expect(sync).toContain('Marshal.ReleaseComObject')
    expect(sync).toContain('Software\\Classes\\AppUserModelId\\com.studynext.desktop')
    expect(sync).toContain('Software\\Classes\\AppUserModelId\\com.studynext.desktop.dev')
    expect(sync).toContain("'StudyNext (Dev)'")
    expect(sync).toContain('$electronAppId -ieq $devAppId')
    expect(sync).toContain("'IconUri'")
    expect(sync).toContain("'FF14161C'")
    expect(sync).toContain("Join-Path $programs 'Electron.lnk'")
    expect(sync).toContain('Remove-Item -LiteralPath $electronLink -Force')
  })

  it('cleans only StudyNext-related Electron.lnk shortcuts in E2E teardown', () => {
    const teardown = readAsset('tests/e2e/global-teardown.ts').toString('utf8')
    expect(teardown).toContain("'Electron.lnk'")
    expect(teardown).toContain("-ine 'electron.exe'")
    expect(teardown).toContain("IndexOf('StudyNext'")
    expect(teardown).toContain('STUDYNEXT_E2E_REPO_ROOT')
  })

  it('registers and removes the AppUserModelId registry key in the NSIS installer', () => {
    const installer = readAsset('build/installer.nsh').toString('utf8')
    const install = installer.match(/^!macro customInstall\r?\n([\s\S]*?)^!macroend\b/m)?.[1] ?? ''
    const uninstall =
      installer.match(/^!macro customUnInstall\r?\n([\s\S]*?)^!macroend\b/m)?.[1] ?? ''
    expect(install).toContain(
      'WriteRegStr HKCU "Software\\Classes\\AppUserModelId\\com.studynext.desktop" "DisplayName" "StudyNext"'
    )
    expect(install).toContain(
      'WriteRegStr HKCU "Software\\Classes\\AppUserModelId\\com.studynext.desktop" "IconUri" "$INSTDIR\\resources\\icon.png"'
    )
    expect(install).toContain(
      'WriteRegStr HKCU "Software\\Classes\\AppUserModelId\\com.studynext.desktop" "IconBackgroundColor" "FF14161C"'
    )
    expect(uninstall).toContain(
      'DeleteRegKey HKCU "Software\\Classes\\AppUserModelId\\com.studynext.desktop"'
    )
  })

  it.skipIf(process.platform !== 'win32')(
    'writes System.AppUserModel.ID to a temporary shortcut with Windows PowerShell 5.1',
    () => {
      const sync = readAsset('scripts/sync-desktop.cjs').toString('utf8')
      const addTypeBlock = sync.match(/Add-Type -TypeDefinition @'[\s\S]*?\r?\n'@/)?.[0]
      expect(addTypeBlock).toBeTruthy()
      const tempDir = mkdtempSync(join(tmpdir(), 'studynext-aumid-'))
      try {
        const shortcutPath = join(tempDir, 'StudyNext.lnk')
        const quote = (value: string) => `'${value.replaceAll("'", "''")}'`
        const script = [
          "$ErrorActionPreference = 'Stop'",
          addTypeBlock,
          '$shell = New-Object -ComObject WScript.Shell',
          `$shortcut = $shell.CreateShortcut(${quote(shortcutPath)})`,
          "$shortcut.TargetPath = Join-Path $env:SystemRoot 'System32\\notepad.exe'",
          '$shortcut.Save()',
          `[StudyNext.ShortcutAppId]::SetAppUserModelId(${quote(shortcutPath)}, 'com.studynext.desktop')`,
          `$value = [StudyNext.ShortcutAppId]::GetAppUserModelId(${quote(shortcutPath)})`,
          'Write-Output $value'
        ].join('\n')
        const encoded = Buffer.from(script, 'utf16le').toString('base64')
        const result = spawnSync(
          'powershell.exe',
          ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
          { encoding: 'utf8', timeout: 30000 }
        )
        expect(result.status, result.stderr || result.stdout).toBe(0)
        expect(result.stdout.trim()).toBe('com.studynext.desktop')
      } finally {
        rmSync(tempDir, { recursive: true, force: true })
      }
    }
  )
})
