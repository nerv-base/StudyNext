import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'

export function resolveAppWindowIcon(): string | undefined {
  const resolvedAppRoot = typeof app.getAppPath === 'function' ? app.getAppPath() : ''
  const appRoot = resolvedAppRoot || process.cwd()
  const pngPath = app.isPackaged
    ? process.resourcesPath
      ? join(process.resourcesPath, 'icon.png')
      : undefined
    : join(appRoot, 'resources', 'icon.png')
  if (process.platform !== 'win32') return pngPath
  const icoCandidates = app.isPackaged
    ? process.resourcesPath
      ? [join(process.resourcesPath, 'icon.ico')]
      : []
    : [join(appRoot, 'resources', 'icon.ico'), join(appRoot, 'build', 'icon.ico')]
  return icoCandidates.find((candidate) => existsSync(candidate)) ?? pngPath
}
