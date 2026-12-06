import { join } from 'node:path'

export const PRIMARY_CLI_COMMAND_NAME = 'coseat'
// Using `coseat` avoids GNOME Orca's `/usr/bin/orca` collision on Linux as well.
export const LINUX_CLI_COMMAND_NAME = 'coseat'

// Keep path-only callers independent of cli-installer's Electron dependency and sync filesystem I/O.
export function getBundledLauncherPath(
  platform: NodeJS.Platform,
  resourcesPath: string
): string | null {
  if (platform === 'darwin') {
    return join(resourcesPath, 'bin', PRIMARY_CLI_COMMAND_NAME)
  }
  if (platform === 'linux') {
    return join(resourcesPath, 'bin', LINUX_CLI_COMMAND_NAME)
  }
  if (platform === 'win32') {
    return join(resourcesPath, 'bin', `${PRIMARY_CLI_COMMAND_NAME}.exe`)
  }
  return null
}

/** Legacy bundled launcher path for packaged builds that still ship the `orca` binary name. */
export function getLegacyBundledLauncherPath(
  platform: NodeJS.Platform,
  resourcesPath: string
): string | null {
  if (platform === 'darwin') {
    return join(resourcesPath, 'bin', 'orca')
  }
  if (platform === 'linux') {
    return join(resourcesPath, 'bin', 'orca-ide')
  }
  if (platform === 'win32') {
    return join(resourcesPath, 'bin', 'orca.exe')
  }
  return null
}
