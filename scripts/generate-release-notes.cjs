const { readFileSync, writeFileSync } = require('node:fs')
const { join, resolve } = require('node:path')
const { formatSha256Sums, MANIFEST_NAME } = require('./release-integrity.cjs')

const root = resolve(__dirname, '..')
const DOWNLOAD_ORDER = [
  { key: 'win32-x64', label: 'Windows 10/11 x64' },
  { key: 'darwin-arm64', label: 'macOS Apple Silicon M 系列 `arm64`' },
  { key: 'darwin-x64', label: 'macOS Intel `x64`' },
  { key: 'linux-x64-appimage', label: 'Linux 通用 `AppImage`' },
  { key: 'linux-x64-deb', label: 'Linux Debian/Ubuntu `.deb`' }
]

function downloadUrl(tag, file) {
  return `https://github.com/nerv-base/StudyNext/releases/download/${tag}/${file}`
}

function collectArtifacts(manifest, version) {
  if (
    manifest &&
    typeof manifest === 'object' &&
    manifest.artifacts &&
    typeof manifest.artifacts === 'object' &&
    !Array.isArray(manifest.artifacts) &&
    Object.keys(manifest.artifacts).length > 0
  ) {
    const artifacts = {}
    for (const [key, item] of Object.entries(manifest.artifacts)) {
      const file = String(item?.file || '')
      const sha256 = String(item?.sha256 || '').toUpperCase()
      if (!file || !sha256) {
        throw new Error(`Missing ${key} metadata in release-manifest.json`)
      }
      artifacts[key] = { file, sha256 }
    }
    return artifacts
  }

  const sha = String(manifest?.installer?.sha256 || '').toUpperCase()
  if (!sha) {
    throw new Error('Missing installer.sha256 in release-manifest.json')
  }
  const file = String(manifest?.installer?.file || `StudyNext-Setup-${version}.exe`)
  return { 'win32-x64': { file, sha256: sha } }
}

function buildReleaseNotes({ tag, version, manifest, macSigned = false }) {
  if (!tag) throw new Error('Missing release tag')
  if (!version) throw new Error('Missing release version')

  const artifacts = collectArtifacts(manifest, version)
  const presentKeys = DOWNLOAD_ORDER.map((item) => item.key).filter((key) => artifacts[key])
  for (const key of Object.keys(artifacts).sort()) {
    if (!presentKeys.includes(key)) presentKeys.push(key)
  }
  if (presentKeys.length === 0) throw new Error('Missing release artifacts')

  const multiPlatform = presentKeys.length > 1 || presentKeys.some((key) => key !== 'win32-x64')
  const windowsArtifact = artifacts['win32-x64']
  const darwinArtifacts = presentKeys.filter((key) => key.startsWith('darwin-'))
  const linuxArtifacts = presentKeys.filter((key) => key.startsWith('linux-'))

  const downloadLines = []
  if (multiPlatform || !windowsArtifact) {
    for (const key of presentKeys) {
      const meta = DOWNLOAD_ORDER.find((item) => item.key === key)
      const label = meta?.label ?? key
      const artifact = artifacts[key]
      downloadLines.push(
        `- **${label}**：\`${artifact.file}\` — [直接下载](${downloadUrl(tag, artifact.file)})`
      )
    }
  } else {
    downloadLines.push(
      `**[下载 Windows 10 / 11 x64 安装包](${downloadUrl(tag, windowsArtifact.file)})**`
    )
  }

  const tipLines = []
  if (windowsArtifact) {
    tipLines.push(
      '### Windows 10 / 11 x64',
      '',
      `双击 \`${windowsArtifact.file}\`，按向导完成安装（旧版本用户也可在应用内「设置 → 数据与关于」自动检查并升级）。`,
      '',
      `Windows SmartScreen 首次运行时可能提示：Windows 安装包尚未做商业代码签名。请先核对下方 SHA256 校验值，或在 PowerShell 中运行 \`Get-FileHash .\\${windowsArtifact.file} -Algorithm SHA256\`，确认一致后再点击「更多信息 → 仍要运行」。`,
      ''
    )
  }
  if (darwinArtifacts.length > 0) {
    tipLines.push('### macOS', '')
    if (macSigned) {
      tipLines.push('macOS 版本已通过苹果签名公证（Notarization），首次打开无需额外放行步骤。', '')
    } else {
      tipLines.push(
        'macOS 版本未做苹果公证：首次打开若被 Gatekeeper 拦截，请右键点击 `StudyNext.app` 选择「打开」，或前往「系统设置 → 隐私与安全性 → 仍要打开」；也可在终端运行 `xattr -cr /Applications/StudyNext.app` 放行。',
        ''
      )
    }
  }
  if (linuxArtifacts.length > 0) {
    tipLines.push('### Linux', '')
    const appImage = artifacts['linux-x64-appimage']
    const deb = artifacts['linux-x64-deb']
    if (appImage) {
      tipLines.push(`AppImage 下载后请先执行 \`chmod +x ${appImage.file}\` 再运行。`)
    }
    if (deb) {
      tipLines.push(
        `Debian / Ubuntu 可执行 \`sudo apt install ./${deb.file}\` 安装 \`.deb\`，或直接使用 AppImage。`
      )
    }
    tipLines.push('')
  }

  const shaBlock = formatSha256Sums({ artifacts }).trimEnd()
  const primaryFile = windowsArtifact?.file || artifacts[presentKeys[0]]?.file || '安装包'

  const notes = [
    `StudyNext \`${tag}\` 是面向 Windows、macOS 与 Linux 学生的本地优先多平台桌面学习工作台，只读聚合学习通、多校教务系统与 U校园 AI 版 5.0、雨课堂、Canvas LMS、中国大学MOOC、智慧树和在线 \`.ics\` 日历订阅的课程、课表、作业、成绩与截止提醒。`,
    '',
    '## 下载与安装',
    '',
    ...downloadLines,
    '',
    '## 首次运行提示',
    '',
    ...tipLines,
    '## 本版亮点',
    '',
    '- **首次支持 Windows / macOS / Linux 三端桌面端**：macOS 提供 Apple Silicon（`arm64`）与 Intel（`x64`）双 DMG（原生红绿灯标题栏、`⌘` 快捷键、原生菜单栏、关窗隐藏驻留、单色模板托盘图标与 `open-url` 深链）；Linux 提供 `AppImage` 与 `.deb`（XDG 开机自启、无托盘降级与中文字体回退，并严格拒绝以明文回退保存 Canvas 令牌）；Windows 全部能力、Go 离屏提醒伴侣与静默覆盖升级保持零回归。',
    '- **安装包大幅瘦身与三端自动化发布**：精简主进程运行时依赖（`app.asar` 从约 57 MB 降至约 7.2 MB），新增跨平台 Chromium 语言资源裁剪（`.pak` / `.lproj`）与多端 `release-manifest.json` / `SHA256SUMS.txt` 校验。',
    '- **前端样式与架构债务清零**：全仓完成 CSS Modules 隔离重构、统一渲染层 IPC 入口与 Zustand 状态管理，修复 Windows 图标渲染并接入机械化架构守卫。',
    '- **仓库迁移至 `nerv-base/StudyNext`**：同步升级应用内更新源与反馈入口；`v0.8.2` 及更早老用户按下方迁移说明覆盖安装后即可恢复自动更新。',
    '',
    `[查看完整变更记录](https://github.com/nerv-base/StudyNext/blob/${tag}/docs/CHANGELOG.md)`,
    '',
    '## SHA256 校验',
    '',
    multiPlatform ? '完整校验值如下（与 `SHA256SUMS.txt` 一致）：' : `\`${primaryFile}\``,
    '',
    '```text',
    shaBlock,
    '```',
    '',
    multiPlatform
      ? '发布附件另附 `release-manifest.json`、`SHA256SUMS.txt` 与 Windows `.blockmap` 校验文件。请按上方平台下载对应安装包。'
      : '发布附件另附 `release-manifest.json` 与 `.blockmap` 校验文件。安装只需下载 `.exe`。',
    '',
    '## 老版本迁移说明（v0.8.2 及更早）',
    '',
    'v0.8.2 及更早版本从旧仓库发布，不会自动收到当前 `nerv-base/StudyNext` 仓库的新版本提示。升级前请先退出 StudyNext，建议在应用内导出一次 JSON 数据快照；随后从本页下载对应平台新版安装包进行覆盖升级：Windows 直接运行新版 `.exe` 覆盖安装；macOS 将新版 `StudyNext.app` 拖入「应用程序」替换旧版本；Linux 安装新版 `.deb` 或替换旧 AppImage。覆盖升级会保留本地学习数据。',
    ''
  ].join('\n')

  return notes
}

function parseArgs(argv) {
  const options = {
    tag: '',
    outFile: '',
    releaseDir: 'release',
    manifestPath: undefined,
    macSigned: false,
    extraPositionals: []
  }
  const positionals = []

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--mac-signed') {
      options.macSigned = true
      continue
    }
    if (arg === '--manifest') {
      const value = argv[index + 1]
      if (!value || value.startsWith('--')) throw new Error('--manifest 缺少文件路径')
      options.manifestPath = value
      index += 1
      continue
    }
    if (arg.startsWith('--manifest=')) {
      const value = arg.slice('--manifest='.length)
      if (!value) throw new Error('--manifest 缺少文件路径')
      options.manifestPath = value
      continue
    }
    if (arg.startsWith('--')) throw new Error(`未知参数：${arg}`)
    positionals.push(arg)
  }

  options.tag = positionals[0] || ''
  options.outFile = positionals[1] || ''
  options.releaseDir = positionals[2] || 'release'
  options.extraPositionals = positionals.slice(3)
  return options
}

function main() {
  const options = parseArgs(process.argv.slice(2))
  if (!options.tag || !options.outFile || options.extraPositionals.length > 0) {
    console.error(
      'Usage: node scripts/generate-release-notes.cjs <tag> <outputFile> [releaseDir] [--manifest <file>] [--mac-signed]'
    )
    process.exitCode = 1
    return
  }

  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const releaseDir = resolve(root, options.releaseDir)
  const manifestPath = options.manifestPath
    ? resolve(root, options.manifestPath)
    : join(releaseDir, MANIFEST_NAME)
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const notes = buildReleaseNotes({
    tag: options.tag,
    version: pkg.version,
    manifest,
    macSigned: options.macSigned
  })
  writeFileSync(options.outFile, notes, 'utf8')
  console.log(`Wrote release notes to ${options.outFile}`)
}

if (require.main === module) {
  try {
    main()
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}

module.exports = { buildReleaseNotes }
