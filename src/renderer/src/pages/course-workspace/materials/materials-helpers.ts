import type { Material } from '@shared/types'
import { normalizeMaterialFolderPath } from '@shared/materials'

const MATERIAL_EXTENSION_PATTERN = /\.([a-z0-9]{1,6})$/i

/** Lower-cased file extension used only for the Finder-style file-type badge. */
export function materialFileExtension(name: string): string {
  return MATERIAL_EXTENSION_PATTERN.exec(name.trim())?.[1]?.toLowerCase() ?? ''
}

export function resolveLocalFolderPath(item: Material): string {
  const parentPath = normalizeMaterialFolderPath(item.folderPath)
  const name = item.name.trim()
  if (!name) return parentPath
  if (parentPath && parentPath.split(' / ').at(-1) === name) {
    return parentPath
  }
  return normalizeMaterialFolderPath(parentPath ? `${parentPath} / ${name}` : name)
}
