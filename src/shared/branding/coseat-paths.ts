import { join, win32 } from 'node:path'

export const COSEAT_HOME_DOT_DIR = '.coseat'
export const COSEAT_DEV_USER_DATA_DIR_NAME = 'coseat-dev'
export const COSEAT_WINDOWS_LOCAL_HOST_ROOT_NAME = 'Coseat'

export function getCoseatUserDataDirName(platform: NodeJS.Platform = process.platform): string {
  return platform === 'win32' || platform === 'darwin' ? 'Coseat' : 'coseat'
}

export function getDefaultCoseatPlatformUserDataPath(
  platform: NodeJS.Platform,
  homeDir: string,
  env: NodeJS.ProcessEnv = process.env
): string | null {
  const dirName = getCoseatUserDataDirName(platform)
  if (platform === 'darwin') {
    return join(homeDir, 'Library', 'Application Support', dirName)
  }
  if (platform === 'win32') {
    const appData = env.APPDATA?.trim()
    if (!appData) {
      return null
    }
    return win32.join(appData, dirName)
  }
  return join(env.XDG_CONFIG_HOME || join(homeDir, '.config'), dirName)
}
